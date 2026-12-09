import React from 'react';
import {
  Play,
  Pause,
  SkipBack,
  Plus,
  Trash2,
  Zap,
  Music,
  Film,
} from 'lucide-react';
import { CameraKeyframe, ExportResolution, ProjectState } from '../types';

interface TimelineDockProps {
  project: ProjectState;
  currentTime: number;
  isPlaying: boolean;
  selectedKeyframeId: string | null;
  audioName: string | null;
  isExporting: boolean;
  exportProgress: number;
  exportRes: ExportResolution;
  onExportResChange: (res: ExportResolution) => void;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onSelectKeyframe: (id: string | null) => void;
  onAddKeyframe: () => void;
  onDeleteKeyframe: (id: string) => void;
  onApplyWhipPreset: () => void;
  onUploadAudio: (file: File) => void;
  onExportVideo: () => void;
  onDurationChange: (dur: number) => void;
}

export const TimelineDock: React.FC<TimelineDockProps> = ({
  project,
  currentTime,
  isPlaying,
  selectedKeyframeId,
  audioName,
  isExporting,
  exportProgress,
  exportRes,
  onExportResChange,
  onTogglePlay,
  onSeek,
  onSelectKeyframe,
  onAddKeyframe,
  onDeleteKeyframe,
  onApplyWhipPreset,
  onUploadAudio,
  onExportVideo,
  onDurationChange,
}) => {
  const sortedKfs = [...project.keyframes].sort((a, b) => a.time - b.time);

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(+(ratio * project.duration).toFixed(2));
  };

  return (
    <div className="timeline-dock">
      {/* Transport Bar */}
      <div
        style={{
          minHeight: 42,
          padding: '6px 12px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => onSeek(0)} title="Jump to start">
            <SkipBack size={13} />
          </button>
          <button className="btn btn-primary" onClick={onTogglePlay} style={{ minWidth: 82 }}>
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <span
            style={{
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: 12,
              padding: '0 8px',
              color: 'var(--text-0)',
            }}
          >
            {currentTime.toFixed(2)}s / {project.duration.toFixed(1)}s
          </span>
          <select
            className="select-input"
            value={project.duration}
            onChange={(e) => onDurationChange(Number(e.target.value))}
            title="Timeline Duration"
          >
            <option value={5}>5s</option>
            <option value={9}>9s</option>
            <option value={12}>12s</option>
            <option value={15}>15s</option>
            <option value={20}>20s</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button className="btn" onClick={onAddKeyframe}>
            <Plus size={13} />
            <span>Add Cam Keyframe</span>
          </button>
          {selectedKeyframeId && project.keyframes.length > 1 && (
            <button
              className="btn btn-rose"
              onClick={() => onDeleteKeyframe(selectedKeyframeId)}
              title="Delete selected keyframe"
            >
              <Trash2 size={13} />
            </button>
          )}
          <button
            className="btn"
            onClick={onApplyWhipPreset}
            title="Apply 9s Whip-Pan & Zoom camera path like the promo video"
          >
            <Zap size={13} style={{ color: 'var(--amber)' }} />
            <span>Promo Whip-Pan Preset</span>
          </button>

          <label className="btn" style={{ cursor: 'pointer' }} title="Attach local music/audio">
            <Music size={13} />
            <span>{audioName ? audioName.slice(0, 14) : 'Audio'}</span>
            <input
              type="file"
              accept="audio/*"
              hidden
              onChange={(e) => e.target.files?.[0] && onUploadAudio(e.target.files[0])}
            />
          </label>

          <select
            className="select-input"
            value={exportRes}
            onChange={(e) => onExportResChange(e.target.value as ExportResolution)}
            title="Export Resolution"
          >
            <option value="1080p">1080p</option>
            <option value="4k">4K</option>
            <option value="8k">8K</option>
          </select>

          <button
            className="btn btn-emerald"
            disabled={isExporting}
            onClick={onExportVideo}
          >
            <Film size={13} />
            <span>
              {isExporting
                ? `Exporting ${exportRes.toUpperCase()} ${exportProgress}%...`
                : `Export ${exportRes.toUpperCase()}`}
            </span>
          </button>
        </div>
      </div>

      {/* Scrub & Keyframe Tracks */}
      <div style={{ flex: 1, padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>
        {/* Time Ruler */}
        <div
          onClick={handleTrackClick}
          style={{
            position: 'relative',
            height: 22,
            background: 'var(--bg-0)',
            borderRadius: 6,
            border: '1px solid var(--border)',
            cursor: 'pointer',
          }}
        >
          {/* Second ticks */}
          {Array.from({ length: Math.floor(project.duration) + 1 }).map((_, sec) => (
            <div
              key={sec}
              style={{
                position: 'absolute',
                left: `${(sec / project.duration) * 100}%`,
                top: 0,
                bottom: 0,
                borderLeft: '1px solid #262c3f',
                paddingLeft: 3,
                fontSize: 9,
                color: 'var(--text-2)',
                pointerEvents: 'none',
              }}
            >
              {sec}s
            </div>
          ))}

          {/* Playhead */}
          <div
            style={{
              position: 'absolute',
              left: `${(currentTime / project.duration) * 100}%`,
              top: -2,
              bottom: -2,
              width: 2,
              background: '#f43f5e',
              pointerEvents: 'none',
              boxShadow: '0 0 8px rgba(244,63,94,0.8)',
            }}
          />
        </div>

        {/* Camera Keyframe Track */}
        <div
          onClick={handleTrackClick}
          style={{
            position: 'relative',
            height: 34,
            background: 'var(--bg-2)',
            borderRadius: 6,
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            cursor: 'pointer',
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              color: 'var(--text-2)',
              paddingLeft: 8,
              pointerEvents: 'none',
              textTransform: 'uppercase',
            }}
          >
            3D Camera Keyframes
          </span>

          {sortedKfs.map((kf: CameraKeyframe) => {
            const leftPct = Math.min(100, Math.max(0, (kf.time / project.duration) * 100));
            const isSel = kf.id === selectedKeyframeId;
            return (
              <button
                key={kf.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectKeyframe(kf.id);
                  onSeek(kf.time);
                }}
                title={`${kf.time.toFixed(2)}s (${kf.easing})`}
                style={{
                  position: 'absolute',
                  left: `${leftPct}%`,
                  transform: 'translate(-50%, 0) rotate(45deg)',
                  width: 12,
                  height: 12,
                  background: isSel ? '#f59e0b' : '#6366f1',
                  border: '2px solid #fff',
                  borderRadius: 2,
                  boxShadow: isSel ? '0 0 10px rgba(245,158,11,0.9)' : 'none',
                }}
              />
            );
          })}
        </div>

        {/* Animated Layers Track Summary */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {project.layers
            .filter((l) => l.animation !== 'none')
            .map((l) => {
              const startPct = Math.min(100, (l.animStart / project.duration) * 100);
              const widthPct = Math.min(100 - startPct, (l.animDuration / project.duration) * 100);
              return (
                <div
                  key={l.id}
                  style={{
                    position: 'relative',
                    height: 18,
                    background: 'var(--bg-0)',
                    borderRadius: 4,
                    border: '1px solid #1e2333',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      left: `${startPct}%`,
                      width: `${Math.max(2, widthPct)}%`,
                      top: 2,
                      bottom: 2,
                      background: 'rgba(16, 185, 129, 0.35)',
                      border: '1px solid #10b981',
                      borderRadius: 3,
                    }}
                  />
                  <span
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      fontSize: 10,
                      paddingLeft: 6,
                      color: 'var(--text-1)',
                      lineHeight: '18px',
                    }}
                  >
                    {l.name} — {l.animation} @ {l.animStart.toFixed(1)}s
                  </span>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};
