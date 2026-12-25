import * as THREE from 'three';
import type { PieceIdentity } from '../shared/types.ts';

export interface PieceMaterialSet {
  w: {
    primary: THREE.MeshStandardMaterial;
    accent: THREE.MeshStandardMaterial;
  };
  b: {
    primary: THREE.MeshStandardMaterial;
    accent: THREE.MeshStandardMaterial;
  };
  hitProxy: THREE.MeshBasicMaterial;
}

export function createPieceMaterials(): PieceMaterialSet {
  return {
    w: {
      primary: new THREE.MeshStandardMaterial({
        color: 0xe8e0d0,
        roughness: 0.72,
        metalness: 0.06,
      }),
      accent: new THREE.MeshStandardMaterial({
        color: 0xc9a24b,
        roughness: 0.28,
        metalness: 0.88,
      }),
    },
    b: {
      primary: new THREE.MeshStandardMaterial({
        color: 0x1d2126,
        roughness: 0.42,
        metalness: 0.22,
      }),
      accent: new THREE.MeshStandardMaterial({
        color: 0x2fa3a8,
        roughness: 0.44,
        metalness: 0.34,
      }),
    },
    hitProxy: new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  };
}

function addPart(
  group: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function buildMonumentMesh(
  piece: PieceIdentity,
  materials: PieceMaterialSet,
  square: string
): THREE.Group {
  const g = new THREE.Group();
  const matP = materials[piece.color].primary;
  const matA = materials[piece.color].accent;

  // Carved stepped square plinth base (bottom-center pivot at y=0)
  addPart(g, new THREE.BoxGeometry(0.82, 0.12, 0.82), matP, 0, 0.06, 0);
  addPart(g, new THREE.BoxGeometry(0.76, 0.04, 0.76), matA, 0, 0.13, 0);

  let hitHeight = 1.1;

  if (piece.type === 'r') {
    if (piece.variant === 'el_castillo') {
      let y = 0.15;
      for (let i = 0; i < 9; i++) {
        const w = 0.74 - i * 0.048;
        const h = 0.095;
        addPart(
          g,
          new THREE.BoxGeometry(w, h, w),
          i % 3 === 0 ? matA : matP,
          0,
          y + h / 2,
          0
        );
        y += h;
      }
      for (let s = 0; s < 4; s++) {
        const stair = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.94, 0.1), matP);
        const ang = s * (Math.PI / 2);
        stair.position.set(Math.sin(ang) * 0.27, 0.56, Math.cos(ang) * 0.27);
        stair.rotation.y = ang;
        stair.rotation.x = -0.26;
        stair.castShadow = true;
        stair.receiveShadow = true;
        g.add(stair);
      }
      addPart(g, new THREE.BoxGeometry(0.28, 0.22, 0.28), matP, 0, y + 0.11, 0);
      addPart(g, new THREE.BoxGeometry(0.32, 0.06, 0.32), matA, 0, y + 0.24, 0);
      hitHeight = 1.35;
    } else {
      let y = 0.15;
      for (let i = 0; i < 5; i++) {
        const w = 0.84 - i * 0.1;
        const h = 0.16;
        addPart(
          g,
          new THREE.BoxGeometry(w, h, w),
          i === 4 ? matA : matP,
          0,
          y + h / 2,
          0
        );
        y += h;
      }
      addPart(g, new THREE.BoxGeometry(0.26, 0.85, 0.14), matA, 0, 0.52, 0.31, -0.32, 0, 0);
      addPart(g, new THREE.BoxGeometry(0.32, 0.14, 0.32), matP, 0, y + 0.07, 0);
      hitHeight = 1.25;
    }
  } else if (piece.type === 'n') {
    addPart(g, new THREE.BoxGeometry(0.56, 0.42, 0.48), matP, 0, 0.35, 0);
    addPart(g, new THREE.BoxGeometry(0.72, 0.22, 0.36), matA, 0, 0.56, 0);
    addPart(g, new THREE.BoxGeometry(0.46, 0.4, 0.46), matP, 0, 0.82, 0.04);
    addPart(g, new THREE.BoxGeometry(0.28, 0.14, 0.22), matA, 0, 0.72, 0.26);
    addPart(g, new THREE.ConeGeometry(0.035, 0.12, 6), matP, -0.09, 0.65, 0.32, Math.PI, 0, 0);
    addPart(g, new THREE.ConeGeometry(0.035, 0.12, 6), matP, 0.09, 0.65, 0.32, Math.PI, 0, 0);
    addPart(g, new THREE.CylinderGeometry(0.09, 0.09, 0.1, 12), matA, -0.18, 1.04, 0.02, Math.PI / 2, 0, 0);
    addPart(g, new THREE.CylinderGeometry(0.09, 0.09, 0.1, 12), matA, 0.18, 1.04, 0.02, Math.PI / 2, 0, 0);
    hitHeight = 1.25;
  } else if (piece.type === 'b') {
    addPart(g, new THREE.CylinderGeometry(0.2, 0.3, 0.72, 8), matP, 0, 0.5, 0);
    addPart(g, new THREE.BoxGeometry(0.56, 0.08, 0.12), matA, 0, 0.74, 0.16, 0, 0, 0.25);
    addPart(g, new THREE.BoxGeometry(0.28, 0.28, 0.28), matP, 0, 0.98, 0);
    addPart(g, new THREE.BoxGeometry(0.38, 0.18, 0.22), matA, 0, 1.2, -0.02);
    addPart(g, new THREE.BoxGeometry(0.26, 0.22, 0.18), matP, 0, 1.38, -0.02);
    addPart(g, new THREE.BoxGeometry(0.14, 0.16, 0.14), matA, 0, 1.54, -0.02);
    hitHeight = 1.65;
  } else if (piece.type === 'q') {
    addPart(g, new THREE.CylinderGeometry(0.24, 0.36, 0.85, 10), matP, 0, 0.56, 0);
    addPart(g, new THREE.TorusGeometry(0.24, 0.055, 8, 18), matA, 0, 0.92, 0, Math.PI / 2, 0, 0);
    addPart(g, new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16), matA, 0, 0.74, 0.25, Math.PI / 2, 0, 0);
    addPart(g, new THREE.BoxGeometry(0.3, 0.3, 0.28), matP, 0, 1.15, 0);
    addPart(g, new THREE.BoxGeometry(0.24, 0.34, 0.14), matA, -0.18, 1.42, -0.04, 0, 0, 0.35);
    addPart(g, new THREE.BoxGeometry(0.24, 0.34, 0.14), matA, 0.18, 1.42, -0.04, 0, 0, -0.35);
    addPart(g, new THREE.SphereGeometry(0.12, 12, 12), matA, 0, 1.38, 0);
    hitHeight = 1.75;
  } else if (piece.type === 'k') {
    addPart(g, new THREE.CylinderGeometry(0.26, 0.38, 0.95, 8), matP, 0, 0.62, 0);
    addPart(g, new THREE.BoxGeometry(0.62, 0.14, 0.56), matA, 0, 0.58, 0);
    addPart(g, new THREE.CylinderGeometry(0.035, 0.035, 1.25, 8), matA, 0.34, 0.85, 0.12);
    addPart(g, new THREE.OctahedronGeometry(0.09, 0), matA, 0.34, 1.48, 0.12);
    addPart(g, new THREE.BoxGeometry(0.32, 0.34, 0.3), matP, 0, 1.26, 0);
    addPart(g, new THREE.BoxGeometry(0.46, 0.1, 0.34), matA, 0, 1.45, 0);
    addPart(g, new THREE.BoxGeometry(0.62, 0.24, 0.14), matP, 0, 1.62, -0.05);
    addPart(g, new THREE.BoxGeometry(0.42, 0.26, 0.12), matA, 0, 1.84, -0.05);
    addPart(g, new THREE.ConeGeometry(0.14, 0.26, 6), matA, 0, 2.06, -0.05);
    hitHeight = 2.2;
  } else {
    // Olmec Colossal Head Pawn with unique monument proportions
    const hs = piece.hScale ?? 1.0;
    const wf = piece.wideFactor ?? 1.0;
    const ct = piece.capTilt ?? 0.0;
    const head = addPart(g, new THREE.SphereGeometry(0.34, 14, 12), matP, 0, 0.44 * hs, 0);
    head.scale.set(wf, 1.08 * hs, 0.96);
    addPart(g, new THREE.CylinderGeometry(0.32 * wf, 0.36 * wf, 0.2, 12), matA, 0, 0.68 * hs, 0, ct, 0, 0);
    addPart(g, new THREE.BoxGeometry(0.44 * wf, 0.09, 0.18), matP, 0, 0.54 * hs, 0.24);
    addPart(g, new THREE.BoxGeometry(0.14, 0.14, 0.12), matP, 0, 0.43 * hs, 0.31);
    addPart(g, new THREE.BoxGeometry(0.24, 0.08, 0.1), matA, 0, 0.3 * hs, 0.29);
    addPart(g, new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), matA, -0.34 * wf, 0.44 * hs, 0.0, 0, 0, Math.PI / 2);
    addPart(g, new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), matA, 0.34 * wf, 0.44 * hs, 0.0, 0, 0, Math.PI / 2);
    hitHeight = 0.95;
  }

  // Invisible generous raycast cylinder for accurate mobile touch selection
  const proxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.52, hitHeight, 8),
    materials.hitProxy
  );
  proxy.position.set(0, hitHeight / 2, 0);
  proxy.userData = { kind: 'piece', pieceId: piece.id, square };
  proxy.layers.set(1);
  g.add(proxy);

  g.rotation.y = piece.color === 'w' ? Math.PI : 0;
  g.userData = {
    pieceId: piece.id,
    typeKey: `${piece.type}_${piece.variant}_${piece.color}`,
    square,
  };
  return g;
}

export function disposeGroup(group: THREE.Group) {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      child.geometry.dispose();
    }
  });
}
