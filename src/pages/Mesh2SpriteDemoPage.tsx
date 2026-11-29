import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CHARACTERS,
  STYLES,
  getDemoAssetPaths,
  type CharacterId,
  type SpriteMeta,
  type StyleId,
} from '../data/mesh2spriteDemo';
import { STATUS } from '../data/status';
import {
  Mesh2SpriteGlEngine,
  buildRpgMapCanvas,
  drawRpgFloorGlow,
  drawRpgProp,
  getRpgDrawSize,
  getRpgRoomLights,
  hexToRgb01,
  type ChannelMode,
  type LightParams,
  type RpgMapKind,
  type RpgTorchMode,
} from '../engine/mesh2spriteGl';
import { trackEvent } from '../utils/analytics';

type ViewMode = 'rpg' | 'grid4' | 'sheet';

const RPG_W = 768;
const RPG_H = 608;

const FOUR_UP_CARDS = [
  { id: 'dungeon', label: 'Dark Dungeon', lightBg: false, bgClass: 'bg-[#13151c]' },
  {
    id: 'checker',
    label: 'Transparent Checker',
    lightBg: false,
    bgStyle: {
      backgroundColor: '#1a1c24',
      backgroundImage:
        'linear-gradient(45deg, #242733 25%, transparent 25%), linear-gradient(-45deg, #242733 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #242733 75%), linear-gradient(-45deg, transparent 75%, #242733 75%)',
      backgroundSize: '16px 16px',
      backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
    },
  },
  { id: 'grass', label: 'RPG Grass', lightBg: false, bgClass: 'bg-[#3e5c33]' },
  { id: 'studio', label: 'Light Studio', lightBg: true, bgClass: 'bg-[#f3f1eb]' },
] as const;

const LIGHT_SWATCHES = [
  { hex: '#fff5e8', label: 'Warm White' },
  { hex: '#ffaa55', label: 'Brazier' },
  { hex: '#55c8ff', label: 'Crystal' },
  { hex: '#c084fc', label: 'Arcane' },
  { hex: '#86efac', label: 'Emerald' },
] as const;

interface LoadedClip {
  meta: SpriteMeta;
  albedoUrl: string;
  normalUrl: string;
  albedoImg: HTMLImageElement;
  normalImg: HTMLImageElement;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

export function Mesh2SpriteDemoPage() {
  const [character, setCharacter] = useState<CharacterId>('woman');
  const [styleId, setStyleId] = useState<StyleId>('hd-2d-rpg');
  const [view, setView] = useState<ViewMode>('rpg');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<SpriteMeta | null>(null);

  // RPG Walk Test state
  const [rpgMap, setRpgMap] = useState<RpgMapKind>('dungeon');
  const [torchMode, setTorchMode] = useState<RpgTorchMode>('fixed');

  // Tuning & Light state (synced to default Dungeon + 2 Fixed Lights)
  const [playing, setPlaying] = useState(true);
  const [fps, setFps] = useState(8);
  const [zoom, setZoom] = useState(3);
  const [channel, setChannel] = useState<ChannelMode>(0);
  const [useLight, setUseLight] = useState(true);
  const [rolloff, setRolloff] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [ambient, setAmbient] = useState(0.24);
  const [intensity, setIntensity] = useState(1.75);
  const [lightZ, setLightZ] = useState(0.62);
  const [lightHex, setLightHex] = useState('#fff5e8');
  const [dir, setDir] = useState(0);
  const [frame, setFrame] = useState(0);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [styleMetas, setStyleMetas] = useState<Partial<Record<StyleId, SpriteMeta>>>({});

  // Refs for animation loop & canvases
  const engineRef = useRef<Mesh2SpriteGlEngine | null>(null);
  const clipCacheRef = useRef<Map<string, LoadedClip>>(new Map());
  const activeClipRef = useRef<LoadedClip | null>(null);
  const rpgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const multiCanvasRefs = useRef<(HTMLCanvasElement | null)[]>([null, null, null, null]);
  const mapCacheRef = useRef<{ dungeon?: HTMLCanvasElement; grass?: HTMLCanvasElement }>({});

  const simRef = useRef({
    view: 'rpg' as ViewMode,
    rpgMap: 'dungeon' as RpgMapKind,
    torchMode: 'fixed' as RpgTorchMode,
    playing: true,
    fps: 8,
    zoom: 3,
    channel: 0 as ChannelMode,
    useLight: true,
    rolloff: true,
    showGrid: false,
    ambient: 0.24,
    intensity: 1.75,
    lightZ: 0.62,
    lightColor: hexToRgb01('#fff5e8'),
    lightXY: [0.68, 0.72] as [number, number],
    dir: 0,
    frame: 0,
    rpgX: RPG_W * 0.5,
    rpgY: RPG_H * 0.37,
    rpgSpeed: 135,
    torchX: RPG_W * 0.62,
    torchY: RPG_H * 0.34,
    faceFlip: false,
    moving: false,
    keys: {} as Record<string, boolean>,
    touchTarget: null as { x: number; y: number } | null,
    pointerDownOnRpg: false,
  });

  // Sync React state into mutable simRef for 60fps loop
  useEffect(() => {
    const s = simRef.current;
    s.view = view;
    s.rpgMap = rpgMap;
    s.torchMode = torchMode;
    s.playing = playing;
    s.fps = fps;
    s.zoom = zoom;
    s.channel = channel;
    s.useLight = useLight;
    s.rolloff = rolloff;
    s.showGrid = showGrid;
    s.ambient = ambient;
    s.intensity = intensity;
    s.lightZ = lightZ;
    s.lightColor = hexToRgb01(lightHex);
  }, [view, rpgMap, torchMode, playing, fps, zoom, channel, useLight, rolloff, showGrid, ambient, intensity, lightZ, lightHex]);

  // Initialize WebGL Engine once
  useEffect(() => {
    try {
      engineRef.current = new Mesh2SpriteGlEngine();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'WebGL initialization failed.');
    }
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Preload all 4 style _meta.json files for the active character so every tile displays live cell_size
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      STYLES.map(async (st) => {
        const res = await fetch(getDemoAssetPaths(character, st.id).metaUrl);
        if (!res.ok) return [st.id, undefined] as const;
        const m = (await res.json()) as SpriteMeta;
        return [st.id, m] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const next: Partial<Record<StyleId, SpriteMeta>> = {};
        for (const [id, m] of entries) {
          if (m) next[id] = m;
        }
        setStyleMetas(next);
      })
      .catch(() => {
        // Fallback handled when active style loads
      });
    return () => {
      cancelled = true;
    };
  }, [character]);

