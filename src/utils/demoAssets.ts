import { CameraKeyframe, ProjectState, SceneLayer } from '../types';

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const BUILTIN_PROPS: { name: string; width: number; height: number; dataUrl: string }[] = [
  {
    name: 'Starburst',
    width: 400,
    height: 400,
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
        <polygon fill="#b91c1c" stroke="#fef2f2" stroke-width="6" points="
          200,15 235,115 330,45 275,145 385,155 290,215 370,305 260,275 265,385 200,295 135,385 140,275 30,305 110,215 15,155 125,145 70,45 165,115
        "/>
      </svg>
    `),
  },
  {
    name: "We're OPEN Stamp",
    width: 460,
    height: 260,
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 260">
        <rect x="14" y="14" width="432" height="232" rx="22" fill="#881337" stroke="#fde68a" stroke-width="8" stroke-dasharray="18 8"/>
        <text x="230" y="95" text-anchor="middle" fill="#fde68a" font-family="Georgia, serif" font-style="italic" font-size="44" font-weight="bold">We're</text>
        <text x="230" y="195" text-anchor="middle" fill="#ffffff" font-family="Impact, Arial Black, sans-serif" font-size="94" letter-spacing="6">OPEN</text>
      </svg>
    `),
  },
  {
    name: 'Street Sign',
    width: 480,
    height: 260,
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 260">
        <rect x="228" y="40" width="24" height="220" fill="#9ca3af" stroke="#374151" stroke-width="4"/>
        <polygon points="40,30 390,30 430,70 390,110 40,110" fill="#991b1b" stroke="#ffffff" stroke-width="5"/>
        <text x="220" y="82" text-anchor="middle" fill="#ffffff" font-family="Arial Black, sans-serif" font-size="34">PROMO 3D</text>
        <polygon points="440,130 90,130 50,170 90,210 440,210" fill="#7f1d1d" stroke="#ffffff" stroke-width="5"/>
        <text x="255" y="182" text-anchor="middle" fill="#fde68a" font-family="Arial Black, sans-serif" font-size="32">WAVE 2</text>
      </svg>
    `),
  },
  {
    name: 'Exclamation !!!',
    width: 260,
    height: 240,
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 240">
        <g fill="#dc2626" stroke="#ffffff" stroke-width="6">
          <polygon points="40,30 75,20 65,155 45,155"/>
          <circle cx="55" cy="185" r="14"/>
          <polygon points="110,15 150,15 140,155 120,155"/>
          <circle cx="130" cy="185" r="14"/>
          <polygon points="185,20 220,30 205,155 185,155"/>
          <circle cx="195" cy="185" r="14"/>
        </g>
      </svg>
    `),
  },
  {
    name: 'Gold Seal Badge',
    width: 320,
    height: 320,
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320">
        <circle cx="160" cy="160" r="145" fill="#14532d" stroke="#facc15" stroke-width="10"/>
        <circle cx="160" cy="160" r="122" fill="none" stroke="#facc15" stroke-width="3" stroke-dasharray="10 6"/>
        <polygon points="160,65 186,125 250,130 200,172 216,235 160,200 104,235 120,172 70,130 134,125" fill="#facc15"/>
      </svg>
    `),
  },
];

export function createPromoWhipPanKeyframes(): CameraKeyframe[] {
  return [
    { id: 'kf-0', time: 0.0, x: 0, y: 0, z: 4.4, pitch: 0, yaw: 0, roll: 0, fov: 45, easing: 'linear' },
    { id: 'kf-1', time: 1.0, x: 0, y: 0, z: 4.7, pitch: 0, yaw: 0, roll: 0, fov: 45, easing: 'easeInOut' },
    { id: 'kf-2', time: 1.7, x: -1.7, y: 0.2, z: 5.5, pitch: 1, yaw: 6, roll: -2, fov: 46, easing: 'whip' },
    { id: 'kf-3', time: 2.9, x: -1.5, y: 0.15, z: 5.8, pitch: 0, yaw: 4, roll: 0, fov: 46, easing: 'easeInOut' },
    { id: 'kf-4', time: 3.6, x: 1.7, y: 0.15, z: 5.4, pitch: -1, yaw: -6, roll: 2, fov: 46, easing: 'whip' },
    { id: 'kf-5', time: 5.0, x: 1.5, y: 0.1, z: 5.9, pitch: 0, yaw: -4, roll: 0, fov: 46, easing: 'easeInOut' },
    { id: 'kf-6', time: 5.8, x: 0, y: 0, z: 8.2, pitch: 0, yaw: 0, roll: 0, fov: 45, easing: 'whip' },
    { id: 'kf-7', time: 7.8, x: 0, y: 0, z: 7.7, pitch: 0, yaw: 0, roll: 0, fov: 45, easing: 'easeInOut' },
    { id: 'kf-8', time: 9.0, x: 0, y: 0, z: 4.4, pitch: 0, yaw: 0, roll: 0, fov: 45, easing: 'whip' },
  ];
}

export function createInitialDemoProject(): ProjectState {
  const bgSvg = svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
      <defs>
        <pattern id="brick" width="120" height="60" patternUnits="userSpaceOnUse">
          <rect width="120" height="60" fill="#a16250"/>
          <rect x="2" y="2" width="56" height="26" rx="2" fill="#b4715d"/>
          <rect x="62" y="2" width="56" height="26" rx="2" fill="#ac6a57"/>
          <rect x="-28" y="32" width="56" height="26" rx="2" fill="#ac6a57"/>
          <rect x="32" y="32" width="56" height="26" rx="2" fill="#b87662"/>
          <rect x="92" y="32" width="56" height="26" rx="2" fill="#a86653"/>
        </pattern>
        <linearGradient id="sun" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fde68a" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.2"/>
        </linearGradient>
      </defs>
      <rect width="1280" height="720" fill="url(#brick)"/>
      <rect width="1280" height="720" fill="url(#sun)"/>
      <ellipse cx="140" cy="660" rx="190" ry="120" fill="#166534"/>
      <ellipse cx="1140" cy="650" rx="210" ry="130" fill="#15803d"/>
    </svg>
  `);

  const personSvg = (shirt: string, hair: string) =>
    svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 460">
        <ellipse cx="140" cy="115" rx="56" ry="66" fill="${hair}"/>
        <circle cx="140" cy="120" r="44" fill="#f3c6a5"/>
        <circle cx="124" cy="115" r="5" fill="#1f2937"/>
        <circle cx="156" cy="115" r="5" fill="#1f2937"/>
        <path d="M124 138 Q140 152 156 138" stroke="#7c2d12" stroke-width="4" fill="none" stroke-linecap="round"/>
        <path d="M55 450 L75 210 Q140 185 205 210 L225 450 Z" fill="${shirt}"/>
        <rect x="122" y="210" width="36" height="240" fill="#1e293b"/>
      </svg>
    `);

  const layers: SceneLayer[] = [
    {
      id: 'layer-bg',
      name: 'Brick Wall Background',
      kind: 'background',
      dataUrl: bgSvg,
      width: 1280,
      height: 720,
      x: 0,
      y: 0,
      z: -3.2,
      scale: 1.06,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      opacity: 1,
      visible: true,
      animation: 'none',
      animStart: 0,
      animDuration: 0.6,
      floatAmp: 0,
      floatSpeed: 0.4,
      autoCompensateZ: true,
    },
    {
      id: 'layer-p1',
      name: 'Person 1 (Left)',
      kind: 'person',
      dataUrl: personSvg('#9f1239', '#1e293b'),
      width: 280,
      height: 460,
      x: -2.1,
      y: -0.4,
      z: -0.4,
      scale: 0.72,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      opacity: 1,
      visible: true,
      animation: 'none',
      animStart: 0,
      animDuration: 0.5,
      floatAmp: 0.02,
      floatSpeed: 0.5,
      autoCompensateZ: true,
    },
    {
      id: 'layer-p3',
      name: 'Person 3 (Right)',
      kind: 'person',
      dataUrl: personSvg('#be123c', '#f8fafc'),
      width: 280,
      height: 460,
      x: 2.1,
      y: -0.35,
      z: -0.1,
      scale: 0.72,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      opacity: 1,
      visible: true,
      animation: 'none',
      animStart: 0,
      animDuration: 0.5,
      floatAmp: 0.02,
      floatSpeed: 0.55,
      autoCompensateZ: true,
    },
    {
      id: 'layer-p2',
      name: 'Person 2 (Center)',
      kind: 'person',
      dataUrl: personSvg('#881337', '#0f172a'),
      width: 280,
      height: 460,
      x: 0.05,
      y: -0.45,
      z: 0.45,
      scale: 0.8,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      opacity: 1,
      visible: true,
      animation: 'none',
      animStart: 0,
      animDuration: 0.5,
      floatAmp: 0.02,
      floatSpeed: 0.45,
      autoCompensateZ: true,
    },
    {
      id: 'layer-prop-open',
      name: "We're OPEN Stamp",
      kind: 'asset',
      dataUrl: BUILTIN_PROPS[1].dataUrl,
      width: 460,
      height: 260,
      x: -2.3,
      y: 1.1,
      z: 0.85,
      scale: 0.34,
      rotX: 0,
      rotY: 4,
      rotZ: -8,
      opacity: 1,
      visible: true,
      animation: 'pop',
      animStart: 1.5,
      animDuration: 0.45,
      floatAmp: 0.03,
      floatSpeed: 0.7,
      autoCompensateZ: true,
    },
    {
      id: 'layer-prop-burst',
      name: 'Starburst',
      kind: 'asset',
      dataUrl: BUILTIN_PROPS[0].dataUrl,
      width: 400,
      height: 400,
      x: 2.3,
      y: 0.9,
      z: -0.3,
      scale: 0.45,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      opacity: 1,
      visible: true,
      animation: 'spin-z',
      animStart: 3.4,
      animDuration: 0.5,
      floatAmp: 0.02,
      floatSpeed: 0.8,
      autoCompensateZ: true,
    },
    {
      id: 'layer-prop-sign',
      name: 'Street Sign',
      kind: 'asset',
      dataUrl: BUILTIN_PROPS[2].dataUrl,
      width: 480,
      height: 260,
      x: -2.0,
      y: -1.1,
      z: 1.3,
      scale: 0.38,
      rotX: 0,
      rotY: 8,
      rotZ: -4,
      opacity: 1,
      visible: true,
      animation: 'slide-left',
      animStart: 4.8,
      animDuration: 0.45,
      floatAmp: 0.015,
      floatSpeed: 0.6,
      autoCompensateZ: true,
    },
    {
      id: 'layer-prop-seal',
      name: 'Gold Seal Badge',
      kind: 'asset',
      dataUrl: BUILTIN_PROPS[4].dataUrl,
      width: 320,
      height: 320,
      x: 2.35,
      y: 1.3,
      z: 1.6,
      scale: 0.28,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      opacity: 1,
      visible: true,
      animation: 'pop',
      animStart: 0.2,
      animDuration: 0.5,
      floatAmp: 0.02,
      floatSpeed: 0.6,
      autoCompensateZ: true,
    },
  ];

  return {
    name: 'Promo 3D Parallax Project',
    aspectRatio: '16:9',
    duration: 9,
    layers,
    keyframes: createPromoWhipPanKeyframes(),
    mouseParallax: false,
    mouseStrength: 1.0,
    vignette: 0.25,
    dofBlur: 0,
  };
}
