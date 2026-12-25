import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FILES } from '../shared/roster.ts';
import type { PieceColor, PieceIdentity } from '../shared/types.ts';
import {
  buildMonumentMesh,
  createPieceMaterials,
  disposeGroup,
  type PieceMaterialSet,
} from './pieceFactory.ts';
import {
  createCoordinateLabelTexture,
  createGlyphInlayTexture,
  createMitlaBorderTexture,
  createSunStoneTileTexture,
  createWoodTexture,
} from './textures.ts';

export type CameraPreset = 'w' | 'b' | 'top' | 'orbit';

export interface BoardHighlightState {
  selectedSquare: string | null;
  legalSquares: string[];
  captureSquares: string[];
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
}

interface PieceAnim {
  group: THREE.Group;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  elapsed: number;
  duration: number;
  arcHeight: number;
}

interface DyingPiece {
  group: THREE.Group;
  elapsed: number;
  duration: number;
  startScale: number;
}

const TILE_SIZE = 1.15;
const BOARD_DIM = TILE_SIZE * 8;
const PIECE_BASE_Y = 0.07;

const _tmpVec = new THREE.Vector3();
const _targetOrigin = new THREE.Vector3(0, 0.35, 0);

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function squareToWorld(square: string): { x: number; z: number } {
  const col = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rank = Number(square[1]); // 1..8
  const row = 8 - rank; // rank 8 -> row 0 (-Z), rank 1 -> row 7 (+Z)
  return {
    x: (col - 3.5) * TILE_SIZE,
    z: (row - 3.5) * TILE_SIZE,
  };
}

export class MesoamericanBoardEngine {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private pieceMaterials: PieceMaterialSet;
  private pieceGroups = new Map<string, THREE.Group>();
  private highlightGroup = new THREE.Group();
  private tileMeshes: THREE.Mesh[] = [];
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private clock = new THREE.Clock();

  private activeAnims = new Map<string, PieceAnim>();
  private dyingPieces: DyingPiece[] = [];

  private highlightMaterials: {
    selected: THREE.MeshBasicMaterial;
    legal: THREE.MeshBasicMaterial;
    capture: THREE.MeshBasicMaterial;
    lastMove: THREE.MeshBasicMaterial;
    check: THREE.MeshBasicMaterial;
  };

  private camPreset: CameraPreset = 'orbit';
  private camGoal: THREE.Vector3 | null = null;
  private orbitAngle = 0.35;
  private rafId = 0;
  private disposed = false;
  private contextLost = false;
  private activePointers = new Set<number>();
  private pointerDownPos = { x: 0, y: 0, id: -1 };
  private multiTouchGesture = false;

