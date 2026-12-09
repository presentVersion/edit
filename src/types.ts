export type LayerKind = 'background' | 'person' | 'asset';

export type AnimationPreset =
  | 'none'
  | 'pop'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'spin-y'
  | 'spin-z'
  | 'float';

export type EasingType = 'linear' | 'easeInOut' | 'whip' | 'bounce' | 'easeOut';

export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5';

export type ExportResolution = '1080p' | '4k' | '8k';

export interface SceneLayer {
  id: string;
  name: string;
  kind: LayerKind;
  dataUrl: string;
  width: number;
  height: number;
  /** 3D position in world units (canvas height ~ 6 units at z=0) */
  x: number;
  y: number;
  z: number;
  scale: number;
  rotX: number; // degrees
  rotY: number; // degrees
  rotZ: number; // degrees
  opacity: number; // 0..1
  visible: boolean;
  /** Entrance / motion animation */
  animation: AnimationPreset;
  animStart: number; // seconds
  animDuration: number; // seconds
  floatAmp: number; // subtle idle bobbing amplitude
  floatSpeed: number; // Hz
  /** Keep apparent size when changing Z relative to reference camera distance */
  autoCompensateZ: boolean;
}

export interface CameraKeyframe {
  id: string;
  time: number;
  x: number;
  y: number;
  z: number; // default camera z is 8
  pitch: number; // degrees
  yaw: number; // degrees
  roll: number; // degrees
  fov: number; // degrees
  easing: EasingType;
}

export interface ProjectState {
  name: string;
  aspectRatio: AspectRatio;
  duration: number;
  layers: SceneLayer[];
  keyframes: CameraKeyframe[];
  mouseParallax: boolean;
  mouseStrength: number;
  vignette: number;
  dofBlur: number;
}