  // Load selected character + style
  useEffect(() => {
    let cancelled = false;
    const key = `${character}:${styleId}`;

    async function load() {
      setError(null);
      const cached = clipCacheRef.current.get(key);
      if (cached) {
        activeClipRef.current = cached;
        setMeta(cached.meta);
        engineRef.current?.uploadImages(cached.albedoImg, cached.normalImg);
        simRef.current.dir = Math.min(simRef.current.dir, cached.meta.directions - 1);
        simRef.current.frame = 0;
        setDir(simRef.current.dir);
        setFrame(0);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const paths = getDemoAssetPaths(character, styleId);
        const res = await fetch(paths.metaUrl);
        if (!res.ok) throw new Error(`Failed to load metadata (${res.status})`);
        const loadedMeta = (await res.json()) as SpriteMeta;
        const [albedoImg, normalImg] = await Promise.all([
          loadImage(paths.albedoUrl),
          loadImage(paths.normalUrl),
        ]);
        if (cancelled) return;

        const clip: LoadedClip = {
          meta: loadedMeta,
          albedoUrl: paths.albedoUrl,
          normalUrl: paths.normalUrl,
          albedoImg,
          normalImg,
        };
        clipCacheRef.current.set(key, clip);
        activeClipRef.current = clip;
        setMeta(loadedMeta);
        engineRef.current?.uploadImages(albedoImg, normalImg);
        simRef.current.dir = Math.min(simRef.current.dir, loadedMeta.directions - 1);
        simRef.current.frame = 0;
        setDir(simRef.current.dir);
        setFrame(0);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load sprite assets.');
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [character, styleId]);

  // Keyboard controls for RPG Walk + 4-Up shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      simRef.current.keys[e.code] = true;
      if (simRef.current.view === 'rpg') {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
          simRef.current.touchTarget = null;
        }
      } else if (simRef.current.view === 'grid4') {
        if (e.code === 'Space') {
          e.preventDefault();
          setPlaying((p) => !p);
        } else if (e.code === 'ArrowRight') {
          const dirs = activeClipRef.current?.meta.directions ?? 8;
          const next = (simRef.current.dir + 1) % dirs;
          simRef.current.dir = next;
          setDir(next);
        } else if (e.code === 'ArrowLeft') {
          const dirs = activeClipRef.current?.meta.directions ?? 8;
          const next = (simRef.current.dir - 1 + dirs) % dirs;
          simRef.current.dir = next;
          setDir(next);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keys[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Main requestAnimationFrame loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    let lastFrameTs = 0;

    const tick = (ts: number) => {
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;

      const engine = engineRef.current;
      const clip = activeClipRef.current;
      const s = simRef.current;

      if (engine && clip) {
        const { cell_size: cell, directions: dirs, frames_per_direction: frames, spin_dir: spinDir } = clip.meta;

        if (s.view === 'rpg') {
          let vx = 0;
          let vy = 0;
          if (s.keys['KeyW'] || s.keys['ArrowUp']) vy -= 1;
          if (s.keys['KeyS'] || s.keys['ArrowDown']) vy += 1;
          if (s.keys['KeyA'] || s.keys['ArrowLeft']) vx -= 1;
          if (s.keys['KeyD'] || s.keys['ArrowRight']) vx += 1;

          if (vx === 0 && vy === 0 && s.touchTarget) {
            const dx = s.touchTarget.x - s.rpgX;
            const dy = s.touchTarget.y - s.rpgY;
            const dist = Math.hypot(dx, dy);
            if (dist > 6) {
              vx = dx / dist;
              vy = dy / dist;
            } else {
              s.touchTarget = null;
            }
          }

          s.moving = vx !== 0 || vy !== 0;
          if (s.moving) {
            const len = Math.hypot(vx, vy);
            vx /= len;
            vy /= len;
            s.rpgX = Math.max(52, Math.min(RPG_W - 52, s.rpgX + vx * s.rpgSpeed * dt));
            s.rpgY = Math.max(72, Math.min(RPG_H - 38, s.rpgY + vy * s.rpgSpeed * dt));

            if (dirs === 1) {
              if (vx < -0.1) s.faceFlip = true;
              else if (vx > 0.1) s.faceFlip = false;
            } else {
              s.faceFlip = false;
              const cwSign = spinDir === 'CCW' ? -1 : 1;
              let ang = Math.atan2(-vx * cwSign, vy);
              if (ang < 0) ang += Math.PI * 2;
              const nextDir = Math.round((ang / (Math.PI * 2)) * dirs) % dirs;
              if (nextDir !== s.dir) {
                s.dir = nextDir;
                setDir(nextDir);
              }
            }

            if (frames > 1 && ts - lastFrameTs >= 1000 / s.fps) {
              s.frame = (s.frame + 1) % frames;
              lastFrameTs = ts;
            }
          } else {
            s.frame = 0;
          }

          // Compute RPG lighting (directly synced with Ambient & Intensity sliders)
          const drawSize = getRpgDrawSize(cell, s.zoom);
          const spriteCenterY = s.rpgY - drawSize * 0.42;
          const toSpriteUv = (lx: number, ly: number): [number, number] => [
            0.5 + (lx - s.rpgX) / drawSize,
            0.5 - (ly - spriteCenterY) / drawSize,
          ];
          const amb = s.ambient;
          const inten = s.intensity;

          let light: LightParams;
          const room = getRpgRoomLights(ts, RPG_W, RPG_H);
          if (s.torchMode === 'fixed') {
            const uv0 = toSpriteUv(room.l0.x, room.l0.y);
            const uv1 = toSpriteUv(room.l1.x, room.l1.y);
            light = {
              l0Pos: [uv0[0], uv0[1], s.lightZ],
              l0Col: [room.l0.rgb[0] * room.l0.mod, room.l0.rgb[1] * room.l0.mod, room.l0.rgb[2] * room.l0.mod],
              l0Rad: room.l0.radius / drawSize,
              l1Pos: [uv1[0], uv1[1], s.lightZ],
              l1Col: [room.l1.rgb[0] * room.l1.mod, room.l1.rgb[1] * room.l1.mod, room.l1.rgb[2] * room.l1.mod],
              l1Rad: room.l1.radius / drawSize,
              ambient: amb,
              intensity: inten,
            };
          } else {
            const uvT = toSpriteUv(s.torchX, s.torchY);
            const torchCol = s.rpgMap === 'dungeon' ? hexToRgb01('#ffba70') : s.lightColor;
            light = {
              l0Pos: [uvT[0], uvT[1], s.lightZ],
              l0Col: torchCol,
              l0Rad: 225 / drawSize,
              l1Pos: [0.5, 0.5, s.lightZ],
              l1Col: [0, 0, 0],
              l1Rad: 0,
              ambient: amb,
              intensity: inten,
            };
          }

          engine.renderFrame({
            cellSize: cell,
            frame: s.frame,
            frames,
            dir: s.dir,
            dirs,
            channel: s.channel,
            useLight: s.useLight,
            flipH: s.faceFlip,
            rolloff: s.rolloff,
            light,
          });

          const rpgCanvas = rpgCanvasRef.current;
          const ctx = rpgCanvas?.getContext('2d');
          if (rpgCanvas && ctx) {
            ctx.clearRect(0, 0, RPG_W, RPG_H);
            ctx.imageSmoothingEnabled = false;
            if (!mapCacheRef.current[s.rpgMap]) {
              mapCacheRef.current[s.rpgMap] = buildRpgMapCanvas(s.rpgMap, RPG_W, RPG_H);
            }
            const mapOff = mapCacheRef.current[s.rpgMap];
            if (mapOff) ctx.drawImage(mapOff, 0, 0);

            if (s.rpgMap === 'dungeon') {
              ctx.fillStyle = 'rgba(6,8,14,0.52)';
              ctx.fillRect(0, 0, RPG_W, RPG_H);
            }

            if (s.torchMode === 'fixed') {
              drawRpgFloorGlow(ctx, RPG_W, RPG_H, room.l0.x, room.l0.y, room.l0.radius, room.l0.rgb, room.l0.mod);
              drawRpgFloorGlow(ctx, RPG_W, RPG_H, room.l1.x, room.l1.y, room.l1.radius, room.l1.rgb, room.l1.mod);
              drawRpgProp(ctx, room.l0.x, room.l0.y, 'brazier', room.l0.mod);
              drawRpgProp(ctx, room.l1.x, room.l1.y, 'crystal', room.l1.mod);
            } else {
              const torchCol = s.rpgMap === 'dungeon' ? hexToRgb01('#ffba70') : s.lightColor;
              drawRpgFloorGlow(ctx, RPG_W, RPG_H, s.torchX, s.torchY, s.rpgMap === 'dungeon' ? 210 : 165, torchCol, 1.0);
            }

            // Touch/click walk target indicator
            if (s.touchTarget) {
              ctx.save();
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.ellipse(s.touchTarget.x, s.touchTarget.y, 12, 6, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            // Character ground shadow
            ctx.save();
            ctx.fillStyle = 'rgba(0,0,0,0.38)';
            ctx.beginPath();
            ctx.ellipse(s.rpgX, s.rpgY - 4, drawSize * 0.24, drawSize * 0.08, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Blit WebGL sprite
            ctx.imageSmoothingEnabled = cell > drawSize;
            ctx.drawImage(
              engine.canvas,
              Math.round(s.rpgX - drawSize / 2),
              Math.round(s.rpgY - drawSize + 6),
              drawSize,
              drawSize
            );

            if (s.torchMode === 'mouse') {
              const torchCol = s.rpgMap === 'dungeon' ? hexToRgb01('#ffba70') : s.lightColor;
              const r = Math.round(torchCol[0] * 255);
              const g = Math.round(torchCol[1] * 255);
              const b = Math.round(torchCol[2] * 255);
              ctx.save();
              ctx.fillStyle = `rgb(${r},${g},${b})`;
              ctx.beginPath();
              ctx.arc(s.torchX, s.torchY, 5, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = 'rgba(255,255,255,0.65)';
              ctx.lineWidth = 1.5;
              ctx.stroke();
              ctx.restore();
            }
          }
        } else if (s.view === 'grid4') {
          if (s.playing && frames > 1 && ts - lastFrameTs >= 1000 / s.fps) {
            s.frame = (s.frame + 1) % frames;
            lastFrameTs = ts;
          }

          engine.renderFrame({
            cellSize: cell,
            frame: s.frame,
            frames,
            dir: s.dir,
            dirs,
            channel: s.channel,
            useLight: s.useLight,
            flipH: false,
            rolloff: s.rolloff,
            light: {
              l0Pos: [s.lightXY[0], s.lightXY[1], s.lightZ],
              l0Col: s.lightColor,
              l0Rad: 0,
              l1Pos: [0.5, 0.5, s.lightZ],
              l1Col: [0, 0, 0],
              l1Rad: 0,
              ambient: s.ambient,
              intensity: s.intensity,
            },
          });

          const maxZ = cell >= 256 ? 1 : cell >= 128 ? 2 : cell <= 64 ? 4 : 3;
          const multiZ = Math.min(s.zoom, maxZ);
          const targetSize = cell * multiZ;

          multiCanvasRefs.current.forEach((canvas, idx) => {
            if (!canvas) return;
            if (canvas.width !== targetSize || canvas.height !== targetSize) {
              canvas.width = targetSize;
              canvas.height = targetSize;
            }
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.clearRect(0, 0, targetSize, targetSize);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(engine.canvas, 0, 0, targetSize, targetSize);

            if (s.showGrid) {
              const step = targetSize / cell;
              if (step >= 3) {
                ctx.strokeStyle =
                  FOUR_UP_CARDS[idx].lightBg
                    ? 'rgba(0,0,0,0.06)'
                    : 'rgba(255,255,255,0.05)';
                ctx.lineWidth = 0.75;
                ctx.beginPath();
                for (let x = step; x < targetSize; x += step) {
                  ctx.moveTo(x, 0);
                  ctx.lineTo(x, targetSize);
                }
                for (let y = step; y < targetSize; y += step) {
                  ctx.moveTo(0, y);
                  ctx.lineTo(targetSize, y);
                }
                ctx.stroke();
              }
            }

            if (s.channel === 0 && s.useLight) {
              ctx.save();
              ctx.strokeStyle = FOUR_UP_CARDS[idx].lightBg
                ? 'rgba(71,114,179,0.55)'
                : 'rgba(232,125,13,0.65)';
              ctx.lineWidth = 1.25;
              ctx.beginPath();
              ctx.arc(
                s.lightXY[0] * targetSize,
                (1 - s.lightXY[1]) * targetSize,
                4.5,
                0,
                Math.PI * 2
              );
              ctx.stroke();
              ctx.restore();
            }
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // RPG pointer handlers (Tap-or-Hold-to-Walk + Mouse Torch)
  const toRpgCoords = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * RPG_W,
      y: ((e.clientY - rect.top) / rect.height) * RPG_H,
    };
  }, []);

  const handleRpgPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const pt = toRpgCoords(e);
      simRef.current.pointerDownOnRpg = true;
      simRef.current.touchTarget = pt;
      if (simRef.current.torchMode === 'mouse') {
        simRef.current.torchX = pt.x;
        simRef.current.torchY = pt.y;
      }
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    },
    [toRpgCoords]
  );

  const handleRpgPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const pt = toRpgCoords(e);
      if (simRef.current.torchMode === 'mouse') {
        simRef.current.torchX = pt.x;
        simRef.current.torchY = pt.y;
      }
      if (simRef.current.pointerDownOnRpg) {
        simRef.current.touchTarget = pt;
      }
    },
    [toRpgCoords]
  );

  const handleRpgPointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    simRef.current.pointerDownOnRpg = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  // 4-Up drag-to-spin & light aim
  const drag4Ref = useRef({ active: false, startX: 0, startDir: 0 });

  const handle4UpPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    drag4Ref.current = {
      active: true,
      startX: e.clientX,
      startDir: simRef.current.dir,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  const handle4UpPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const dirs = activeClipRef.current?.meta.directions ?? 8;
    if (drag4Ref.current.active) {
      if (dirs > 1) {
        const stepPx = Math.max(18, Math.round(240 / dirs));
        const delta = Math.trunc((e.clientX - drag4Ref.current.startX) / stepPx);
        const nextDir = ((drag4Ref.current.startDir + delta) % dirs + dirs) % dirs;
        simRef.current.dir = nextDir;
        setDir(nextDir);
      }
      return;
    }
    const canvas = e.currentTarget.querySelector('canvas');
    const rect = (canvas ?? e.currentTarget).getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      simRef.current.lightXY = [
        Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height)),
      ];
    }
  }, []);

  const handle4UpPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    drag4Ref.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  const activePaths = getDemoAssetPaths(character, styleId);
  const dirsCount = meta?.directions ?? 8;
  const framesCount = meta?.frames_per_direction ?? 8;

  const renderCharacterToggle = (compact = false) => (
    <div className="flex items-center gap-1.5" role="group" aria-label="Character">
      {CHARACTERS.map((c) => {
        const active = character === c.id;
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setCharacter(c.id);
              trackEvent('mesh2sprite_demo_char', { character: c.id });
            }}
            className={`${
              compact ? 'px-3 py-1.5 text-xs' : 'flex-1 px-3 py-2 text-sm'
            } font-medium rounded-[3px] border transition-colors cursor-pointer whitespace-nowrap ${
              active
                ? 'bg-[#141414] text-white border-[#141414]'
                : 'bg-white text-[#1C1917] border-[#DED9CE] hover:border-[#141414]'
            }`}
          >
            {c.label}
          </button>
        );
      })}
    </div>
  );