  private onSquareTap: (square: string) => void;
  private onContextLostChange?: (lost: boolean) => void;
  private resizeObserver: ResizeObserver;
  private disposableTextures: THREE.Texture[] = [];
  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];

  private envRT: THREE.WebGLRenderTarget | null = null;

  constructor(
    container: HTMLElement,
    onSquareTap: (square: string) => void,
    onContextLostChange?: (lost: boolean) => void
  ) {
    this.container = container;
    this.onSquareTap = onSquareTap;
    this.onContextLostChange = onContextLostChange;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x16110e);
    this.scene.fog = new THREE.FogExp2(0x16110e, 0.02);

    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Studio environment map for realistic gold & obsidian reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // Warm/cool gallery lighting rig
    const hemi = new THREE.HemisphereLight(0xffe9c8, 0x26201c, 0.68);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dc, 1.38);
    key.position.set(8, 16, 10);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.width = 2048;
    key.shadow.mapSize.height = 2048;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 42;
    const d = 8.5;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const rimGold = new THREE.PointLight(0xd9a84e, 0.6, 28);
    rimGold.position.set(-10, 6, -8);
    this.scene.add(rimGold);

    const rimTeal = new THREE.PointLight(0x2fa3a8, 0.5, 26);
    rimTeal.position.set(10, 5, -9);
    this.scene.add(rimTeal);

    // OrbitControls tuned for mobile touch
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 30;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.08;
    this.controls.minPolarAngle = 0.14;
    this.controls.target.copy(_targetOrigin);
    this.controls.addEventListener('start', this.handleControlsStart);

    // Only raycast against layer 1 (tiles + invisible piece tap cylinders)
    this.raycaster.layers.set(1);

    this.pieceMaterials = createPieceMaterials();
    this.disposableMats.push(
      this.pieceMaterials.w.primary,
      this.pieceMaterials.w.accent,
      this.pieceMaterials.b.primary,
      this.pieceMaterials.b.accent,
      this.pieceMaterials.hitProxy
    );

    this.highlightMaterials = {
      selected: new THREE.MeshBasicMaterial({
        color: 0xc9a24b,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      legal: new THREE.MeshBasicMaterial({
        color: 0x2fa3a8,
        transparent: true,
        opacity: 0.68,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      capture: new THREE.MeshBasicMaterial({
        color: 0xe05a47,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      lastMove: new THREE.MeshBasicMaterial({
        color: 0xc9a24b,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      check: new THREE.MeshBasicMaterial({
        color: 0xd93f32,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    };
    this.disposableMats.push(
      this.highlightMaterials.selected,
      this.highlightMaterials.legal,
      this.highlightMaterials.capture,
      this.highlightMaterials.lastMove,
      this.highlightMaterials.check
    );

    this.buildBoard();
    this.scene.add(this.highlightGroup);

    // Position camera for initial viewport aspect
    const startPos = this.computePresetPosition('orbit');
    this.camera.position.copy(startPos);
    this.controls.update();

    // Pre-compile shaders on real GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Input listeners
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointercancel', this.handlePointerCancel);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(this.container);

    this.tick();
  }

  private buildBoard() {
    const aniso = this.renderer.capabilities.getMaxAnisotropy();
    const woodTex = createWoodTexture(aniso);
    const mitlaTex = createMitlaBorderTexture(aniso);
    const glyphTex = createGlyphInlayTexture(aniso);
    const lightTileTex = createSunStoneTileTexture(true, aniso);
    const darkTileTex = createSunStoneTileTexture(false, aniso);
    this.disposableTextures.push(woodTex, mitlaTex, glyphTex, lightTileTex, darkTileTex);

    // Gallery table surface
    const tableGeo = new THREE.CylinderGeometry(18, 18, 0.5, 48);
    const tableMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x3b1f14,
      roughness: 0.85,
      metalness: 0.04,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.y = -0.95;
    table.receiveShadow = true;
    this.scene.add(table);
    this.disposableGeos.push(tableGeo);
    this.disposableMats.push(tableMat);

    // Raised mahogany box plinth
    const frameGeo = new THREE.BoxGeometry(BOARD_DIM + 2.2, 0.8, BOARD_DIM + 2.2);
    const frameMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x5a2d1c,
      roughness: 0.65,
      metalness: 0.08,
    });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.y = -0.35;
    frame.castShadow = true;
    frame.receiveShadow = true;
    this.scene.add(frame);
    this.disposableGeos.push(frameGeo);
    this.disposableMats.push(frameMat);

    // Mitla turquoise step-fret perimeter border
    const mitlaMat = new THREE.MeshStandardMaterial({
      map: mitlaTex,
      roughness: 0.46,
      metalness: 0.16,
    });
    this.disposableMats.push(mitlaMat);

    const borderW = BOARD_DIM + 1.05;
    const stripThick = 0.52;
    const stripHeight = 0.08;
    const stripConfigs = [
      { x: 0, z: -(BOARD_DIM / 2 + stripThick / 2), w: borderW + stripThick, d: stripThick },
      { x: 0, z: BOARD_DIM / 2 + stripThick / 2, w: borderW + stripThick, d: stripThick },
      { x: -(BOARD_DIM / 2 + stripThick / 2), z: 0, w: stripThick, d: BOARD_DIM },
      { x: BOARD_DIM / 2 + stripThick / 2, z: 0, w: stripThick, d: BOARD_DIM },
    ];
    for (const s of stripConfigs) {
      const geo = new THREE.BoxGeometry(s.w, stripHeight, s.d);
      const mesh = new THREE.Mesh(geo, mitlaMat);
      mesh.position.set(s.x, 0.06, s.z);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.disposableGeos.push(geo);
    }

    // Side glyph inlays
    const glyphGeo = new THREE.BoxGeometry(5.6, 0.46, 0.12);
    const glyphMat = new THREE.MeshStandardMaterial({
      map: glyphTex,
      roughness: 0.52,
      metalness: 0.14,
    });
    const frontGlyph = new THREE.Mesh(glyphGeo, glyphMat);
    frontGlyph.position.set(0, -0.32, (BOARD_DIM + 2.2) / 2 + 0.02);
    this.scene.add(frontGlyph);
    const backGlyph = new THREE.Mesh(glyphGeo, glyphMat);
    backGlyph.position.set(0, -0.32, -((BOARD_DIM + 2.2) / 2 + 0.02));
    this.scene.add(backGlyph);
    this.disposableGeos.push(glyphGeo);
    this.disposableMats.push(glyphMat);

    // Subtle carved coordinate labels along outer mahogany rim
    const coordGeo = new THREE.PlaneGeometry(0.42, 0.42);
    this.disposableGeos.push(coordGeo);
    const rimDist = BOARD_DIM / 2 + 0.8;

    for (let i = 0; i < 8; i++) {
      const fileTex = createCoordinateLabelTexture(FILES[i].toUpperCase(), aniso);
      const fileMat = new THREE.MeshBasicMaterial({
        map: fileTex,
        transparent: true,
        depthWrite: false,
      });
      this.disposableTextures.push(fileTex);
      this.disposableMats.push(fileMat);

      const x = (i - 3.5) * TILE_SIZE;
      const fSouth = new THREE.Mesh(coordGeo, fileMat);
      fSouth.rotation.x = -Math.PI / 2;
      fSouth.position.set(x, 0.075, rimDist);
      this.scene.add(fSouth);

      const fNorth = new THREE.Mesh(coordGeo, fileMat);
      fNorth.rotation.x = -Math.PI / 2;
      fNorth.rotation.z = Math.PI;
      fNorth.position.set(x, 0.075, -rimDist);
      this.scene.add(fNorth);

      const rankTex = createCoordinateLabelTexture(String(8 - i), aniso);
      const rankMat = new THREE.MeshBasicMaterial({
        map: rankTex,
        transparent: true,
        depthWrite: false,
      });
      this.disposableTextures.push(rankTex);
      this.disposableMats.push(rankMat);

      const z = (i - 3.5) * TILE_SIZE;
      const rWest = new THREE.Mesh(coordGeo, rankMat);
      rWest.rotation.x = -Math.PI / 2;
      rWest.position.set(-rimDist, 0.075, z);
      this.scene.add(rWest);

      const rEast = new THREE.Mesh(coordGeo, rankMat);
      rEast.rotation.x = -Math.PI / 2;
      rEast.rotation.z = Math.PI;
      rEast.position.set(rimDist, 0.075, z);
      this.scene.add(rEast);
    }

    // 8x8 interactive tiles
    const tileGeo = new THREE.BoxGeometry(TILE_SIZE - 0.02, 0.1, TILE_SIZE - 0.02);
    const lightMat = new THREE.MeshStandardMaterial({
      map: lightTileTex,
      roughness: 0.68,
      metalness: 0.08,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      map: darkTileTex,
      roughness: 0.46,
      metalness: 0.2,
    });
    this.disposableGeos.push(tileGeo);
    this.disposableMats.push(lightMat, darkMat);

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const isLight = (row + col) % 2 === 0;
        const square = `${FILES[col]}${8 - row}`;
        const tile = new THREE.Mesh(tileGeo, isLight ? lightMat : darkMat);
        const pos = squareToWorld(square);
        tile.position.set(pos.x, 0.02, pos.z);
        tile.receiveShadow = true;
        tile.userData = { kind: 'tile', square };
        tile.layers.enable(1);
        this.scene.add(tile);
        this.tileMeshes.push(tile);
      }
    }
  }

  /**
   * Scales camera distance automatically for narrow portrait phones so all 8 files stay visible.
   */
  private computePresetPosition(preset: CameraPreset): THREE.Vector3 {
    const aspect = Math.max(this.camera.aspect, 0.4);
    const portraitBoost = aspect < 1 ? THREE.MathUtils.clamp(1.08 / aspect, 1.0, 2.05) : 1.0;

    if (preset === 'w') {
      return new THREE.Vector3(0, 9.8 * portraitBoost * 0.92, 12.2 * portraitBoost);
    }
    if (preset === 'b') {
      return new THREE.Vector3(0, 9.8 * portraitBoost * 0.92, -12.2 * portraitBoost);
    }
    if (preset === 'top') {
      const dist = aspect < 1 ? 15.8 * portraitBoost : 15.2;
      return new THREE.Vector3(0, dist, 0.05);
    }
    // Orbit vantage
    const radius = 13.5 * portraitBoost;
    return new THREE.Vector3(
      Math.sin(this.orbitAngle) * radius,
      9.4 * (aspect < 1 ? 1.15 : 1),
      Math.cos(this.orbitAngle) * radius
    );
  }

  public setCameraPreset(preset: CameraPreset, instant = false) {
    this.camPreset = preset;
    if (preset === 'orbit') {
      this.camGoal = null;
      return;
    }
    const goal = this.computePresetPosition(preset);
    if (instant) {
      this.camera.position.copy(goal);
      this.controls.target.copy(_targetOrigin);
      this.controls.update();
      this.camGoal = null;
    } else {
      this.camGoal = goal;
    }
  }

  public setPerspectiveForColor(color: PieceColor, instant = false) {
    this.setCameraPreset(color, instant);
  }

  public syncPieces(piecesBySquare: Record<string, PieceIdentity>, animate = true) {
    const activeIds = new Set<string>();

    for (const [square, piece] of Object.entries(piecesBySquare)) {
      activeIds.add(piece.id);
      const pos = squareToWorld(square);
      const desiredTypeKey = `${piece.type}_${piece.variant}_${piece.color}`;
      let group = this.pieceGroups.get(piece.id);

      // Rebuild mesh if pawn promoted to another monument
      if (group && group.userData.typeKey !== desiredTypeKey) {
        this.scene.remove(group);
        disposeGroup(group);
        this.pieceGroups.delete(piece.id);
        this.activeAnims.delete(piece.id);
        group = undefined;
      }

      if (!group) {
        group = buildMonumentMesh(piece, this.pieceMaterials, square);
        group.position.set(pos.x, PIECE_BASE_Y, pos.z);
        this.scene.add(group);
        this.pieceGroups.set(piece.id, group);
        continue;
      }

      // Update square metadata on group and raycast hit proxy
      group.userData.square = square;
      group.traverse((child) => {
        if (child.userData?.kind === 'piece') {
          child.userData.square = square;
        }
      });

      const dx = group.position.x - pos.x;
      const dz = group.position.z - pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.05) {
        if (animate && !this.isSoftwareGl) {
          this.activeAnims.set(piece.id, {
            group,
            startPos: group.position.clone(),
            endPos: new THREE.Vector3(pos.x, PIECE_BASE_Y, pos.z),
            elapsed: 0,
            duration: THREE.MathUtils.clamp(0.24 + dist * 0.03, 0.24, 0.42),
            arcHeight: THREE.MathUtils.clamp(0.42 + dist * 0.08, 0.45, 1.05),
          });
        } else {
          this.activeAnims.delete(piece.id);
          group.position.set(pos.x, PIECE_BASE_Y, pos.z);
        }
      }
    }

    // Fade out captured / removed pieces
    for (const [id, group] of this.pieceGroups.entries()) {
      if (!activeIds.has(id)) {
        this.pieceGroups.delete(id);
        this.activeAnims.delete(id);
        if (animate && !this.isSoftwareGl) {
          this.dyingPieces.push({
            group,
            elapsed: 0,
            duration: 0.22,
            startScale: group.scale.x,
          });
        } else {
          this.scene.remove(group);
          disposeGroup(group);
        }
      }
    }
  }

  public setHighlights(state: BoardHighlightState) {
    while (this.highlightGroup.children.length > 0) {
      const child = this.highlightGroup.children[0];
      this.highlightGroup.remove(child);
      if (child instanceof THREE.Mesh && child.geometry) {
        child.geometry.dispose();
      }
    }

    const addPlane = (square: string, mat: THREE.Material, y: number, size: number) => {
      const pos = squareToWorld(square);
      const geo = new THREE.PlaneGeometry(size, size);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, y, pos.z);
      this.highlightGroup.add(mesh);
    };

    const addRing = (square: string, mat: THREE.Material, inner: number, outer: number, y: number) => {
      const pos = squareToWorld(square);
      const geo = new THREE.RingGeometry(inner, outer, 28);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, y, pos.z);
      this.highlightGroup.add(mesh);
    };

    const addDot = (square: string, mat: THREE.Material, radius: number, y: number) => {
      const pos = squareToWorld(square);
      const geo = new THREE.CircleGeometry(radius, 22);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, y, pos.z);
      this.highlightGroup.add(mesh);
    };

    if (state.lastMove) {
      addPlane(state.lastMove.from, this.highlightMaterials.lastMove, 0.074, TILE_SIZE - 0.06);
      addPlane(state.lastMove.to, this.highlightMaterials.lastMove, 0.074, TILE_SIZE - 0.06);
    }

    if (state.checkSquare) {
      addRing(state.checkSquare, this.highlightMaterials.check, 0.34, 0.56, 0.082);
    }

    if (state.selectedSquare) {
      addRing(state.selectedSquare, this.highlightMaterials.selected, 0.38, 0.55, 0.086);
    }

    for (const sq of state.legalSquares) {
      addDot(sq, this.highlightMaterials.legal, 0.21, 0.086);
    }

    for (const sq of state.captureSquares) {
      addRing(sq, this.highlightMaterials.capture, 0.36, 0.54, 0.088);
    }
  }

  private handleControlsStart = () => {
    this.camGoal = null;
    if (this.camPreset === 'orbit') {
      this.camPreset = 'w';
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.activePointers.add(e.pointerId);
    if (this.activePointers.size > 1) {
      this.multiTouchGesture = true;
      return;
    }
    this.multiTouchGesture = false;
    this.pointerDownPos = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };

  private handlePointerCancel = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size === 0) {
      this.multiTouchGesture = false;
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    this.activePointers.delete(e.pointerId);
    const wasMulti = this.multiTouchGesture;
    if (this.activePointers.size === 0) {
      this.multiTouchGesture = false;
    }
    if (wasMulti || e.pointerId !== this.pointerDownPos.id) return;

    const moveDist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    // Tolerant threshold for phone thumb taps without conflicting with orbit drags
    if (moveDist > 10) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const pieceProxies: THREE.Object3D[] = [];
    for (const g of this.pieceGroups.values()) {
      for (const child of g.children) {
        if (child.userData?.kind === 'piece') pieceProxies.push(child);
      }
    }

    const targets: THREE.Object3D[] = [...pieceProxies, ...this.tileMeshes];
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return;

    const hitSquare = hits[0].object.userData?.square;
    if (typeof hitSquare === 'string') {
      this.onSquareTap(hitSquare);
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.onContextLostChange?.(true);
  };

  private handleContextRestored = () => {
    this.contextLost = false;
    this.onContextLostChange?.(false);
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.rafId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.rafId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.rafId = window.setTimeout(cb, 80);
      }
    };
    this.rafId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (this.camPreset === 'orbit') {
      this.orbitAngle += dt * 0.16;
      const target = this.computePresetPosition('orbit');
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, target.x, 3.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, target.y, 3.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, target.z, 3.5, dt);
      this.controls.target.lerp(_targetOrigin, 1 - Math.exp(-5 * dt));
    } else if (this.camGoal) {
      const k = this.isSoftwareGl ? 100 : 6.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camGoal.x, k, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camGoal.y, k, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camGoal.z, k, dt);
      this.controls.target.lerp(_targetOrigin, 1 - Math.exp(-k * dt));
      _tmpVec.subVectors(this.camera.position, this.camGoal);
      if (_tmpVec.length() < 0.06) {
        this.camera.position.copy(this.camGoal);
        this.camGoal = null;
      }
    }

    // Advance piece lift-arc animations
    for (const [id, anim] of this.activeAnims.entries()) {
      anim.elapsed += dt;
      const t = Math.min(anim.elapsed / anim.duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      anim.group.position.lerpVectors(anim.startPos, anim.endPos, eased);
      anim.group.position.y = PIECE_BASE_Y + Math.sin(t * Math.PI) * anim.arcHeight;
      if (t >= 1) {
        anim.group.position.copy(anim.endPos);
        this.activeAnims.delete(id);
      }
    }

    // Advance capture shrink animations
    for (let i = this.dyingPieces.length - 1; i >= 0; i--) {
      const d = this.dyingPieces[i];
      d.elapsed += dt;
      const t = Math.min(d.elapsed / d.duration, 1);
      const s = Math.max(0.01, d.startScale * (1 - t));
      d.group.scale.setScalar(s);
      d.group.position.y = PIECE_BASE_Y - t * 0.25;
      if (t >= 1) {
        this.scene.remove(d.group);
        disposeGroup(d.group);
        this.dyingPieces.splice(i, 1);
      }
    }

    this.controls.update();

    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointercancel', this.handlePointerCancel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.dispose();

    for (const g of this.pieceGroups.values()) {
      this.scene.remove(g);
      disposeGroup(g);
    }
    this.pieceGroups.clear();

    for (const d of this.dyingPieces) {
      this.scene.remove(d.group);
      disposeGroup(d.group);
    }
    this.dyingPieces = [];

    for (const geo of this.disposableGeos) geo.dispose();
    for (const mat of this.disposableMats) mat.dispose();
    for (const tex of this.disposableTextures) tex.dispose();
    if (this.envRT) this.envRT.dispose();

    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
