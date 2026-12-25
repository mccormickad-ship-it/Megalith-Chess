import * as THREE from 'three';

function applyTextureDefaults(tex: THREE.CanvasTexture, anisotropy: number) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createWoodTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5a2d1c';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 150; i++) {
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(28, 12, 6, 0.28)' : 'rgba(130, 72, 42, 0.17)';
    ctx.lineWidth = 1 + ((i * 7) % 3);
    ctx.beginPath();
    const y = (i / 150) * 512;
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 48) {
      ctx.lineTo(x, y + Math.sin(x * 0.018 + i * 0.8) * 5.5);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return applyTextureDefaults(tex, anisotropy);
}

export function createSunStoneTileTexture(
  isLight: boolean,
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = isLight ? '#e8e0d0' : '#1f2328';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle carved stone grain speckles (deterministic pseudo-random)
  for (let i = 0; i < 300; i++) {
    const px = ((i * 97) % 253) + 1;
    const py = ((i * 53 + Math.floor(i / 5) * 19) % 253) + 1;
    const alpha = 0.03 + ((i * 13) % 7) * 0.01;
    ctx.fillStyle = isLight
      ? `rgba(110, 88, 62, ${alpha})`
      : `rgba(47, 163, 168, ${alpha})`;
    ctx.fillRect(px, py, 2 + (i % 2), 2);
  }

  // Aztec Sun Stone radial motif
  ctx.save();
  ctx.translate(128, 128);
  const strokeMain = isLight
    ? 'rgba(65, 48, 30, 0.42)'
    : 'rgba(47, 163, 168, 0.52)';
  const strokeAccent = isLight
    ? 'rgba(201, 162, 75, 0.58)'
    : 'rgba(130, 224, 228, 0.34)';

  ctx.strokeStyle = strokeMain;
  ctx.lineWidth = 4;
  ctx.strokeRect(-118, -118, 236, 236);

  const radii = [94, 72, 46, 22];
  radii.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx % 2 === 0 ? strokeMain : strokeAccent;
    ctx.lineWidth = idx === 0 ? 4 : 2.5;
    ctx.stroke();
  });

  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 46, Math.sin(ang) * 46);
    ctx.lineTo(Math.cos(ang) * 94, Math.sin(ang) * 94);
    ctx.strokeStyle = a % 2 === 0 ? strokeMain : strokeAccent;
    ctx.lineWidth = a % 2 === 0 ? 3 : 1.5;
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  return applyTextureDefaults(tex, anisotropy);
}

export function createMitlaBorderTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#2fa3a8';
  ctx.fillRect(0, 0, 1024, 128);

  ctx.fillStyle = '#183b3e';
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillRect(0, 116, 1024, 12);

  // Step-fret (xicalcoliuhqui) repeat
  ctx.strokeStyle = '#143235';
  ctx.lineWidth = 10;
  const step = 128;
  for (let x = 0; x < 1024; x += step) {
    ctx.beginPath();
    ctx.moveTo(x + 12, 100);
    ctx.lineTo(x + 12, 28);
    ctx.lineTo(x + 88, 28);
    ctx.lineTo(x + 88, 76);
    ctx.lineTo(x + 48, 76);
    ctx.lineTo(x + 48, 52);
    ctx.lineTo(x + 68, 52);
    ctx.stroke();

    ctx.fillStyle = '#c9a24b';
    ctx.fillRect(x + 100, 56, 14, 14);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  return applyTextureDefaults(tex, anisotropy);
}

export function createGlyphInlayTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e5c60';
  ctx.fillRect(0, 0, 512, 96);

  for (let i = 0; i < 6; i++) {
    const x = 18 + i * 82;
    ctx.fillStyle = '#e6decb';
    ctx.fillRect(x, 14, 64, 68);
    ctx.strokeStyle = '#1f2328';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 6, 20, 52, 56);
    ctx.beginPath();
    ctx.arc(x + 32, 48, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#c9a24b';
    ctx.fillRect(x + 20, 26, 24, 6);
  }

  const tex = new THREE.CanvasTexture(c);
  return applyTextureDefaults(tex, anisotropy);
}

export function createCoordinateLabelTexture(
  label: string,
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(232, 224, 208, 0.75)';
  ctx.font = '600 30px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 32, 33);
  const tex = new THREE.CanvasTexture(c);
  return applyTextureDefaults(tex, anisotropy);
}
