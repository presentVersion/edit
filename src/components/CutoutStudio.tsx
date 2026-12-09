import React, { useEffect, useRef, useState } from 'react';
import {
  Scissors,
  Upload,
  Sparkles,
  Download,
  ArrowRight,
  Eraser,
  Paintbrush,
  SplitSquareVertical,
  Trash2,
  Image as ImageIcon,
  CheckCircle2,
  PackageCheck,
} from 'lucide-react';
import {
  ExtractedPerson,
  createCleanBackground,
  fileToDataUrl,
  loadImage,
  runLocalAISegmentation,
  splitForegroundIntoPeople,
} from '../utils/segmentation';

interface CutoutStudioProps {
  onSendToStage: (
    bg: { dataUrl: string; width: number; height: number } | null,
    people: ExtractedPerson[]
  ) => void;
}

type ToolMode = 'split' | 'brush' | 'eraser';

export const CutoutStudio: React.FC<CutoutStudioProps> = ({ onSendToStage }) => {
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 1280, h: 720 });
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [progress, setProgress] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const [bgDataUrl, setBgDataUrl] = useState<string | null>(null);
  const [people, setPeople] = useState<ExtractedPerson[]>([]);
  const [splitLinesX, setSplitLinesX] = useState<number[]>([]);
  const [tool, setTool] = useState<ToolMode>('split');
  const [brushSize, setBrushSize] = useState<number>(28);
  const [haloExpand, setHaloExpand] = useState<number>(7);
  const [viewTab, setViewTab] = useState<'editor' | 'background' | 'people'>('editor');
  const [mobilePane, setMobilePane] = useState<'canvas' | 'tools'>('canvas');

  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  const redrawDisplay = () => {
    const disp = displayCanvasRef.current;
    const orig = origCanvasRef.current;
    if (!disp || !orig) return;

    disp.width = orig.width;
    disp.height = orig.height;
    const ctx = disp.getContext('2d')!;
    ctx.clearRect(0, 0, disp.width, disp.height);
    ctx.drawImage(orig, 0, 0);

    const mask = maskCanvasRef.current;
    if (mask) {
      const overlay = document.createElement('canvas');
      overlay.width = orig.width;
      overlay.height = orig.height;
      const oCtx = overlay.getContext('2d')!;
      oCtx.fillStyle = 'rgba(99, 102, 241, 0.35)';
      oCtx.fillRect(0, 0, overlay.width, overlay.height);
      oCtx.globalCompositeOperation = 'destination-in';
      oCtx.drawImage(mask, 0, 0);
      ctx.drawImage(overlay, 0, 0);
    }

    if (splitLinesX.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = Math.max(3, Math.round(orig.width / 280));
      ctx.setLineDash([12, 8]);
      for (const nx of splitLinesX) {
        const px = nx * orig.width;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, orig.height);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    redrawDisplay();
  }, [sourceUrl, splitLinesX, bgDataUrl, people, viewTab]);

  const handleFileUpload = async (file: File) => {
    const url = await fileToDataUrl(file);
    const img = await loadImage(url);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;

    const orig = document.createElement('canvas');
    orig.width = w;
    orig.height = h;
    orig.getContext('2d')!.drawImage(img, 0, 0, w, h);

    origCanvasRef.current = orig;
    maskCanvasRef.current = null;
    setImgSize({ w, h });
    setSourceUrl(url);
    setBgDataUrl(null);
    setPeople([]);
    setSplitLinesX([]);
    setViewTab('editor');
    setStatusMsg('Photo loaded! Tap "Auto Separate Bg & People".');
    setTimeout(redrawDisplay, 20);
  };

  const handleAutoSeparate = async () => {
    if (!sourceUrl) return;
    setIsProcessing(true);
    setProgress(5);
    setStatusMsg('Starting local AI segmentation...');

    try {
      const { originalCanvas, foregroundMaskCanvas } = await runLocalAISegmentation(
        sourceUrl,
        (msg, pct) => {
          setStatusMsg(msg);
          if (pct !== undefined) setProgress(pct);
        }
      );

      origCanvasRef.current = originalCanvas;
      maskCanvasRef.current = foregroundMaskCanvas;

      setStatusMsg('Inpainting clean background behind people...');
      setProgress(94);
      await new Promise((r) => setTimeout(r, 20));
      const cleanBg = createCleanBackground(originalCanvas, foregroundMaskCanvas, haloExpand);
      setBgDataUrl(cleanBg);

      setStatusMsg('Separating each person into individual PNGs...');
      setProgress(98);
      await new Promise((r) => setTimeout(r, 20));
      const extracted = splitForegroundIntoPeople(originalCanvas, foregroundMaskCanvas, splitLinesX);
      setPeople(extracted);

      setProgress(100);
      setStatusMsg(`Ready: 1 clean background + ${extracted.length} person PNG(s)!`);
      redrawDisplay();
    } catch (err: any) {
      console.error(err);
      setStatusMsg(`Error: ${err?.message || 'Segmentation failed'}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRegenerateFromMask = () => {
    const orig = origCanvasRef.current;
    const mask = maskCanvasRef.current;
    if (!orig || !mask) return;

    const cleanBg = createCleanBackground(orig, mask, haloExpand);
    const extracted = splitForegroundIntoPeople(orig, mask, splitLinesX);
    setBgDataUrl(cleanBg);
    setPeople(extracted);
    setStatusMsg(`Updated: 1 clean background + ${extracted.length} person PNG(s).`);
  };

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    return { x, y, nx: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) };
  };

  const paintMaskAt = (x: number, y: number, mode: 'brush' | 'eraser') => {
    const mask = maskCanvasRef.current;
    if (!mask) return;
    const ctx = mask.getContext('2d')!;
    const r = (brushSize / 600) * mask.width;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (mode === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffffff';
    }
    ctx.fill();
    ctx.restore();
    redrawDisplay();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!origCanvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y, nx } = getCanvasCoords(e);

    if (tool === 'split') {
      setSplitLinesX((prev) => [...prev, nx].sort((a, b) => a - b));
      return;
    }

    if (!maskCanvasRef.current) {
      const m = document.createElement('canvas');
      m.width = origCanvasRef.current.width;
      m.height = origCanvasRef.current.height;
      maskCanvasRef.current = m;
    }
    isDrawingRef.current = true;
    paintMaskAt(x, y, tool);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || tool === 'split') return;
    const { x, y } = getCanvasCoords(e);
    paintMaskAt(x, y, tool);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const downloadDataUrl = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  };

  const handleDownloadAllPngs = () => {
    if (bgDataUrl) {
      downloadDataUrl(bgDataUrl, 'background-clean.png');
    }
    people.forEach((p, idx) => {
      setTimeout(() => {
        downloadDataUrl(p.dataUrl, `${p.name.toLowerCase().replace(/\s+/g, '-')}.png`);
      }, (idx + 1) * 180);
    });
  };

  return (
    <div className="workspace">
      {/* Left Tool & Action Sidebar */}
      <div className={`panel-left ${mobilePane !== 'tools' ? 'mobile-hidden' : ''}`}>
        <div className="panel-header">
          <span>1. Photo &amp; Local AI Cutout</span>
          <Scissors size={14} />
        </div>

        <div className="control-group">
          <label className="btn btn-primary" style={{ width: '100%', cursor: 'pointer' }}>
            <Upload size={14} />
            <span>Upload Group Photo</span>
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
            />
          </label>

          <button
            className="btn btn-emerald"
            disabled={!sourceUrl || isProcessing}
            onClick={handleAutoSeparate}
            style={{ width: '100%' }}
          >
            <Sparkles size={14} />
            <span>{isProcessing ? 'Separating Locally...' : 'Auto Separate Bg & People'}</span>
          </button>

          {isProcessing && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div
                style={{
                  height: 6,
                  borderRadius: 99,
                  background: 'var(--bg-0)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${progress}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #6366f1, #10b981)',
                    transition: 'width 0.2s',
                  }}
                />
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-1)' }}>{statusMsg}</span>
            </div>
          )}

          {!isProcessing && statusMsg && (
            <div
              style={{
                fontSize: 11,
                color: '#6ee7b7',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: 'rgba(16,185,129,0.1)',
                padding: '7px 9px',
                borderRadius: 8,
              }}
            >
              <CheckCircle2 size={14} style={{ flexShrink: 0 }} />
              <span>{statusMsg}</span>
            </div>
          )}
        </div>

        <div className="panel-header">
          <span>2. Split &amp; Refine Mask</span>
        </div>
        <div className="control-group">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
            <button
              className={`btn ${tool === 'split' ? 'btn-primary' : ''}`}
              onClick={() => setTool('split')}
              title="Tap between touching people to split them"
            >
              <SplitSquareVertical size={13} />
              <span>Split</span>
            </button>
            <button
              className={`btn ${tool === 'brush' ? 'btn-primary' : ''}`}
              onClick={() => setTool('brush')}
              title="Paint person back into mask"
            >
              <Paintbrush size={13} />
              <span>Keep</span>
            </button>
            <button
              className={`btn ${tool === 'eraser' ? 'btn-primary' : ''}`}
              onClick={() => setTool('eraser')}
              title="Erase from mask"
            >
              <Eraser size={13} />
              <span>Erase</span>
            </button>
          </div>

          {tool !== 'split' && (
            <div className="control-row">
              <span className="control-label">Brush Size</span>
              <input
                type="range"
                min={6}
                max={80}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                style={{ flex: 1 }}
              />
              <span className="control-val">{brushSize}px</span>
            </div>
          )}

          <div className="control-row">
            <span className="control-label">Bg Halo Fix</span>
            <input
              type="range"
              min={2}
              max={16}
              value={haloExpand}
              onChange={(e) => setHaloExpand(Number(e.target.value))}
              style={{ flex: 1 }}
            />
            <span className="control-val">{haloExpand}px</span>
          </div>

          {tool === 'split' && (
            <p style={{ margin: 0, fontSize: 11, color: 'var(--text-1)', lineHeight: 1.45 }}>
              Tap between two overlapping people to drop a split line, then tap{' '}
              <b>Re-Split People</b>.
            </p>
          )}

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn"
              style={{ flex: 1 }}
              disabled={!maskCanvasRef.current}
              onClick={handleRegenerateFromMask}
            >
              Re-Split People
            </button>
            <button
              className="btn btn-rose"
              disabled={splitLinesX.length === 0}
              onClick={() => setSplitLinesX([])}
              title="Clear split lines"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        <div
          style={{
            marginTop: 'auto',
            padding: 12,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {(bgDataUrl || people.length > 0) && (
            <button className="btn" style={{ width: '100%' }} onClick={handleDownloadAllPngs}>
              <PackageCheck size={14} />
              <span>Download All PNGs ({people.length + (bgDataUrl ? 1 : 0)})</span>
            </button>
          )}

          <button
            className="btn btn-primary"
            style={{ width: '100%', padding: '10px 12px', fontSize: 13 }}
            disabled={!bgDataUrl && people.length === 0}
            onClick={() =>
              onSendToStage(
                bgDataUrl ? { dataUrl: bgDataUrl, width: imgSize.w, height: imgSize.h } : null,
                people
              )
            }
          >
            <span>Send Layers to 3D Stage</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* Center Interactive Canvas */}
      <div className={`center-stage ${mobilePane !== 'canvas' ? 'mobile-hidden' : ''}`}>
        <div
          style={{
            padding: '8px 14px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div className="tab-group">
            <button
              className={`tab-btn ${viewTab === 'editor' ? 'active' : ''}`}
              onClick={() => setViewTab('editor')}
            >
              Mask &amp; Split
            </button>
            <button
              className={`tab-btn ${viewTab === 'background' ? 'active' : ''}`}
              onClick={() => setViewTab('background')}
              disabled={!bgDataUrl}
            >
              Background
            </button>
            <button
              className={`tab-btn ${viewTab === 'people' ? 'active' : ''}`}
              onClick={() => setViewTab('people')}
              disabled={people.length === 0}
            >
              People ({people.length})
            </button>
          </div>
          <span style={{ fontSize: 11, color: 'var(--text-1)' }}>
            {sourceUrl ? `${imgSize.w} × ${imgSize.h}px` : 'No photo loaded'}
          </span>
        </div>

        <div
          className="viewport-wrap"
          style={{ overflow: 'auto' }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f && f.type.startsWith('image/')) handleFileUpload(f);
          }}
        >
          {!sourceUrl && (
            <label
              style={{
                border: '2px dashed var(--border-bright)',
                borderRadius: 18,
                padding: '40px 28px',
                textAlign: 'center',
                maxWidth: 440,
                cursor: 'pointer',
                background: 'rgba(14,18,27,0.75)',
                boxShadow: '0 16px 40px rgba(0,0,0,0.45)',
              }}
            >
              <ImageIcon size={42} style={{ color: 'var(--accent)', marginBottom: 12 }} />
              <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
                Drop or Upload Your Group Photo
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-1)', lineHeight: 1.55 }}>
                100% local in your browser. Automatically removes &amp; inpaints the background and
                cuts each person into an individual transparent PNG.
              </div>
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
              />
            </label>
          )}

          {sourceUrl && viewTab === 'editor' && (
            <canvas
              ref={displayCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                maxWidth: '100%',
                maxHeight: '100%',
                borderRadius: 10,
                boxShadow: '0 12px 40px rgba(0,0,0,0.6)',
                cursor: tool === 'split' ? 'col-resize' : 'crosshair',
                touchAction: 'none',
              }}
            />
          )}

          {viewTab === 'background' && bgDataUrl && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <img
                src={bgDataUrl}
                alt="Clean Background"
                style={{
                  maxWidth: '100%',
                  maxHeight: 'calc(100vh - 200px)',
                  borderRadius: 10,
                  boxShadow: '0 12px 40px rgba(0,0,0,0.6)',
                }}
              />
              <button
                className="btn btn-primary"
                onClick={() => downloadDataUrl(bgDataUrl, 'background-clean.png')}
              >
                <Download size={14} />
                <span>Download Clean Background PNG</span>
              </button>
            </div>
          )}

          {viewTab === 'people' && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))',
                gap: 12,
                width: '100%',
                alignSelf: 'flex-start',
              }}
            >
              {people.map((p) => (
                <div
                  key={p.id}
                  style={{
                    background: 'var(--bg-1)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      height: 170,
                      borderRadius: 8,
                      background:
                        'repeating-conic-gradient(#1f2433 0% 25%, #151924 0% 50%) 50% / 14px 14px',
                      display: 'grid',
                      placeItems: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    <img
                      src={p.dataUrl}
                      alt={p.name}
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 12 }}>{p.name}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-2)' }}>
                        {p.width} × {p.height}px
                      </div>
                    </div>
                    <button
                      className="btn btn-sm"
                      onClick={() =>
                        downloadDataUrl(
                          p.dataUrl,
                          `${p.name.toLowerCase().replace(/\s+/g, '-')}.png`
                        )
                      }
                      title="Download PNG"
                    >
                      <Download size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Bottom Switcher */}
      <div className="mobile-nav" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <button
          className={`btn ${mobilePane === 'canvas' ? 'btn-primary' : ''}`}
          onClick={() => setMobilePane('canvas')}
        >
          Photo &amp; Preview
        </button>
        <button
          className={`btn ${mobilePane === 'tools' ? 'btn-primary' : ''}`}
          onClick={() => setMobilePane('tools')}
        >
          Cutout Tools
        </button>
      </div>
    </div>
  );
};
