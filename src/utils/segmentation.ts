import { removeBackground } from '@imgly/background-removal';

export interface ExtractedPerson {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  /** Normalized center (-0.5..0.5) relative to original image */
  normX: number;
  normY: number;
  /** Fraction of original image height */
  normHeight: number;
  bbox: { x: number; y: number; w: number; h: number };
}

export interface SeparationResult {
  backgroundDataUrl: string;
  bgWidth: number;
  bgHeight: number;
  foregroundMaskCanvas: HTMLCanvasElement;
  originalCanvas: HTMLCanvasElement;
  people: ExtractedPerson[];
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Runs local WASM/WebGPU AI background removal via @imgly/background-removal
 * and returns a foreground RGBA canvas + clean inpainted background canvas.
 */
export async function runLocalAISegmentation(
  imageDataUrl: string,
  onProgress?: (msg: string, pct?: number) => void
): Promise<{
  originalCanvas: HTMLCanvasElement;
  foregroundMaskCanvas: HTMLCanvasElement;
}> {
  const img = await loadImage(imageDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  const originalCanvas = document.createElement('canvas');
  originalCanvas.width = w;
  originalCanvas.height = h;
  const origCtx = originalCanvas.getContext('2d')!;
  origCtx.drawImage(img, 0, 0, w, h);

  onProgress?.('Loading local AI segmentation model...', 10);

  const blob = await removeBackground(imageDataUrl, {
    progress: (key: string, current: number, total: number) => {
      if (total > 0) {
        const pct = Math.round((current / total) * 100);
        onProgress?.(`AI Model (${key}): ${pct}%`, Math.min(90, 10 + Math.round(pct * 0.75)));
      }
    },
  });

  onProgress?.('Building foreground alpha mask...', 92);
  const fgUrl = URL.createObjectURL(blob);
  const fgImg = await loadImage(fgUrl);
  URL.revokeObjectURL(fgUrl);

  const foregroundMaskCanvas = document.createElement('canvas');
  foregroundMaskCanvas.width = w;
  foregroundMaskCanvas.height = h;
  const fgCtx = foregroundMaskCanvas.getContext('2d')!;
  fgCtx.drawImage(fgImg, 0, 0, w, h);

  onProgress?.('Done', 100);
  return { originalCanvas, foregroundMaskCanvas };
}

/**
 * Creates a clean background by removing foreground pixels (with slight dilation)
 * and filling holes via fast multi-scale pyramid inpainting.
 */
export function createCleanBackground(
  originalCanvas: HTMLCanvasElement,
  maskCanvas: HTMLCanvasElement,
  dilateRadius = 6
): string {
  const w = originalCanvas.width;
  const h = originalCanvas.height;

  // Work at max 1280px for fast responsive inpainting, then upscale if needed
  const scale = Math.min(1, 1280 / Math.max(w, h));
  const sw = Math.max(32, Math.round(w * scale));
  const sh = Math.max(32, Math.round(h * scale));

  const workOrig = document.createElement('canvas');
  workOrig.width = sw;
  workOrig.height = sh;
  workOrig.getContext('2d')!.drawImage(originalCanvas, 0, 0, sw, sh);

  const workMask = document.createElement('canvas');
  workMask.width = sw;
  workMask.height = sh;
  workMask.getContext('2d')!.drawImage(maskCanvas, 0, 0, sw, sh);

  const origData = workOrig.getContext('2d')!.getImageData(0, 0, sw, sh);
  const maskData = workMask.getContext('2d')!.getImageData(0, 0, sw, sh);

  const hole = new Uint8Array(sw * sh);
  for (let i = 0; i < sw * sh; i++) {
    hole[i] = maskData.data[i * 4 + 3] > 30 ? 1 : 0;
  }

  // Dilate hole mask to prevent dark/bright edge halos from people
  const rad = Math.max(1, Math.round(dilateRadius * scale));
  const dilated = new Uint8Array(sw * sh);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (hole[y * sw + x]) {
        const y0 = Math.max(0, y - rad);
        const y1 = Math.min(sh - 1, y + rad);
        const x0 = Math.max(0, x - rad);
        const x1 = Math.min(sw - 1, x + rad);
        for (let yy = y0; yy <= y1; yy++) {
          for (let xx = x0; xx <= x1; xx++) {
            dilated[yy * sw + xx] = 1;
          }
        }
      }
    }
  }