  const getStyleSublabel = (st: (typeof STYLES)[number]) => {
    const m = styleMetas[st.id] ?? (st.id === styleId ? meta : undefined);
    const px = m ? `${m.cell_size}px` : st.id === 'ultra-hd' ? '256px' : st.id === 'sweetie-16' ? '48px' : '64px';
    if (st.id === 'pocket-green') return `${px} · 4c`;
    if (st.id === 'sweetie-16') return `${px} · 16c`;
    return px;
  };

  const renderStylePills = (scrollable = false) => (
    <div
      className={
        scrollable
          ? 'flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar'
          : 'grid grid-cols-2 gap-1.5'
      }
      role="group"
      aria-label="Baking Style"
    >
      {STYLES.map((st) => {
        const active = styleId === st.id;
        const sublabel = getStyleSublabel(st);
        return (
          <button
            key={st.id}
            type="button"
            onClick={() => {
              setStyleId(st.id);
              trackEvent('mesh2sprite_demo_style', { style: st.id });
            }}
            className={`${
              scrollable
                ? 'px-3 py-1.5 shrink-0 flex flex-col items-start justify-center text-left'
                : 'flex flex-col items-start justify-center px-3 py-2 text-left'
            } rounded-[3px] border transition-colors cursor-pointer ${
              active
                ? 'bg-[#141414] text-white border-[#141414]'
                : 'bg-white text-[#1C1917] border-[#DED9CE] hover:border-[#A8A29E]'
            }`}
          >
            <span className="whitespace-nowrap font-medium text-xs leading-tight">
              {st.label}
            </span>
            <span className="text-[11px] opacity-70 font-mono whitespace-nowrap leading-tight mt-0.5">
              {sublabel}
            </span>
          </button>
        );
      })}
    </div>
  );

