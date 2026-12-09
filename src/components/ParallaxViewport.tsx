import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { AspectRatio, ExportResolution, ProjectState, SceneLayer } from '../types';
import { computeLayerTransformAtTime, sampleCameraAtTime } from '../utils/animation';

export interface ParallaxViewportHandle {
  exportVideo: (
    audioEl: HTMLAudioElement | null,
    resolution: ExportResolution,
    onProgress: (pct: number) => void
  ) => Promise<void>;
}

interface ParallaxViewportProps {
  project: ProjectState;
  currentTime: number;
  isPlaying: boolean;
  selectedLayerId: string | null;
  onUpdateLayerPos: (id: string, x: number, y: number) => void;
  onDropFiles?: (files: FileList) => void;
  onTimeUpdate: (t: number) => void;
  onPlayingChange: (p: boolean) => void;
}

const ASPECT_DIMS: Record<AspectRatio, { w: number; h: number }> = {
  '16:9': { w: 1280, h: 720 },
  '9:16': { w: 720, h: 1280 },
  '1:1': { w: 1080, h: 1080 },
  '4:5': { w: 864, h: 1080 },
};

const BASE_WORLD_HEIGHT = 6;

export const ParallaxViewport = forwardRef<ParallaxViewportHandle, ParallaxViewportProps>(
  (
    {
      project,
      currentTime,
      isPlaying,
      selectedLayerId,
      onUpdateLayerPos,
      onDropFiles,
      onTimeUpdate,
      onPlayingChange,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const meshesRef = useRef<Map<string, { mesh: THREE.Mesh; url: string }>>(new Map());

    const projectRef = useRef(project);
    projectRef.current = project;
    const timeRef = useRef(currentTime);
    timeRef.current = currentTime;
    const isPlayingRef = useRef(isPlaying);
    isPlayingRef.current = isPlaying;
    const selectedLayerIdRef = useRef(selectedLayerId);
    selectedLayerIdRef.current = selectedLayerId;

    const mouseTargetRef = useRef({ x: 0, y: 0 });
    const mouseSmoothRef = useRef({ x: 0, y: 0 });
    const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
      active: false,
      lastX: 0,
      lastY: 0,
    });

    const dims = ASPECT_DIMS[project.aspectRatio];

    // Initialize Three.js scene once
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setPixelRatio(1);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#090b10');
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(45, dims.w / dims.h, 0.1, 100);
      camera.position.set(0, 0, 8);
      cameraRef.current = camera;

      let rafId = 0;
      let lastTs = performance.now();

      const animate = (now: number) => {
        rafId = requestAnimationFrame(animate);
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;

        const proj = projectRef.current;

        if (isPlayingRef.current) {
          let nextT = timeRef.current + dt;
          if (nextT >= proj.duration) {
            nextT = 0;
          }
          timeRef.current = nextT;
          onTimeUpdate(nextT);
        }

        // Smooth mouse parallax
        mouseSmoothRef.current.x += (mouseTargetRef.current.x - mouseSmoothRef.current.x) * 0.1;
        mouseSmoothRef.current.y += (mouseTargetRef.current.y - mouseSmoothRef.current.y) * 0.1;

        const camState = sampleCameraAtTime(proj.keyframes, timeRef.current);
        const mx = proj.mouseParallax ? mouseSmoothRef.current.x * proj.mouseStrength * 0.9 : 0;
        const my = proj.mouseParallax ? mouseSmoothRef.current.y * proj.mouseStrength * 0.6 : 0;

        camera.fov = camState.fov;
        camera.updateProjectionMatrix();
        camera.position.set(camState.x + mx, camState.y + my, camState.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.set(
          ((camState.pitch + (proj.mouseParallax ? mouseSmoothRef.current.y * 3 * proj.mouseStrength : 0)) *
            Math.PI) /
            180,
          ((camState.yaw - (proj.mouseParallax ? mouseSmoothRef.current.x * 5 * proj.mouseStrength : 0)) *
            Math.PI) /
            180,
          (camState.roll * Math.PI) / 180
        );

        // Update meshes
        const sortedByZ = [...proj.layers].sort((a, b) => a.z - b.z);
        sortedByZ.forEach((layer, orderIdx) => {
          const entry = meshesRef.current.get(layer.id);
          if (!entry) return;
          const { mesh } = entry;
          mesh.visible = layer.visible;
          if (!layer.visible) return;

          const tr = computeLayerTransformAtTime(layer, timeRef.current, 8);
          let finalScale = tr.scale;

          // Keep background layers large enough to cover wide zoom-outs & pans
          // using a constant floor (no per-frame breathing/pulsing)
          if (layer.kind === 'background') {
            finalScale = Math.max(finalScale, 1.85);
          }

          // When paused, keep the currently selected layer visible so it can be positioned
          // even if its entrance animation starts later on the timeline
          const isEditingHidden =
            !isPlayingRef.current &&
            selectedLayerIdRef.current === layer.id &&
            tr.opacity < 0.05;
          const finalOpacity = isEditingHidden ? 0.55 : tr.opacity;
          if (isEditingHidden && finalScale < 0.05) {
            finalScale = layer.scale * (layer.autoCompensateZ ? Math.max(0.15, (8 - layer.z) / 8) : 1);
          }

          mesh.position.set(tr.x, tr.y, tr.z);
          mesh.rotation.set(tr.rotX, tr.rotY, tr.rotZ);
          mesh.scale.set(finalScale, finalScale, 1);
          mesh.renderOrder = orderIdx;
          const mat = mesh.material as THREE.MeshBasicMaterial;
          mat.opacity = finalOpacity;
          mesh.visible = finalOpacity > 0.005;
        });

        renderer.render(scene, camera);
      };

      rafId = requestAnimationFrame(animate);

      return () => {
        cancelAnimationFrame(rafId);
        renderer.dispose();
      };
    }, []);

    // Update renderer resolution when aspect ratio changes
    useEffect(() => {
      const renderer = rendererRef.current;
      const camera = cameraRef.current;
      if (!renderer || !camera) return;
      renderer.setSize(dims.w, dims.h, false);
      camera.aspect = dims.w / dims.h;
      camera.updateProjectionMatrix();
    }, [dims.w, dims.h]);

    // Sync layers -> Three.js Meshes & Textures (rasterized via CanvasTexture for 100% WebGL compatibility)
    useEffect(() => {
      const scene = sceneRef.current;
      if (!scene) return;

      const activeIds = new Set(project.layers.map((l) => l.id));

      // Remove deleted layers
      for (const [id, entry] of meshesRef.current.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(entry.mesh);
          entry.mesh.geometry.dispose();
          const mat = entry.mesh.material as THREE.MeshBasicMaterial;
          mat.map?.dispose();
          mat.dispose();
          meshesRef.current.delete(id);
        }
      }

      // Add or update layers
      project.layers.forEach((layer: SceneLayer) => {
        const existing = meshesRef.current.get(layer.id);
        if (existing && existing.url === layer.dataUrl) {
          return;
        }
        if (existing) {
          scene.remove(existing.mesh);
          existing.mesh.geometry.dispose();
          (existing.mesh.material as THREE.MeshBasicMaterial).dispose();
          meshesRef.current.delete(layer.id);
        }

        const aspect = Math.max(0.05, layer.width / Math.max(1, layer.height));
        const planeH = BASE_WORLD_HEIGHT;
        const planeW = planeH * aspect;
        const geo = new THREE.PlaneGeometry(planeW, planeH);

        const texCanvas = document.createElement('canvas');
        texCanvas.width = Math.max(2, layer.width);
        texCanvas.height = Math.max(2, layer.height);
        const tex = new THREE.CanvasTexture(texCanvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const ctx = texCanvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, texCanvas.width, texCanvas.height);
            ctx.drawImage(img, 0, 0, texCanvas.width, texCanvas.height);
            tex.needsUpdate = true;
          }
        };
        img.src = layer.dataUrl;

        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        });

        const mesh = new THREE.Mesh(geo, mat);
        scene.add(mesh);
        meshesRef.current.set(layer.id, { mesh, url: layer.dataUrl });
      });
    }, [project.layers]);

    useImperativeHandle(ref, () => ({
      exportVideo: async (audioEl, resolution, onProgress) => {
        const canvas = canvasRef.current;
        const renderer = rendererRef.current;
        const camera = cameraRef.current;
        if (!canvas || !renderer || !camera) return;

        const mult = resolution === '8k' ? 4 : resolution === '4k' ? 2 : 1;
        const expW = Math.min(7680, dims.w * mult);
        const expH = Math.min(7680, dims.h * mult);
        renderer.setSize(expW, expH, false);

        onPlayingChange(false);
        timeRef.current = 0;
        onTimeUpdate(0);

        const stream = canvas.captureStream(60);
        if (audioEl && (audioEl as any).captureStream) {
          try {
            const aStream: MediaStream = (audioEl as any).captureStream();
            aStream.getAudioTracks().forEach((t) => stream.addTrack(t));
          } catch {
            // Audio capture optional
          }
        }

        const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        const bitrate =
          resolution === '8k' ? 60_000_000 : resolution === '4k' ? 28_000_000 : 10_000_000;
        const recorder = new MediaRecorder(stream, {
          mimeType: mime,
          videoBitsPerSecond: bitrate,
        });
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };

        return new Promise<void>((resolve) => {
          recorder.onstop = () => {
            renderer.setSize(dims.w, dims.h, false);
            const blob = new Blob(chunks, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${projectRef.current.name
              .toLowerCase()
              .replace(/\s+/g, '-')}-${resolution}.webm`;
            a.click();
            URL.revokeObjectURL(url);
            onPlayingChange(false);
            onProgress(100);
            resolve();
          };

          recorder.start();
          if (audioEl) {
            audioEl.currentTime = 0;
            audioEl.play().catch(() => {});
          }
          onPlayingChange(true);

          const totalMs = projectRef.current.duration * 1000;
          const startTs = performance.now();
          const timer = setInterval(() => {
            const elapsed = performance.now() - startTs;
            const pct = Math.min(99, Math.round((elapsed / totalMs) * 100));
            onProgress(pct);
            if (elapsed >= totalMs) {
              clearInterval(timer);
              if (audioEl) audioEl.pause();
              recorder.stop();
            }
          }, 100);
        });
      },
    }));

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      mouseTargetRef.current = { x: nx, y: ny };

      if (dragRef.current.active && selectedLayerId && !project.mouseParallax) {
        const layer = project.layers.find((l) => l.id === selectedLayerId);
        if (!layer) return;
        const dx = ((e.clientX - dragRef.current.lastX) / rect.width) * 9;
        const dy = -((e.clientY - dragRef.current.lastY) / rect.height) * 6;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        onUpdateLayerPos(selectedLayerId, +(layer.x + dx).toFixed(2), +(layer.y + dy).toFixed(2));
      }
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!selectedLayerId || project.mouseParallax) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    };

    const handlePointerUp = () => {
      dragRef.current.active = false;
    };

    return (
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
          mouseTargetRef.current = { x: 0, y: 0 };
        }}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files?.length && onDropFiles) {
            onDropFiles(e.dataTransfer.files);
          }
        }}
        style={{
          position: 'relative',
          aspectRatio: `${dims.w} / ${dims.h}`,
          width: dims.w >= dims.h ? '100%' : 'auto',
          height: dims.w >= dims.h ? 'auto' : '100%',
          maxWidth: '100%',
          maxHeight: '100%',
          borderRadius: 12,
          overflow: 'hidden',
          boxShadow: '0 18px 50px rgba(0,0,0,0.75)',
          border: '1px solid var(--border)',
          cursor: project.mouseParallax ? 'move' : selectedLayerId ? 'grab' : 'default',
          touchAction: 'none',
        }}
      >
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', display: 'block' }}
        />

        {/* Subtle Vignette Overlay */}
        {project.vignette > 0 && (
          <div
            style={{
              pointerEvents: 'none',
              position: 'absolute',
              inset: 0,
              background: `radial-gradient(circle, transparent 50%, rgba(0,0,0,${project.vignette}) 100%)`,
            }}
          />
        )}
      </div>
    );
  }
);