  // Iterative neighbor-push inpainting (coarse-to-fine feel via 4-neighbor + 8-neighbor passes)
  const r = new Float32Array(sw * sh);
  const g = new Float32Array(sw * sh);
  const b = new Float32Array(sw * sh);
  const valid = new Uint8Array(sw * sh);

  for (let i = 0; i < sw * sh; i++) {
    if (!dilated[i]) {
      r[i] = origData.data[i * 4];
      g[i] = origData.data[i * 4 + 1];
      b[i] = origData.data[i * 4 + 2];
      valid[i] = 1;
    }
  }

  // Multi-step inward diffusion
  const maxPasses = Math.min(180, Math.round(Math.max(sw, sh) * 0.25));
  const nextValid = new Uint8Array(valid);
  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx = y * sw + x;
        if (valid[idx]) continue;

        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= sh) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= sw) continue;
            const nIdx = ny * sw + nx;
            if (valid[nIdx]) {
              sr += r[nIdx];
              sg += g[nIdx];
              sb += b[nIdx];
              cnt++;
            }
          }
        }
        if (cnt > 0) {
          r[idx] = sr / cnt;
          g[idx] = sg / cnt;
          b[idx] = sb / cnt;
          nextValid[idx] = 1;
          changed = true;
        }
      }
    }
    valid.set(nextValid);
    if (!changed) break;
  }

  // Smooth the inpainted region slightly so seams blend
  for (let s = 0; s < 4; s++) {
    for (let y = 1; y < sh - 1; y++) {
      for (let x = 1; x < sw - 1; x++) {
        const idx = y * sw + x;
        if (!dilated[idx]) continue;
        r[idx] = (r[idx - 1] + r[idx + 1] + r[idx - sw] + r[idx + sw] + r[idx] * 2) / 6;
        g[idx] = (g[idx - 1] + g[idx + 1] + g[idx - sw] + g[idx + sw] + g[idx] * 2) / 6;
        b[idx] = (b[idx - 1] + b[idx + 1] + b[idx - sw] + b[idx + sw] + b[idx] * 2) / 6;
      }
    }
  }

  for (let i = 0; i < sw * sh; i++) {
    if (dilated[i]) {
      origData.data[i * 4] = Math.round(r[i]);
      origData.data[i * 4 + 1] = Math.round(g[i]);
      origData.data[i * 4 + 2] = Math.round(b[i]);
      origData.data[i * 4 + 3] = 255;
    }
  }
  workOrig.getContext('2d')!.putImageData(origData, 0, 0);

  // Composite back onto full resolution original
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d')!;
  outCtx.drawImage(workOrig, 0, 0, w, h);

  // Draw crisp original pixels where not dilated
  const crisp = document.createElement('canvas');
  crisp.width = w;
  crisp.height = h;
  const crispCtx = crisp.getContext('2d')!;
  crispCtx.drawImage(originalCanvas, 0, 0);
  crispCtx.globalCompositeOperation = 'destination-out';
  crispCtx.filter = `blur(${Math.max(2, dilateRadius)}px)`;
  crispCtx.drawImage(maskCanvas, 0, 0);
  crispCtx.filter = 'none';

  outCtx.drawImage(crisp, 0, 0);
  return out.toDataURL('image/png');
}

/**
 * Finds distinct person clusters from the foreground mask (respecting optional vertical split X positions)
 * and extracts each person as a tightly cropped transparent PNG with normalized 3D coordinates.
 */