  const renderTuningControls = () => (
    <div className="space-y-4">
      {/* Channel */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#57534E]">
            Channel
          </span>
          <span className="font-mono text-[11px] text-[#78716C]">
            {channel === 0 ? 'Lit' : channel === 1 ? 'Raw Albedo' : 'Normal Map'}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {([
            { id: 0, label: 'Lit' },
            { id: 1, label: 'Raw' },
            { id: 2, label: 'Normal' },
          ] as const).map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => setChannel(ch.id)}
              className={`py-1.5 text-xs font-medium rounded-[3px] border transition-colors cursor-pointer ${
                channel === ch.id
                  ? 'bg-[#141414] text-white border-[#141414]'
                  : 'bg-white text-[#1C1917] border-[#DED9CE] hover:border-[#A8A29E]'
              }`}
            >
              {ch.label}
            </button>
          ))}
        </div>
      </div>

      {/* FPS & Zoom */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="m2s-fps" className="font-mono text-[11px] text-[#57534E]">
              FPS
            </label>
            <span className="font-mono text-[11px] text-[#1C1917]">{fps}</span>
          </div>
          <input
            id="m2s-fps"
            type="range"
            min={2}
            max={20}
            value={fps}
            onChange={(e) => setFps(Number(e.target.value))}
            className="studio-slider"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="font-mono text-[11px] text-[#57534E]">Zoom</span>
            <span className="font-mono text-[11px] text-[#1C1917]">{zoom}x</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoom(z)}
                className={`py-1 text-[11px] font-mono rounded-[2px] border cursor-pointer ${
                  zoom === z
                    ? 'bg-[#141414] text-white border-[#141414]'
                    : 'bg-white text-[#57534E] border-[#DED9CE]'
                }`}
              >
                {z}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Direction & Play */}
      {view === 'grid4' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-[#57534E]">
              Direction ({dirsCount}-way)
            </span>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className={`px-2.5 py-1 text-xs font-mono rounded-[3px] border cursor-pointer ${
                playing
                  ? 'bg-[#141414] text-white border-[#141414]'
                  : 'bg-white text-[#1C1917] border-[#DED9CE]'
              }`}
            >
              {playing ? 'Pause' : 'Play'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: dirsCount }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  simRef.current.dir = i;
                  setDir(i);
                }}
                className={`px-2 py-1 text-[11px] font-mono rounded-[2px] border cursor-pointer ${
                  dir === i
                    ? 'bg-[#141414] text-white border-[#141414]'
                    : 'bg-white text-[#57534E] border-[#DED9CE]'
                }`}
              >
                D{i}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Light Controls */}
      <div className={channel !== 0 ? 'opacity-50' : ''}>
        <div className="flex items-center justify-between mb-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#57534E]">
            2D Normal Lighting
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (channel !== 0) setChannel(0);
                setUseLight((u) => !u);
              }}
              className={`px-2 py-0.5 text-[11px] font-mono rounded-[2px] border cursor-pointer ${
                useLight
                  ? 'bg-[#141414] text-white border-[#141414]'
                  : 'bg-white text-[#57534E] border-[#DED9CE]'
              }`}
            >
              {useLight ? 'Light ON' : 'Light OFF'}
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              className={`px-2 py-0.5 text-[11px] font-mono rounded-[2px] border cursor-pointer ${
                showGrid
                  ? 'bg-[#141414] text-white border-[#141414]'
                  : 'bg-white text-[#57534E] border-[#DED9CE]'
              }`}
            >
              Grid
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <div>
            <div className="flex justify-between font-mono text-[11px] text-[#57534E] mb-0.5">
              <span>Ambient</span>
              <span>{ambient.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.01}
              value={ambient}
              onChange={(e) => {
                if (channel !== 0) setChannel(0);
                setAmbient(Number(e.target.value));
              }}
              className="studio-slider"
            />
          </div>
          <div>
            <div className="flex justify-between font-mono text-[11px] text-[#57534E] mb-0.5">
              <span>Intensity</span>
              <span>{intensity.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={2.4}
              step={0.05}
              value={intensity}
              onChange={(e) => {
                if (channel !== 0) setChannel(0);
                setIntensity(Number(e.target.value));
              }}
              className="studio-slider"
            />
          </div>
          <div>
            <div className="flex justify-between font-mono text-[11px] text-[#57534E] mb-0.5">
              <span>Light Height (Z)</span>
              <span>{lightZ.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.15}
              max={1.2}
              step={0.02}
              value={lightZ}
              onChange={(e) => {
                if (channel !== 0) setChannel(0);
                setLightZ(Number(e.target.value));
              }}
              className="studio-slider"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {view === 'rpg' && torchMode === 'fixed' ? (
              <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#ffaa55] inline-block" />
                  Warm
                </span>
                <span className="text-neutral-400">·</span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#55c8ff] inline-block" />
                  Cool
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                {LIGHT_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    title={sw.label}
                    onClick={() => {
                      if (channel !== 0) setChannel(0);
                      setLightHex(sw.hex);
                    }}
                    style={{ backgroundColor: sw.hex }}
                    className={`w-5 h-5 rounded-full border cursor-pointer ${
                      lightHex.toLowerCase() === sw.hex
                        ? 'border-[#141414] ring-2 ring-[#141414]'
                        : 'border-[#A8A29E]'
                    }`}
                  />
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setRolloff((r) => !r)}
              className={`px-2 py-0.5 text-[11px] font-mono rounded-[2px] border cursor-pointer ${
                rolloff
                  ? 'bg-[#141414] text-white border-[#141414]'
                  : 'bg-white text-[#57534E] border-[#DED9CE]'
              }`}
            >
              Roll-off {rolloff ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const syncLightingPreset = useCallback(
    (nextView: ViewMode, nextMap: RpgMapKind, nextTorch: RpgTorchMode) => {
      if (nextView === 'rpg' && nextMap === 'dungeon') {
        setAmbient(0.24);
        setIntensity(nextTorch === 'fixed' ? 1.75 : 1.45);
      } else {
        setAmbient(0.54);
        setIntensity(0.95);
      }
    },
    []
  );

  const renderStage = () => (
    <div className="relative bg-[#13151c] border border-[#DED9CE] rounded-[4px] overflow-hidden min-[901px]:flex-1 flex flex-col">
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#13151c]/75">
          <span className="font-mono text-xs text-[#E7E5E4]">
            Loading {character} ({styleId})...
          </span>
        </div>
      )}
      {error && (
        <div className="p-6 text-center text-sm text-red-400 font-mono">
          {error}
        </div>
      )}

      {/* VIEW 1: RPG Walk Test */}
      {view === 'rpg' && (
        <div className="flex flex-col flex-1">
          {/* RPG Sub-bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#1a1d26] border-b border-white/10 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextMap: RpgMapKind = rpgMap === 'dungeon' ? 'grass' : 'dungeon';
                  setRpgMap(nextMap);
                  syncLightingPreset('rpg', nextMap, torchMode);
                }}
                className="px-2.5 py-1 rounded-[3px] bg-white/10 hover:bg-white/15 text-[#F5F5F4] font-mono text-[11px] border border-white/15 cursor-pointer"
              >
                Map: {rpgMap === 'dungeon' ? 'Dungeon' : 'Grass'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextTorch: RpgTorchMode = torchMode === 'fixed' ? 'mouse' : 'fixed';
                  setTorchMode(nextTorch);
                  syncLightingPreset('rpg', rpgMap, nextTorch);
                }}
                className="px-2.5 py-1 rounded-[3px] bg-white/10 hover:bg-white/15 text-[#F5F5F4] font-mono text-[11px] border border-white/15 cursor-pointer"
              >
                Lights: {torchMode === 'fixed' ? '2 Fixed' : 'Mouse Torch'}
              </button>
            </div>
            <div className="font-mono text-[11px] text-[#A8A29E] hidden sm:block">
              {torchMode === 'fixed'
                ? 'WASD / Arrows or Tap-to-Walk · Dual Dungeon Lights'
                : 'WASD / Arrows or Tap-to-Walk · Move pointer to aim 2D Torch'}
            </div>
          </div>

          <div className="relative flex-1 flex items-center justify-center bg-[#0d0f14] max-[900px]:aspect-[768/608] max-[900px]:max-h-[50vh] min-[901px]:min-h-[520px]">
            <canvas
              ref={rpgCanvasRef}
              width={RPG_W}
              height={RPG_H}
              onPointerDown={handleRpgPointerDown}
              onPointerMove={handleRpgPointerMove}
              onPointerUp={handleRpgPointerUp}
              onPointerCancel={handleRpgPointerUp}
              style={{ imageRendering: 'pixelated', touchAction: 'none' }}
              className="w-full h-full object-contain cursor-crosshair select-none"
            />
          </div>

          <div className="px-3 py-1.5 bg-[#1a1d26] border-t border-white/10 flex items-center justify-between font-mono text-[11px] text-[#A8A29E]">
            <span>
              {meta
                ? `${meta.cell_size}px · ${meta.directions} dirs × ${meta.frames_per_direction} frames · ${meta.spin_dir}`
                : 'Loading metadata...'}
            </span>
            <span className="max-[900px]:inline hidden text-[#86EFAC]">
              Tap or hold canvas to walk
            </span>
            <span className="min-[901px]:inline hidden">
              Dir {dir} · Frame {frame + 1}/{framesCount}
            </span>
          </div>
        </div>
      )}

      {/* VIEW 2: 4-Up Multi-BG */}
      {view === 'grid4' && (
        <div className="p-3 bg-[#181a22] flex-1 flex flex-col">
          <div className="grid grid-cols-2 gap-3 flex-1 max-[900px]:min-h-[46vh]">
            {FOUR_UP_CARDS.map((card, idx) => (
              <div
                key={card.id}
                onPointerDown={handle4UpPointerDown}
                onPointerMove={handle4UpPointerMove}
                onPointerUp={handle4UpPointerUp}
                onPointerCancel={handle4UpPointerUp}
                style={{
                  touchAction: 'none',
                  ...('bgStyle' in card ? card.bgStyle : {}),
                }}
                className={`relative rounded-[3px] border border-white/10 flex items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing select-none min-h-[180px] ${
                  'bgClass' in card ? card.bgClass : ''
                }`}
              >
                <span
                  className={`absolute top-2 left-2 font-mono text-[10px] px-1.5 py-0.5 rounded-[2px] ${
                    card.lightBg
                      ? 'bg-black/10 text-[#1C1917]'
                      : 'bg-black/45 text-[#E7E5E4]'
                  }`}
                >
                  {card.label}
                </span>
                <canvas
                  ref={(el) => {
                    multiCanvasRefs.current[idx] = el;
                  }}
                  style={{ imageRendering: 'pixelated' }}
                  className="max-w-[85%] max-h-[85%] object-contain pointer-events-none"
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-[#A8A29E]">
            <span>Drag horizontally to spin · Hover to aim 2D light</span>
            <span>
              Dir {dir}/{dirsCount}
            </span>
          </div>
        </div>
      )}

      {/* VIEW 3: Sheet & Normal */}
      {view === 'sheet' && (
        <div className="p-3 bg-[#181a22] flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-[#111319] border border-white/10 rounded-[3px] p-3">
              <div className="font-mono text-[11px] text-[#E7E5E4] mb-2">
                Albedo Sheet {meta ? `(${meta.sheet_width}×${meta.sheet_height})` : ''}
              </div>
              <div className="bg-[#1a1c24] rounded-[2px] p-2 flex items-center justify-center overflow-auto max-h-[420px]">
                <img
                  src={activePaths.albedoUrl}
                  alt={`${character} ${styleId} albedo sprite sheet`}
                  style={{ imageRendering: 'pixelated' }}
                  className="max-w-full h-auto"
                />
              </div>
            </div>
            <div className="bg-[#111319] border border-white/10 rounded-[3px] p-3">
              <div className="font-mono text-[11px] text-[#E7E5E4] mb-2">
                2D Normal Map {meta ? `(${meta.sheet_width}×${meta.sheet_height})` : ''}
              </div>
              <div className="bg-[#1a1c24] rounded-[2px] p-2 flex items-center justify-center overflow-auto max-h-[420px]">
                <img
                  src={activePaths.normalUrl}
                  alt={`${character} ${styleId} 2D normal map sheet`}
                  style={{ imageRendering: 'pixelated' }}
                  className="max-w-full h-auto"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1C1917] flex flex-col">
      {/* Compact Mobile Top Bar (<= 900px) */}
      <header className="min-[901px]:hidden sticky top-0 z-30 bg-[#F7F5F0]/95 backdrop-blur border-b border-[#DED9CE] px-3 h-12 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link to="/" className="font-serif text-xl text-[#1C1917] tracking-tight">
            Mesh2Sprite
          </Link>
          <span className="font-mono text-[10px] font-medium bg-[#E6F4EE] text-[#15803D] border border-[#15803D]/30 px-1.5 py-0.5 rounded-[3px] whitespace-nowrap">
            Blender 4.2–5.x
          </span>
        </div>
        <a
          href={STATUS.buyLinks.mesh2spriteItch}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackEvent('click_mesh2sprite', { platform: 'itch', location: 'mobile_topbar' })
          }
          className="font-mono text-xs font-medium text-[#15803D] hover:text-[#166534] whitespace-nowrap"
        >
          Get Add-on ↗
        </a>
      </header>

      {/* Desktop Top Header (> 900px) */}
      <header className="max-[900px]:hidden bg-[#F7F5F0] border-b border-[#DED9CE]">
        <div className="max-w-[1320px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="font-mono text-xs text-[#57534E] hover:text-[#15803D] transition-colors"
            >
              ← Lab Hub
            </Link>
            <span className="text-[#DED9CE]">/</span>
            <h1 className="font-serif text-2xl text-[#1C1917] tracking-tight">
              Mesh2Sprite
            </h1>
            <span className="font-mono text-[11px] font-medium bg-[#E6F4EE] text-[#15803D] border border-[#15803D]/30 px-2 py-0.5 rounded-[3px]">
              Blender 4.2–5.x
            </span>
          </div>

          <nav className="flex items-center gap-1.5" aria-label="Demo Views">
            {([
              { id: 'rpg', label: 'RPG Walk Test' },
              { id: 'grid4', label: '4-Up Multi-BG' },
              { id: 'sheet', label: 'Sheet & Normal' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setView(tab.id);
                  syncLightingPreset(tab.id, rpgMap, torchMode);
                }}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-[3px] border transition-colors cursor-pointer ${
                  view === tab.id
                    ? 'bg-[#15803D] text-white border-[#15803D]'
                    : 'bg-white text-[#1C1917] border-[#DED9CE] hover:border-[#15803D]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Mobile Full-Width 3-Tab Switcher (<= 900px) */}
      <div className="min-[901px]:hidden bg-white border-b border-[#DED9CE] px-3 py-2">
        <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Demo Views">
          {([
            { id: 'rpg', label: 'RPG Walk' },
            { id: 'grid4', label: '4-Up' },
            { id: 'sheet', label: 'Sheet' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={view === tab.id}
              onClick={() => {
                setView(tab.id);
                syncLightingPreset(tab.id, rpgMap, torchMode);
              }}
              className={`py-1.5 text-xs font-medium rounded-[3px] border transition-colors cursor-pointer ${
                view === tab.id
                  ? 'bg-[#15803D] text-white border-[#15803D]'
                  : 'bg-[#F7F5F0] text-[#1C1917] border-[#DED9CE]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-3 min-[901px]:px-6 py-3 min-[901px]:py-6 max-[900px]:pb-24">
        <div className="flex flex-col min-[901px]:flex-row gap-5 items-start min-[901px]:items-stretch">
          {/* Left: Interactive Stage */}
          <div className="w-full min-[901px]:flex-1 min-w-0 flex flex-col">
            {renderStage()}

            {/* Mobile Controls directly below stage (<= 900px) */}
            <div className="min-[901px]:hidden mt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                {renderCharacterToggle(true)}
                {meta && (
                  <span className="font-mono text-[11px] text-[#57534E] shrink-0">
                    {meta.cell_size}px · {meta.directions}d×{meta.frames_per_direction}f
                  </span>
                )}
              </div>

              {renderStylePills(true)}

              {/* Collapsed-by-default Tuning & Light Drawer */}
              <div className="bg-white border border-[#DED9CE] rounded-[4px]">
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen((o) => !o)}
                  aria-expanded={mobileDrawerOpen}
                  className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-medium text-[#1C1917] cursor-pointer"
                >
                  <span>Tuning &amp; Light ⚙</span>
                  <span className="font-mono text-[#57534E]">
                    {mobileDrawerOpen ? 'Hide ▲' : 'Show ▼'}
                  </span>
                </button>
                {mobileDrawerOpen && (
                  <div className="px-3 pb-3 pt-1 border-t border-[#DED9CE]">
                    {renderTuningControls()}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: 300px Desktop Sidebar (> 900px) */}
          <aside className="max-[900px]:hidden w-[300px] shrink-0 space-y-4">
            <div className="bg-white border border-[#DED9CE] rounded-[4px] p-4 space-y-4">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#57534E] mb-1.5">
                  Character
                </div>
                {renderCharacterToggle(false)}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#57534E]">
                    Baking Style
                  </span>
                  {meta && (
                    <span className="font-mono text-[11px] text-[#78716C]">
                      {meta.cell_size}px · {meta.spin_dir}
                    </span>
                  )}
                </div>
                {renderStylePills(false)}
              </div>

              <div className="border-t border-[#DED9CE] pt-3">
                {renderTuningControls()}
              </div>
            </div>

            {/* Desktop Bottom CTA Card (NO prices) */}
            <div className="bg-white border-2 border-[#15803D] rounded-[4px] p-4 space-y-3">
              <div>
                <div className="font-serif text-lg text-[#1C1917] leading-snug">
                  Bake your own 3D models in Blender
                </div>
                <p className="text-xs text-[#57534E] mt-1 text-pretty">
                  Export pixel-art sprite sheets, 2D normal maps, and Godot 4{' '}
                  <code className="font-mono text-[#1C1917]">.tres</code> in one click.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <a
                  href={STATUS.buyLinks.mesh2spriteItch}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent('click_mesh2sprite', { platform: 'itch', location: 'demo_sidebar' })
                  }
                  className="w-full inline-flex items-center justify-center bg-[#15803D] hover:bg-[#166534] text-white px-3 py-2 rounded-[3px] text-sm font-medium transition-colors"
                >
                  Get on itch.io
                </a>
                <a
                  href={STATUS.buyLinks.mesh2spriteGumroad}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent('click_mesh2sprite', { platform: 'gumroad', location: 'demo_sidebar' })
                  }
                  className="w-full inline-flex items-center justify-center bg-white border border-[#DED9CE] hover:border-[#15803D] hover:text-[#15803D] text-[#1C1917] px-3 py-2 rounded-[3px] text-sm font-medium transition-colors"
                >
                  Get on Gumroad
                </a>
              </div>
            </div>
          </aside>
        </div>

        {/* Discreet Footer Credit */}
        <footer className="mt-6 pt-4 border-t border-[#DED9CE] text-center min-[901px]:text-left">
          <p className="font-mono text-[11px] text-[#6b7280]">
            Demo 3D model:{' '}
            <a
              href="https://sketchfab.com/3d-models/goose-low-poly-3318893e41fc4d2f9f497776da95c13a"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-neutral-400 underline-offset-2 hover:text-neutral-900"
            >
              Goose Low Poly
            </a>{' '}
            by Atlas (@Atlasmodels) on Sketchfab (
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-neutral-400 underline-offset-2 hover:text-neutral-900"
            >
              CC BY 4.0
            </a>
            ).
          </p>
        </footer>
      </main>

      {/* Mobile Sticky Slim Bottom CTA Bar (<= 900px, NO prices) */}
      <div className="min-[901px]:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-[#DED9CE] px-3 py-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#1C1917] leading-tight">
          Bake your own 3D models in Blender
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href={STATUS.buyLinks.mesh2spriteItch}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackEvent('click_mesh2sprite', { platform: 'itch', location: 'mobile_sticky_cta' })
            }
            className="bg-[#15803D] hover:bg-[#166534] text-white px-2.5 py-1.5 rounded-[3px] text-xs font-medium whitespace-nowrap"
          >
            Get on itch.io
          </a>
          <a
            href={STATUS.buyLinks.mesh2spriteGumroad}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackEvent('click_mesh2sprite', { platform: 'gumroad', location: 'mobile_sticky_cta' })
            }
            className="bg-white border border-[#DED9CE] text-[#1C1917] px-2.5 py-1.5 rounded-[3px] text-xs font-medium whitespace-nowrap"
          >
            Get on Gumroad
          </a>
        </div>
      </div>
    </div>
  );
}
