import { CameraKeyframe, EasingType, SceneLayer } from '../types';

export function applyEasing(t: number, easing: EasingType): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'linear':
      return x;
    case 'easeOut':
      return 1 - Math.pow(1 - x, 3);
    case 'easeInOut':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'whip': {
      // Snappy S-curve (quintic) for fast whip-pan transitions
      return x < 0.5 ? 16 * Math.pow(x, 5) : 1 - Math.pow(-2 * x + 2, 5) / 2;
    }
    case 'bounce': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    default:
      return x;
  }
}

export function sampleCameraAtTime(
  keyframes: CameraKeyframe[],
  time: number
): Omit<CameraKeyframe, 'id' | 'time' | 'easing'> {
  if (keyframes.length === 0) {
    return { x: 0, y: 0, z: 8, pitch: 0, yaw: 0, roll: 0, fov: 45 };
  }
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (time <= sorted[0].time) {
    const k = sorted[0];
    return { x: k.x, y: k.y, z: k.z, pitch: k.pitch, yaw: k.yaw, roll: k.roll, fov: k.fov };
  }
  if (time >= sorted[sorted.length - 1].time) {
    const k = sorted[sorted.length - 1];
    return { x: k.x, y: k.y, z: k.z, pitch: k.pitch, yaw: k.yaw, roll: k.roll, fov: k.fov };
  }

  let a = sorted[0];
  let b = sorted[1];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (time >= sorted[i].time && time <= sorted[i + 1].time) {
      a = sorted[i];
      b = sorted[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, b.time - a.time);
  const rawT = (time - a.time) / span;
  const e = applyEasing(rawT, b.easing);

  const lerp = (v1: number, v2: number) => v1 + (v2 - v1) * e;
  return {
    x: lerp(a.x, b.x),
    y: lerp(a.y, b.y),
    z: lerp(a.z, b.z),
    pitch: lerp(a.pitch, b.pitch),
    yaw: lerp(a.yaw, b.yaw),
    roll: lerp(a.roll, b.roll),
    fov: lerp(a.fov, b.fov),
  };
}

export function computeLayerTransformAtTime(layer: SceneLayer, time: number, baseCamZ = 8) {
  const zComp = layer.autoCompensateZ ? Math.max(0.15, (baseCamZ - layer.z) / baseCamZ) : 1;

  let dx = 0;
  let dy = 0;
  let dz = 0;
  let dScale = 1;
  let dRotX = 0;
  let dRotY = 0;
  let dRotZ = 0;
  let dOpacity = 1;

  const tRel = time - layer.animStart;
  const dur = Math.max(0.05, layer.animDuration);

  if (layer.animation !== 'none' && layer.animation !== 'float') {
    if (tRel < 0) {
      dOpacity = 0;
      dScale = 0.001;
    } else if (tRel < dur) {
      const p = tRel / dur;
      switch (layer.animation) {
        case 'pop': {
          const e = applyEasing(p, 'bounce');
          dScale = Math.max(0.001, e);
          dOpacity = Math.min(1, p * 4);
          break;
        }
        case 'slide-left': {
          const e = applyEasing(p, 'whip');
          dx = (1 - e) * -5.5;
          dOpacity = Math.min(1, p * 3);
          break;
        }
        case 'slide-right': {
          const e = applyEasing(p, 'whip');
          dx = (1 - e) * 5.5;
          dOpacity = Math.min(1, p * 3);
          break;
        }
        case 'slide-up': {
          const e = applyEasing(p, 'whip');
          dy = (1 - e) * -4.2;
          dOpacity = Math.min(1, p * 3);
          break;
        }
        case 'slide-down': {
          const e = applyEasing(p, 'whip');
          dy = (1 - e) * 4.2;
          dOpacity = Math.min(1, p * 3);
          break;
        }
        case 'spin-y': {
          const e = applyEasing(p, 'easeOut');
          dRotY = (1 - e) * 180;
          dScale = 0.3 + 0.7 * e;
          dOpacity = Math.min(1, p * 3);
          break;
        }
        case 'spin-z': {
          const e = applyEasing(p, 'bounce');
          dRotZ = (1 - e) * -45;
          dScale = Math.max(0.001, e);
          dOpacity = Math.min(1, p * 4);
          break;
        }
      }
    }
  }

  // Idle float bobbing
  if (layer.floatAmp > 0) {
    dy += Math.sin(time * layer.floatSpeed * Math.PI * 2 + layer.x) * layer.floatAmp;
    dRotZ += Math.cos(time * layer.floatSpeed * Math.PI * 1.5) * (layer.floatAmp * 8);
  }

  return {
    x: layer.x + dx,
    y: layer.y + dy,
    z: layer.z + dz,
    scale: layer.scale * zComp * dScale,
    rotX: ((layer.rotX + dRotX) * Math.PI) / 180,
    rotY: ((layer.rotY + dRotY) * Math.PI) / 180,
    rotZ: ((layer.rotZ + dRotZ) * Math.PI) / 180,
    opacity: layer.opacity * dOpacity,
  };
}