export function splitForegroundIntoPeople(
  originalCanvas: HTMLCanvasElement,
  maskCanvas: HTMLCanvasElement,
  splitLinesX: number[] = [] // normalized 0..1 X coordinates where user drew manual splits
): ExtractedPerson[] {
  const w = originalCanvas.width;
  const h = originalCanvas.height;

  // Analyze on a fast grid (max 360px)
  const scale = Math.min(1, 360 / Math.max(w, h));
  const gw = Math.max(32, Math.round(w * scale));
  const gh = Math.max(32, Math.round(h * scale));

  const gMask = document.createElement('canvas');
  gMask.width = gw;
  gMask.height = gh;
  const gCtx = gMask.getContext('2d')!;
  gCtx.drawImage(maskCanvas, 0, 0, gw, gh);

  // Apply manual split lines as 3px transparent gaps on the analysis grid
  if (splitLinesX.length > 0) {
    gCtx.globalCompositeOperation = 'destination-out';
    gCtx.fillStyle = '#000';
    for (const nx of splitLinesX) {
      const gx = Math.round(nx * gw);
      gCtx.fillRect(Math.max(0, gx - 2), 0, 4, gh);
    }
    gCtx.globalCompositeOperation = 'source-over';
  }

  const data = gCtx.getImageData(0, 0, gw, gh).data;
  const visited = new Uint8Array(gw * gh);
  const labels = new Int32Array(gw * gh);
  labels.fill(-1);

  interface Cluster {
    id: number;
    area: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  }

  const clusters: Cluster[] = [];
  const queue = new Int32Array(gw * gh);

  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const idx = y * gw + x;
      if (visited[idx] || data[idx * 4 + 3] < 40) continue;

      const cid = clusters.length;
      let head = 0;
      let tail = 0;
      queue[tail++] = idx;
      visited[idx] = 1;
      labels[idx] = cid;

      let area = 0;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % gw;
        const cy = (cur - cx) / gw;
        area++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= gh) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= gw) continue;
            const nIdx = ny * gw + nx;
            if (!visited[nIdx] && data[nIdx * 4 + 3] >= 40) {
              visited[nIdx] = 1;
              labels[nIdx] = cid;
              queue[tail++] = nIdx;
            }
          }
        }
      }

      clusters.push({ id: cid, area, minX, maxX, minY, maxY });
    }
  }

  // Keep meaningful clusters (> 1.2% of total image area)
  const minArea = gw * gh * 0.012;
  const validClusters = clusters
    .filter((c) => c.area >= minArea)
    .sort((a, b) => (a.minX + a.maxX) / 2 - (b.minX + b.maxX) / 2);

  if (validClusters.length === 0) return [];

  // Build full-res foreground RGBA once
  const fgFull = document.createElement('canvas');
  fgFull.width = w;
  fgFull.height = h;
  const fgFullCtx = fgFull.getContext('2d')!;
  fgFullCtx.drawImage(originalCanvas, 0, 0);
  fgFullCtx.globalCompositeOperation = 'destination-in';
  fgFullCtx.drawImage(maskCanvas, 0, 0);
  fgFullCtx.globalCompositeOperation = 'source-over';

  const people: ExtractedPerson[] = [];

  validClusters.forEach((cluster, index) => {
    const pad = 6;
    const bx = Math.max(0, Math.floor((cluster.minX / gw) * w) - pad);
    const by = Math.max(0, Math.floor((cluster.minY / gh) * h) - pad);
    const bx2 = Math.min(w, Math.ceil(((cluster.maxX + 1) / gw) * w) + pad);
    const by2 = Math.min(h, Math.ceil(((cluster.maxY + 1) / gh) * h) + pad);
    const bw = Math.max(1, bx2 - bx);
    const bh = Math.max(1, by2 - by);

    // Create cluster mask at grid res, then upscale to crop box so only THIS person is included
    const cMask = document.createElement('canvas');
    cMask.width = gw;
    cMask.height = gh;
    const cMaskCtx = cMask.getContext('2d')!;
    const imgData = cMaskCtx.createImageData(gw, gh);
    for (let i = 0; i < gw * gh; i++) {
      if (labels[i] === cluster.id) {
        imgData.data[i * 4 + 3] = 255;
      }
    }
    cMaskCtx.putImageData(imgData, 0, 0);

    // Dilate cluster mask slightly so edge hair/clothes aren't clipped
    const softMask = document.createElement('canvas');
    softMask.width = bw;
    softMask.height = bh;
    const softCtx = softMask.getContext('2d')!;
    softCtx.filter = 'blur(3px)';
    softCtx.drawImage(
      cMask,
      (bx / w) * gw,
      (by / h) * gh,
      (bw / w) * gw,
      (bh / h) * gh,
      0,
      0,
      bw,
      bh
    );
    softCtx.filter = 'none';

    const personCanvas = document.createElement('canvas');
    personCanvas.width = bw;
    personCanvas.height = bh;
    const pCtx = personCanvas.getContext('2d')!;
    pCtx.drawImage(fgFull, bx, by, bw, bh, 0, 0, bw, bh);
    pCtx.globalCompositeOperation = 'destination-in';
    pCtx.drawImage(softMask, 0, 0);

    const centerX = (bx + bw / 2) / w - 0.5;
    const centerY = 0.5 - (by + bh / 2) / h;

    people.push({
      id: `person-${Date.now()}-${index}`,
      name: `Person ${index + 1}`,
      dataUrl: personCanvas.toDataURL('image/png'),
      width: bw,
      height: bh,
      normX: centerX,
      normY: centerY,
      normHeight: bh / h,
      bbox: { x: bx, y: by, w: bw, h: bh },
    });
  });

  return people;
}
