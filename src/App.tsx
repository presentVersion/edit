import React, { useEffect, useRef, useState } from 'react';
import {
  Layers,
  Scissors,
  Box,
  Eye,
  EyeOff,
  Trash2,
  MousePointer2,
  Download,
  FolderOpen,
  Save,
  Sparkles,
  ArrowUp,
  ArrowDown,
  ArrowUpToLine,
  ArrowDownToLine,
  UploadCloud,
  RefreshCw,
} from 'lucide-react';
import {
  AnimationPreset,
  AspectRatio,
  CameraKeyframe,
  EasingType,
  ExportResolution,
  ProjectState,
  SceneLayer,
} from './types';
import {
  BUILTIN_PROPS,
  createInitialDemoProject,
  createPromoWhipPanKeyframes,
} from './utils/demoAssets';
import { ExtractedPerson, fileToDataUrl, loadImage } from './utils/segmentation';
import { CutoutStudio } from './components/CutoutStudio';
import { ParallaxViewport, ParallaxViewportHandle } from './components/ParallaxViewport';
import { TimelineDock } from './components/TimelineDock';

interface UploadedPngAsset {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
}

export function App() {
  const [mode, setMode] = useState<'cutout' | 'stage'>('stage');
  const [mobileStagePane, setMobileStagePane] = useState<'stage' | 'layers' | 'edit'>('stage');
  const [project, setProject] = useState<ProjectState>(() => createInitialDemoProject());
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>('layer-p2');
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>('kf-0');

  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportRes, setExportRes] = useState<ExportResolution>('4k');
  const [showPropPicker, setShowPropPicker] = useState<boolean>(false);

  const [spawnDepth, setSpawnDepth] = useState<'front' | 'mid' | 'back'>('front');
  const [isDraggingPng, setIsDraggingPng] = useState<boolean>(false);
  const [myPngs, setMyPngs] = useState<UploadedPngAsset[]>([]);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const viewportRef = useRef<ParallaxViewportHandle | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.currentTime = currentTime % (audio.duration || 999);
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [isPlaying]);

  const selectedLayer = project.layers.find((l) => l.id === selectedLayerId) || null;
  const selectedKeyframe = project.keyframes.find((k) => k.id === selectedKeyframeId) || null;

  const sortedLayersFrontToBack = [...project.layers].sort((a, b) => b.z - a.z);

  const updateLayer = (id: string, patch: Partial<SceneLayer>) => {
    setProject((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const updateKeyframe = (id: string, patch: Partial<CameraKeyframe>) => {
    setProject((prev) => ({
      ...prev,
      keyframes: prev.keyframes.map((k) => (k.id === id ? { ...k, ...patch } : k)),
    }));
  };

  /**
   * Moves a layer forward/backward in 3D Z-depth relative to other layers.
   */
  const moveLayerDepth = (id: string, direction: 'front' | 'forward' | 'backward' | 'back') => {
    setProject((prev) => {
      const sorted = [...prev.layers].sort((a, b) => b.z - a.z); // index 0 = closest/front
      const idx = sorted.findIndex((l) => l.id === id);
      if (idx === -1) return prev;

      const target = sorted[idx];
      let newZ = target.z;

      if (direction === 'front') {
        const maxZ = sorted[0].z;
        newZ = target.id === sorted[0].id ? target.z : Math.min(4.0, +(maxZ + 0.4).toFixed(2));
      } else if (direction === 'back') {
        const minZ = sorted[sorted.length - 1].z;
        newZ =
          target.id === sorted[sorted.length - 1].id
            ? target.z
            : Math.max(-5.0, +(minZ - 0.4).toFixed(2));
      } else if (direction === 'forward' && idx > 0) {
        const neighbor = sorted[idx - 1];
        const swapZ = neighbor.z;
        const curZ = target.z;
        // If they had identical Z, nudge forward cleanly
        if (Math.abs(swapZ - curZ) < 0.05) {
          newZ = Math.min(4.0, +(curZ + 0.3).toFixed(2));
        } else {
          return {
            ...prev,
            layers: prev.layers.map((l) => {
              if (l.id === target.id) return { ...l, z: swapZ };
              if (l.id === neighbor.id) return { ...l, z: curZ };
              return l;
            }),
          };
        }
      } else if (direction === 'backward' && idx < sorted.length - 1) {
        const neighbor = sorted[idx + 1];
        const swapZ = neighbor.z;
        const curZ = target.z;
        if (Math.abs(swapZ - curZ) < 0.05) {
          newZ = Math.max(-5.0, +(curZ - 0.3).toFixed(2));
        } else {
          return {
            ...prev,
            layers: prev.layers.map((l) => {
              if (l.id === target.id) return { ...l, z: swapZ };
              if (l.id === neighbor.id) return { ...l, z: curZ };
              return l;
            }),
          };
        }
      }

      return {
        ...prev,
        layers: prev.layers.map((l) => (l.id === id ? { ...l, z: newZ } : l)),
      };
    });
  };

  const handleSendCutoutToStage = (
    bg: { dataUrl: string; width: number; height: number } | null,
    people: ExtractedPerson[]
  ) => {
    const newLayers: SceneLayer[] = [];

    if (bg) {
      newLayers.push({
        id: `bg-${Date.now()}`,
        name: 'Clean Background',
        kind: 'background',
        dataUrl: bg.dataUrl,
        width: bg.width,
        height: bg.height,
        x: 0,
        y: 0,
        z: -3.2,
        scale: 1.08,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        opacity: 1,
        visible: true,
        animation: 'none',
        animStart: 0,
        animDuration: 0.5,
        floatAmp: 0,
        floatSpeed: 0.4,
        autoCompensateZ: true,
      });
    }

    const zOffsets = [-0.35, 0.35, 0.0, 0.65, -0.15];
    people.forEach((p, idx) => {
      newLayers.push({
        id: p.id,
        name: p.name,
        kind: 'person',
        dataUrl: p.dataUrl,
        width: p.width,
        height: p.height,
        x: +(p.normX * 9.0).toFixed(2),
        y: +(p.normY * 6.0).toFixed(2),
        z: zOffsets[idx % zOffsets.length],
        scale: +Math.max(0.25, p.normHeight).toFixed(2),
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        opacity: 1,
        visible: true,
        animation: 'none',
        animStart: 0,
        animDuration: 0.5,
        floatAmp: 0.015,
        floatSpeed: 0.45 + idx * 0.05,
        autoCompensateZ: true,
      });
    });

    setProject((prev) => {
      const existingAssets = prev.layers.filter((l) => l.kind === 'asset');
      return {
        ...prev,
        layers: [...newLayers, ...existingAssets],
      };
    });

    if (newLayers.length > 0) {
      setSelectedLayerId(newLayers[newLayers.length - 1].id);
    }
    setMode('stage');
  };

  const getSpawnZ = () => {
    if (spawnDepth === 'front') return 1.5;
    if (spawnDepth === 'back') return -2.2;
    return 0.0;
  };

  const addAssetToScene = (asset: UploadedPngAsset, zOverride?: number) => {
    const newLayer: SceneLayer = {
      id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: asset.name,
      kind: 'asset',
      dataUrl: asset.dataUrl,
      width: asset.width,
      height: asset.height,
      x: 0,
      y: 0,
      z: zOverride ?? getSpawnZ(),
      scale: 0.48,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      opacity: 1,
      visible: true,
      animation: 'pop',
      animStart: +currentTime.toFixed(2),
      animDuration: 0.45,
      floatAmp: 0.02,
      floatSpeed: 0.65,
      autoCompensateZ: true,
    };
    setProject((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedLayerId(newLayer.id);
  };

  const handleUploadPngAssets = async (files: FileList) => {
    const uploaded: UploadedPngAsset[] = [];
    const baseZ = getSpawnZ();
    const addedLayers: SceneLayer[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.type.startsWith('image/')) continue;
      const url = await fileToDataUrl(file);
      const img = await loadImage(url);
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      const asset: UploadedPngAsset = {
        id: `png-${Date.now()}-${i}`,
        name: cleanName,
        dataUrl: url,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      };
      uploaded.push(asset);

      addedLayers.push({
        id: `asset-${Date.now()}-${i}`,
        name: cleanName,
        kind: 'asset',
        dataUrl: url,
        width: asset.width,
        height: asset.height,
        x: 0,
        y: 0,
        z: +(baseZ + i * 0.2).toFixed(2),
        scale: 0.48,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        opacity: 1,
        visible: true,
        animation: 'pop',
        animStart: +currentTime.toFixed(2),
        animDuration: 0.45,
        floatAmp: 0.02,
        floatSpeed: 0.65,
        autoCompensateZ: true,
      });
    }

    if (uploaded.length > 0) {
      setMyPngs((prev) => [...uploaded, ...prev]);
      setProject((prev) => ({ ...prev, layers: [...prev.layers, ...addedLayers] }));
      setSelectedLayerId(addedLayers[0].id);
    }
  };

  const handleReplaceLayerPng = async (layerId: string, file: File) => {
    const url = await fileToDataUrl(file);
    const img = await loadImage(url);
    const cleanName = file.name.replace(/\.[^.]+$/, '');
    updateLayer(layerId, {
      dataUrl: url,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      name: cleanName,
    });
  };

  const handleAddBuiltinProp = (prop: (typeof BUILTIN_PROPS)[number]) => {
    const layer: SceneLayer = {
      id: `prop-${Date.now()}`,
      name: prop.name,
      kind: 'asset',
      dataUrl: prop.dataUrl,
      width: prop.width,
      height: prop.height,
      x: 0,
      y: 0,
      z: getSpawnZ(),
      scale: 0.4,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      opacity: 1,
      visible: true,
      animation: 'pop',
      animStart: +currentTime.toFixed(2),
      animDuration: 0.45,
      floatAmp: 0.025,
      floatSpeed: 0.65,
      autoCompensateZ: true,
    };
    setProject((prev) => ({ ...prev, layers: [...prev.layers, layer] }));
    setSelectedLayerId(layer.id);
    setShowPropPicker(false);
  };

  const handleAddKeyframe = () => {
    const existing = project.keyframes.find((k) => Math.abs(k.time - currentTime) < 0.08);
    if (existing) {
      setSelectedKeyframeId(existing.id);
      return;
    }
    const newKf: CameraKeyframe = {
      id: `kf-${Date.now()}`,
      time: +currentTime.toFixed(2),
      x: 0,
      y: 0,
      z: 7.5,
      pitch: 0,
      yaw: 0,
      roll: 0,
      fov: 45,
      easing: 'whip',
    };
    setProject((prev) => ({
      ...prev,
      keyframes: [...prev.keyframes, newKf].sort((a, b) => a.time - b.time),
    }));
    setSelectedKeyframeId(newKf.id);
  };

  const handleSaveProject = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/\s+/g, '-')}.parallax.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadProject = async (file: File) => {
    const text = await file.text();
    const parsed = JSON.parse(text) as ProjectState;
    setProject(parsed);
    setSelectedLayerId(parsed.layers[0]?.id || null);
    setSelectedKeyframeId(parsed.keyframes[0]?.id || null);
  };

  const handleExportVideo = async () => {
    if (!viewportRef.current) return;
    setIsExporting(true);
    setExportProgress(0);
    await viewportRef.current.exportVideo(audioRef.current, exportRes, (pct) =>
      setExportProgress(pct)
    );
    setIsExporting(false);
  };

  const getDepthBand = (z: number) => {
    if (z >= 0.7) return { label: 'Front', cls: 'depth-front' };
    if (z <= -1.2) return { label: 'Back', cls: 'depth-back' };
    return { label: 'Mid', cls: 'depth-mid' };
  };

  return (
    <div className="studio-shell">
      {audioUrl && <audio ref={audioRef} src={audioUrl} hidden />}

      {/* Top Navigation Bar */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-badge">
            <Layers size={15} />
          </div>
          <span>Parallax 3D Studio</span>
          <span
            className="brand-tag"
            style={{
              fontSize: 10,
              color: '#6ee7b7',
              background: 'rgba(16, 185, 129, 0.12)',
              padding: '2px 8px',
              borderRadius: 99,
              border: '1px solid rgba(16, 185, 129, 0.3)',
              fontWeight: 600,
            }}
          >
            Local 8K
          </span>
        </div>

        <div className="tab-group">
          <button
            className={`tab-btn ${mode === 'cutout' ? 'active' : ''}`}
            onClick={() => {
              setIsPlaying(false);
              setMode('cutout');
            }}
          >
            <Scissors size={14} />
            <span>1. Cutout &amp; Split</span>
          </button>
          <button
            className={`tab-btn ${mode === 'stage' ? 'active' : ''}`}
            onClick={() => setMode('stage')}
          >
            <Box size={14} />
            <span>2. 3D Parallax Stage</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          {mode === 'stage' && (
            <>
              <select
                className="select-input"
                value={project.aspectRatio}
                onChange={(e) =>
                  setProject((p) => ({ ...p, aspectRatio: e.target.value as AspectRatio }))
                }
                title="Video Aspect Ratio"
              >
                <option value="16:9">16:9 Landscape</option>
                <option value="9:16">9:16 Reels / TikTok</option>
                <option value="4:5">4:5 Portrait</option>
                <option value="1:1">1:1 Square</option>
              </select>

              <button
                className={`btn ${project.mouseParallax ? 'btn-primary' : ''}`}
                onClick={() =>
                  setProject((p) => ({ ...p, mouseParallax: !p.mouseParallax }))
                }
                title="Move mouse over canvas to preview 3D parallax tilt"
              >
                <MousePointer2 size={13} />
                <span>Mouse Parallax</span>
              </button>
            </>
          )}

          <label className="btn" style={{ cursor: 'pointer' }} title="Load saved .json project">
            <FolderOpen size={13} />
            <span>Open</span>
            <input
              type="file"
              accept=".json"
              hidden
              onChange={(e) => e.target.files?.[0] && handleLoadProject(e.target.files[0])}
            />
          </label>
          <button className="btn" onClick={handleSaveProject} title="Save project locally">
            <Save size={13} />
            <span>Save</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      {mode === 'cutout' ? (
        <CutoutStudio onSendToStage={handleSendCutoutToStage} />
      ) : (
        <div className="workspace">
          {/* Left Panel: PNG Upload Tray & Front-to-Back Layer Stack */}
          <aside className={`panel-left ${mobileStagePane !== 'layers' ? 'mobile-hidden' : ''}`}>
            <div className="panel-header">
              <span>Add Your Own PNGs</span>
              <select
                className="select-input"
                style={{ padding: '2px 6px', fontSize: 10.5 }}
                value={spawnDepth}
                onChange={(e) => setSpawnDepth(e.target.value as 'front' | 'mid' | 'back')}
                title="Default Z-depth for newly added PNGs"
              >
                <option value="front">Spawn: Front (+1.5)</option>
                <option value="mid">Spawn: Mid (0.0)</option>
                <option value="back">Spawn: Back (-2.2)</option>
              </select>
            </div>

            <div
              style={{
                padding: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                borderBottom: '1px solid var(--border)',
              }}
            >
              <label
                className={`png-dropzone ${isDraggingPng ? 'dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingPng(true);
                }}
                onDragLeave={() => setIsDraggingPng(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingPng(false);
                  if (e.dataTransfer.files?.length) handleUploadPngAssets(e.dataTransfer.files);
                }}
              >
                <UploadCloud size={20} style={{ color: 'var(--accent)' }} />
                <div style={{ fontWeight: 600, fontSize: 12 }}>
                  Drop or Click to Upload PNGs
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-1)' }}>
                  Logos, people cutouts, props, stickers
                </div>
                <input
                  type="file"
                  accept="image/png,image/*"
                  multiple
                  hidden
                  onChange={(e) => e.target.files && handleUploadPngAssets(e.target.files)}
                />
              </label>

              {myPngs.length > 0 && (
                <div>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      color: 'var(--text-2)',
                      textTransform: 'uppercase',
                      marginBottom: 4,
                    }}
                  >
                    My PNG Tray (Click to add copy)
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, 1fr)',
                      gap: 5,
                      maxHeight: 90,
                      overflowY: 'auto',
                    }}
                  >
                    {myPngs.map((png) => (
                      <button
                        key={png.id}
                        onClick={() => addAssetToScene(png)}
                        title={`Add ${png.name} to scene`}
                        style={{
                          height: 44,
                          borderRadius: 6,
                          border: '1px solid var(--border)',
                          background:
                            'repeating-conic-gradient(#1f2433 0% 25%, #151924 0% 50%) 50% / 10px 10px',
                          padding: 3,
                        }}
                      >
                        <img
                          src={png.dataUrl}
                          alt={png.name}
                          style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                className="btn"
                style={{ width: '100%' }}
                onClick={() => setShowPropPicker((v) => !v)}
              >
                <Sparkles size={13} style={{ color: 'var(--amber)' }} />
                <span>Built-in Promo Stickers</span>
              </button>

              {showPropPicker && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 6,
                    padding: 6,
                    background: 'var(--bg-0)',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                  }}
                >
                  {BUILTIN_PROPS.map((prop) => (
                    <button
                      key={prop.name}
                      className="btn"
                      style={{ flexDirection: 'column', padding: 6, fontSize: 10 }}
                      onClick={() => handleAddBuiltinProp(prop)}
                    >
                      <img
                        src={prop.dataUrl}
                        alt={prop.name}
                        style={{ width: 34, height: 34, objectFit: 'contain' }}
                      />
                      <span>{prop.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="panel-header">
              <span>Parallax Layers (Front → Back)</span>
              <span style={{ fontSize: 10, color: 'var(--text-2)' }}>{project.layers.length}</span>
            </div>

            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {sortedLayersFrontToBack.map((layer, idx) => {
                const band = getDepthBand(layer.z);
                return (
                  <div
                    key={layer.id}
                    className={`layer-item ${selectedLayerId === layer.id ? 'selected' : ''}`}
                    onClick={() => setSelectedLayerId(layer.id)}
                  >
                    <img src={layer.dataUrl} alt={layer.name} className="layer-thumb" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 12,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {layer.name}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 3 }}>
                        <span className={`depth-pill ${band.cls}`}>{band.label}</span>
                        <span style={{ fontSize: 10, color: 'var(--text-2)' }}>
                          Z: {layer.z.toFixed(1)}
                        </span>
                      </div>
                    </div>

                    {/* Quick Front / Back Reorder */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <button
                        className="icon-btn"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerDepth(layer.id, 'forward');
                        }}
                        title="Bring Forward (closer to camera)"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        className="icon-btn"
                        disabled={idx === sortedLayersFrontToBack.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerDepth(layer.id, 'backward');
                        }}
                        title="Send Backward (deeper)"
                      >
                        <ArrowDown size={11} />
                      </button>
                    </div>

                    <button
                      className="icon-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(layer.id, { visible: !layer.visible });
                      }}
                      title="Toggle Visibility"
                    >
                      {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                    </button>
                    <button
                      className="icon-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setProject((p) => ({
                          ...p,
                          layers: p.layers.filter((l) => l.id !== layer.id),
                        }));
                        if (selectedLayerId === layer.id) setSelectedLayerId(null);
                      }}
                      title="Delete Layer"
                      style={{ color: '#fda4af' }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Center 3D Viewport + Timeline */}
          <main className={`center-stage ${mobileStagePane !== 'stage' ? 'mobile-hidden' : ''}`}>
            <div className="viewport-wrap">
              <ParallaxViewport
                ref={viewportRef}
                project={project}
                currentTime={currentTime}
                isPlaying={isPlaying}
                selectedLayerId={selectedLayerId}
                onUpdateLayerPos={(id, x, y) => updateLayer(id, { x, y })}
                onDropFiles={handleUploadPngAssets}
                onTimeUpdate={setCurrentTime}
                onPlayingChange={setIsPlaying}
              />
            </div>

            <TimelineDock
              project={project}
              currentTime={currentTime}
              isPlaying={isPlaying}
              selectedKeyframeId={selectedKeyframeId}
              audioName={audioName}
              isExporting={isExporting}
              exportProgress={exportProgress}
              exportRes={exportRes}
              onExportResChange={setExportRes}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onSeek={(t) => setCurrentTime(t)}
              onSelectKeyframe={setSelectedKeyframeId}
              onAddKeyframe={handleAddKeyframe}
              onDeleteKeyframe={(id) => {
                setProject((p) => ({
                  ...p,
                  keyframes: p.keyframes.filter((k) => k.id !== id),
                }));
                setSelectedKeyframeId(null);
              }}
              onApplyWhipPreset={() => {
                const kfs = createPromoWhipPanKeyframes();
                setProject((p) => ({ ...p, duration: 9, keyframes: kfs }));
                setSelectedKeyframeId(kfs[0].id);
                setCurrentTime(0);
              }}
              onUploadAudio={(file) => {
                const url = URL.createObjectURL(file);
                setAudioUrl(url);
                setAudioName(file.name);
              }}
              onExportVideo={handleExportVideo}
              onDurationChange={(dur) => setProject((p) => ({ ...p, duration: dur }))}
            />
          </main>

          {/* Right Inspector Panel */}
          <aside className={`panel-right ${mobileStagePane !== 'edit' ? 'mobile-hidden' : ''}`}>
            {selectedLayer && (
              <>
                <div className="panel-header">
                  <span>Selected Layer</span>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <label
                      className="btn btn-sm"
                      style={{ cursor: 'pointer' }}
                      title="Swap this layer with your own PNG"
                    >
                      <RefreshCw size={11} />
                      <span>Replace PNG</span>
                      <input
                        type="file"
                        accept="image/png,image/*"
                        hidden
                        onChange={(e) =>
                          e.target.files?.[0] &&
                          handleReplaceLayerPng(selectedLayer.id, e.target.files[0])
                        }
                      />
                    </label>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        const a = document.createElement('a');
                        a.href = selectedLayer.dataUrl;
                        a.download = `${selectedLayer.name.toLowerCase().replace(/\s+/g, '-')}.png`;
                        a.click();
                      }}
                      title="Download PNG"
                    >
                      <Download size={11} />
                    </button>
                  </div>
                </div>

                <div className="control-group">
                  <div className="control-row">
                    <span className="control-label">Name</span>
                    <input
                      type="text"
                      className="text-input"
                      style={{ flex: 1 }}
                      value={selectedLayer.name}
                      onChange={(e) => updateLayer(selectedLayer.id, { name: e.target.value })}
                    />
                  </div>

                  {/* Layer Order (Front / Back) */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-1)' }}>
                      Layer Order (Front ↔ Back)
                    </span>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                      <button
                        className="btn btn-sm"
                        onClick={() => moveLayerDepth(selectedLayer.id, 'front')}
                        title="Send to very front"
                      >
                        <ArrowUpToLine size={12} />
                        <span>Front</span>
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() => moveLayerDepth(selectedLayer.id, 'forward')}
                        title="Bring one step forward"
                      >
                        <ArrowUp size={12} />
                        <span>Fwd</span>
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() => moveLayerDepth(selectedLayer.id, 'backward')}
                        title="Send one step backward"
                      >
                        <ArrowDown size={12} />
                        <span>Back</span>
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() => moveLayerDepth(selectedLayer.id, 'back')}
                        title="Send to very back"
                      >
                        <ArrowDownToLine size={12} />
                        <span>End</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Depth Zone Presets */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                    <button
                      className="btn btn-sm"
                      onClick={() => updateLayer(selectedLayer.id, { z: -3.2 })}
                    >
                      Bg (-3.2)
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => updateLayer(selectedLayer.id, { z: 0.0 })}
                    >
                      Mid (0.0)
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => updateLayer(selectedLayer.id, { z: 1.5 })}
                    >
                      Fg (+1.5)
                    </button>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Z-Depth (3D)</span>
                    <input
                      type="range"
                      min={-5}
                      max={4}
                      step={0.05}
                      value={selectedLayer.z}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { z: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedLayer.z.toFixed(2)}</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Pos X</span>
                    <input
                      type="range"
                      min={-6}
                      max={6}
                      step={0.05}
                      value={selectedLayer.x}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { x: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedLayer.x.toFixed(2)}</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Pos Y</span>
                    <input
                      type="range"
                      min={-4}
                      max={4}
                      step={0.05}
                      value={selectedLayer.y}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { y: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedLayer.y.toFixed(2)}</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Scale</span>
                    <input
                      type="range"
                      min={0.05}
                      max={2.5}
                      step={0.02}
                      value={selectedLayer.scale}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { scale: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedLayer.scale.toFixed(2)}</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">3D Tilt Y</span>
                    <input
                      type="range"
                      min={-45}
                      max={45}
                      step={1}
                      value={selectedLayer.rotY}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { rotY: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedLayer.rotY}°</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Rotate Z</span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={selectedLayer.rotZ}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { rotZ: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedLayer.rotZ}°</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Opacity</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedLayer.opacity}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { opacity: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{Math.round(selectedLayer.opacity * 100)}%</span>
                  </div>

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 11,
                      color: 'var(--text-1)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedLayer.autoCompensateZ}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { autoCompensateZ: e.target.checked })
                      }
                    />
                    <span>Auto-compensate scale on Z change</span>
                  </label>
                </div>

                <div className="panel-header">
                  <span>Layer Entrance &amp; Float</span>
                </div>
                <div className="control-group">
                  <div className="control-row">
                    <span className="control-label">Effect</span>
                    <select
                      className="select-input"
                      style={{ flex: 1 }}
                      value={selectedLayer.animation}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, {
                          animation: e.target.value as AnimationPreset,
                        })
                      }
                    >
                      <option value="none">None (Static)</option>
                      <option value="float">Idle Float Only</option>
                      <option value="pop">Pop Bounce</option>
                      <option value="slide-left">Whip Slide Left</option>
                      <option value="slide-right">Whip Slide Right</option>
                      <option value="slide-up">Whip Slide Up</option>
                      <option value="slide-down">Whip Slide Down</option>
                      <option value="spin-y">3D Flip Spin (Y)</option>
                      <option value="spin-z">Stamp Spin (Z)</option>
                    </select>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Start (s)</span>
                    <input
                      type="range"
                      min={0}
                      max={project.duration}
                      step={0.05}
                      value={selectedLayer.animStart}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { animStart: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedLayer.animStart.toFixed(2)}s</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Duration</span>
                    <input
                      type="range"
                      min={0.1}
                      max={2.0}
                      step={0.05}
                      value={selectedLayer.animDuration}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { animDuration: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedLayer.animDuration.toFixed(2)}s</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Idle Float</span>
                    <input
                      type="range"
                      min={0}
                      max={0.15}
                      step={0.005}
                      value={selectedLayer.floatAmp}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { floatAmp: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedLayer.floatAmp.toFixed(2)}</span>
                  </div>
                </div>
              </>
            )}

            {selectedKeyframe && (
              <>
                <div className="panel-header">
                  <span>Camera Keyframe ({selectedKeyframe.time.toFixed(2)}s)</span>
                </div>
                <div className="control-group">
                  <div className="control-row">
                    <span className="control-label">Easing</span>
                    <select
                      className="select-input"
                      style={{ flex: 1 }}
                      value={selectedKeyframe.easing}
                      onChange={(e) =>
                        updateKeyframe(selectedKeyframe.id, {
                          easing: e.target.value as EasingType,
                        })
                      }
                    >
                      <option value="whip">Whip Pan (Fast)</option>
                      <option value="easeInOut">Ease In-Out</option>
                      <option value="easeOut">Ease Out</option>
                      <option value="bounce">Bounce</option>
                      <option value="linear">Linear</option>
                    </select>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Cam X</span>
                    <input
                      type="range"
                      min={-5}
                      max={5}
                      step={0.05}
                      value={selectedKeyframe.x}
                      onChange={(e) =>
                        updateKeyframe(selectedKeyframe.id, { x: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedKeyframe.x.toFixed(2)}</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Cam Y</span>
                    <input
                      type="range"
                      min={-3}
                      max={3}
                      step={0.05}
                      value={selectedKeyframe.y}
                      onChange={(e) =>
                        updateKeyframe(selectedKeyframe.id, { y: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedKeyframe.y.toFixed(2)}</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Cam Z (Zoom)</span>
                    <input
                      type="range"
                      min={2.5}
                      max={14}
                      step={0.1}
                      value={selectedKeyframe.z}
                      onChange={(e) =>
                        updateKeyframe(selectedKeyframe.id, { z: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedKeyframe.z.toFixed(1)}</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Yaw (Pan)</span>
                    <input
                      type="range"
                      min={-25}
                      max={25}
                      step={0.5}
                      value={selectedKeyframe.yaw}
                      onChange={(e) =>
                        updateKeyframe(selectedKeyframe.id, { yaw: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedKeyframe.yaw}°</span>
                  </div>

                  <div className="control-row">
                    <span className="control-label">Roll (Tilt)</span>
                    <input
                      type="range"
                      min={-20}
                      max={20}
                      step={0.5}
                      value={selectedKeyframe.roll}
                      onChange={(e) =>
                        updateKeyframe(selectedKeyframe.id, { roll: Number(e.target.value) })
                      }
                      style={{ flex: 1 }}
                    />
                    <span className="control-val">{selectedKeyframe.roll}°</span>
                  </div>
                </div>
              </>
            )}
          </aside>

          {/* Mobile Bottom Switcher */}
          <div className="mobile-nav">
            <button
              className={`btn ${mobileStagePane === 'stage' ? 'btn-primary' : ''}`}
              onClick={() => setMobileStagePane('stage')}
            >
              3D Stage
            </button>
            <button
              className={`btn ${mobileStagePane === 'layers' ? 'btn-primary' : ''}`}
              onClick={() => setMobileStagePane('layers')}
            >
              Layers &amp; PNGs
            </button>
            <button
              className={`btn ${mobileStagePane === 'edit' ? 'btn-primary' : ''}`}
              onClick={() => setMobileStagePane('edit')}
            >
              Edit &amp; Depth
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
