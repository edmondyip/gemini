export type ChannelMode = 0 | 1 | 2; // 0 = Lit, 1 = Raw Albedo, 2 = Normal
export type RpgMapKind = 'dungeon' | 'grass';
export type RpgTorchMode = 'fixed' | 'mouse';

export interface LightParams {
  l0Pos: [number, number, number];
  l0Col: [number, number, number];
  l0Rad: number;
  l1Pos: [number, number, number];
  l1Col: [number, number, number];
  l1Rad: number;
  ambient: number;
  intensity: number;
}

export interface RenderFrameParams {
  cellSize: number;
  frame: number;
  frames: number;
  dir: number;
  dirs: number;
  channel: ChannelMode;
  useLight: boolean;
  flipH: boolean;
  rolloff: boolean;
  light: LightParams;
}

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uAlbedo;
uniform sampler2D uNormal;
uniform vec4 uRect;
uniform int uChannel;
uniform int uUseLight;
uniform int uFlipH;
uniform int uRolloff;
uniform vec3 uLight0Pos;
uniform vec3 uLight0Color;
uniform float uLight0Radius;
uniform vec3 uLight1Pos;
uniform vec3 uLight1Color;
uniform float uLight1Radius;
uniform float uAmbient;
uniform float uIntensity;

vec3 evalPointLight(vec3 N, vec3 lPos, vec3 lCol, float lRad) {
  vec3 delta = lPos - vec3(vUv.x, 1.0 - vUv.y, 0.0);
  float dist = length(delta);
  vec3 L = normalize(delta);
  float atten = lRad > 0.0
    ? pow(clamp(1.0 - dist / lRad, 0.0, 1.0), 1.25)
    : (1.0 / (0.85 + 1.15 * dist * dist));
  float ndotl = max(dot(N, L), 0.0);
  float wrapDiff = mix(ndotl, ndotl * 0.5 + 0.5, 0.22);
  return lCol * (wrapDiff * atten);
}

void main() {
  vec2 localUv = vec2(uFlipH == 1 ? (1.0 - vUv.x) : vUv.x, vUv.y);
  vec2 uv = uRect.xy + localUv * uRect.zw;
  vec4 col = texture2D(uAlbedo, uv);
  if (col.a < 0.01) discard;
  if (uChannel == 2) {
    vec4 n = texture2D(uNormal, uv);
    gl_FragColor = vec4(n.rgb, col.a);
    return;
  }
  if (uChannel == 0 && uUseLight == 1) {
    vec4 nTex = texture2D(uNormal, uv);
    if (nTex.a > 0.1) {
      vec3 N = normalize(nTex.rgb * 2.0 - 1.0);
      if (uFlipH == 1) N.x = -N.x;
      vec3 accum = evalPointLight(N, uLight0Pos, uLight0Color, uLight0Radius);
      if (uLight1Radius > 0.0) {
        accum += evalPointLight(N, uLight1Pos, uLight1Color, uLight1Radius);
      }
      vec3 lit = col.rgb * (vec3(uAmbient) + accum * uIntensity);
      if (uRolloff == 1) {
        lit = lit / (1.0 + max(lit - 0.72, 0.0) * 0.85);
      }
      col.rgb = clamp(lit, 0.0, 1.0);
    }
  }
  gl_FragColor = col;
}
`;

export function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const v = parseInt(clean, 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

export class Mesh2SpriteGlEngine {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGLRenderingContext;
  private readonly prog: WebGLProgram;
  private readonly texAlbedo: WebGLTexture;
  private readonly texNormal: WebGLTexture;
  private readonly buf: WebGLBuffer;
  private readonly uRect: WebGLUniformLocation | null;
  private readonly uChannel: WebGLUniformLocation | null;
  private readonly uUseLight: WebGLUniformLocation | null;
  private readonly uFlipH: WebGLUniformLocation | null;
  private readonly uRolloff: WebGLUniformLocation | null;
  private readonly uLight0Pos: WebGLUniformLocation | null;
  private readonly uLight0Color: WebGLUniformLocation | null;
  private readonly uLight0Radius: WebGLUniformLocation | null;
  private readonly uLight1Pos: WebGLUniformLocation | null;
  private readonly uLight1Color: WebGLUniformLocation | null;
  private readonly uLight1Radius: WebGLUniformLocation | null;
  private readonly uAmbient: WebGLUniformLocation | null;
  private readonly uIntensity: WebGLUniformLocation | null;

  constructor() {
    this.canvas = document.createElement('canvas');
    const gl = this.canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      throw new Error('WebGL is not supported in this browser.');
    }
    this.gl = gl;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) throw new Error('Failed to create shader');
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };

    const prog = gl.createProgram();
    if (!prog) throw new Error('Failed to create WebGL program');
    this.prog = prog;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    if (!buf) throw new Error('Failed to create buffer');
    this.buf = buf;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const createPixelTex = (unit: number) => {
      const tex = gl.createTexture();
      if (!tex) throw new Error('Failed to create texture');
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    };

    this.texAlbedo = createPixelTex(0);
    this.texNormal = createPixelTex(1);
    gl.uniform1i(gl.getUniformLocation(prog, 'uAlbedo'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'uNormal'), 1);

    this.uRect = gl.getUniformLocation(prog, 'uRect');
    this.uChannel = gl.getUniformLocation(prog, 'uChannel');
    this.uUseLight = gl.getUniformLocation(prog, 'uUseLight');
    this.uFlipH = gl.getUniformLocation(prog, 'uFlipH');
    this.uRolloff = gl.getUniformLocation(prog, 'uRolloff');
    this.uLight0Pos = gl.getUniformLocation(prog, 'uLight0Pos');
    this.uLight0Color = gl.getUniformLocation(prog, 'uLight0Color');
    this.uLight0Radius = gl.getUniformLocation(prog, 'uLight0Radius');
    this.uLight1Pos = gl.getUniformLocation(prog, 'uLight1Pos');
    this.uLight1Color = gl.getUniformLocation(prog, 'uLight1Color');
    this.uLight1Radius = gl.getUniformLocation(prog, 'uLight1Radius');
    this.uAmbient = gl.getUniformLocation(prog, 'uAmbient');
    this.uIntensity = gl.getUniformLocation(prog, 'uIntensity');
  }

  uploadImages(albedoImg: HTMLImageElement, normalImg: HTMLImageElement) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texAlbedo);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, albedoImg);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texNormal);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, normalImg);
  }

  renderFrame(params: RenderFrameParams) {
    const { gl, canvas } = this;
    if (canvas.width !== params.cellSize || canvas.height !== params.cellSize) {
      canvas.width = params.cellSize;
      canvas.height = params.cellSize;
    }

    gl.viewport(0, 0, params.cellSize, params.cellSize);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.uniform4f(
      this.uRect,
      params.frame / params.frames,
      params.dir / params.dirs,
      1 / params.frames,
      1 / params.dirs
    );
    gl.uniform1i(this.uChannel, params.channel);
    gl.uniform1i(this.uUseLight, params.useLight ? 1 : 0);
    gl.uniform1i(this.uFlipH, params.flipH ? 1 : 0);
    gl.uniform1i(this.uRolloff, params.rolloff ? 1 : 0);

    const { light } = params;
    gl.uniform3f(this.uLight0Pos, light.l0Pos[0], light.l0Pos[1], light.l0Pos[2]);
    gl.uniform3f(this.uLight0Color, light.l0Col[0], light.l0Col[1], light.l0Col[2]);
    gl.uniform1f(this.uLight0Radius, light.l0Rad);
    gl.uniform3f(this.uLight1Pos, light.l1Pos[0], light.l1Pos[1], light.l1Pos[2]);
    gl.uniform3f(this.uLight1Color, light.l1Col[0], light.l1Col[1], light.l1Col[2]);
    gl.uniform1f(this.uLight1Radius, light.l1Rad);
    gl.uniform1f(this.uAmbient, light.ambient);
    gl.uniform1f(this.uIntensity, light.intensity);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  dispose() {
    const { gl } = this;
    gl.deleteTexture(this.texAlbedo);
    gl.deleteTexture(this.texNormal);
    gl.deleteBuffer(this.buf);
    gl.deleteProgram(this.prog);
  }
}

export function getRpgDrawSize(cellSize: number, zoom: number): number {
  const targetByZoom: Record<number, number> = { 1: 96, 2: 128, 3: 144, 4: 176 };
  const target = targetByZoom[zoom] ?? 144;
  if (cellSize <= 64) {
    return cellSize * Math.max(1, Math.round(target / cellSize));
  }
  return target;
}

export function buildRpgMapCanvas(kind: RpgMapKind, w: number, h: number): HTMLCanvasElement {
  const tile = 32;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const cols = Math.ceil(w / tile);
  const rows = Math.ceil(h / tile);

  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const v = ((((tx * 73856093) ^ (ty * 19349663)) >>> 0) % 100) / 100;
      if (kind === 'dungeon') {
        const isWall = tx === 0 || ty === 0 || (tx + 1) * tile >= w || (ty + 1) * tile >= h;
        if (isWall) {
          const wb = 16 + Math.floor(v * 6);
          ctx.fillStyle = `rgb(${wb},${wb + 2},${wb + 6})`;
          ctx.fillRect(tx * tile, ty * tile, tile, tile);
          ctx.fillStyle = 'rgba(255,255,255,0.04)';
          ctx.fillRect(tx * tile + 1, ty * tile + 1, tile - 2, 3);
          ctx.strokeStyle = 'rgba(6,8,12,0.8)';
          ctx.strokeRect(tx * tile + 0.5, ty * tile + 0.5, tile - 1, tile - 1);
        } else {
          const s = 28 + Math.floor(v * 12);
          const warmShift = v > 0.65 ? 2 : 0;
          ctx.fillStyle = `rgb(${s + warmShift},${s + 2},${s + 7 - warmShift})`;
          ctx.fillRect(tx * tile, ty * tile, tile, tile);
          if (v < 0.22) {
            ctx.fillStyle = 'rgba(255,255,255,0.025)';
            ctx.fillRect(tx * tile + 4, ty * tile + 5, 10, 2);
          }
          ctx.strokeStyle = 'rgba(10,12,16,0.55)';
          ctx.strokeRect(tx * tile + 0.5, ty * tile + 0.5, tile - 1, tile - 1);
        }
      } else {
        const g = 74 + Math.floor(v * 16);
        ctx.fillStyle = `rgb(${Math.floor(g * 0.62)},${g},${Math.floor(g * 0.56)})`;
        ctx.fillRect(tx * tile, ty * tile, tile, tile);
        if (v > 0.74) {
          ctx.fillStyle = 'rgba(150,205,112,0.35)';
          ctx.fillRect(tx * tile + 8, ty * tile + 12, 3, 6);
        }
      }
    }
  }

  if (kind === 'dungeon') {
    const bw = w - tile * 2;
    const bh = h - tile * 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(tile + 2, tile + 2, bw - 4, bh - 4);
    ctx.strokeStyle = 'rgba(120,135,165,0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tile + 0.5, tile + 0.5, bw - 1, bh - 1);
  }

  return off;
}

export interface RoomLights {
  l0: { x: number; y: number; radius: number; rgb: [number, number, number]; mod: number };
  l1: { x: number; y: number; radius: number; rgb: [number, number, number]; mod: number };
}

export function getRpgRoomLights(ts: number, w: number, h: number): RoomLights {
  const f0 = 1.0 + Math.sin(ts * 0.011) * 0.03 + Math.sin(ts * 0.027) * 0.02;
  const p1 = 1.0 + Math.sin(ts * 0.0045) * 0.04;
  const rad = Math.round(w * 0.33);
  return {
    l0: {
      x: Math.round(w * 0.38),
      y: Math.round(h * 0.34),
      radius: rad,
      rgb: hexToRgb01('#ffaa55'),
      mod: f0,
    },
    l1: {
      x: Math.round(w * 0.62),
      y: Math.round(h * 0.34),
      radius: rad,
      rgb: hexToRgb01('#55c8ff'),
      mod: p1,
    },
  };
}

export function drawRpgFloorGlow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lx: number,
  ly: number,
  radius: number,
  rgb: [number, number, number],
  alphaScale: number
) {
  const r = Math.round(rgb[0] * 255);
  const g = Math.round(rgb[1] * 255);
  const b = Math.round(rgb[2] * 255);
  const grad = ctx.createRadialGradient(lx, ly, 6, lx, ly, radius);
  grad.addColorStop(0, `rgba(${r},${g},${b},${(0.36 * alphaScale).toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(${r},${g},${b},${(0.12 * alphaScale).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

export function drawRpgProp(
  ctx: CanvasRenderingContext2D,
  lx: number,
  ly: number,
  kind: 'brazier' | 'crystal',
  mod: number
) {
  ctx.save();
  const px = Math.round(lx);
  const py = Math.round(ly);
  if (kind === 'brazier') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(px - 10, py + 4, 20, 6);
    ctx.fillStyle = '#3a3d46';
    ctx.fillRect(px - 9, py - 2, 18, 7);
    ctx.fillStyle = '#565b68';
    ctx.fillRect(px - 11, py - 4, 22, 3);
    const f = Math.round((mod - 1.0) * 28);
    ctx.fillStyle = '#ff6a1a';
    ctx.fillRect(px - 6, py - 10 - f, 12, 6 + f);
    ctx.fillStyle = '#ffaa55';
    ctx.fillRect(px - 4, py - 14 - f, 8, 6 + f);
    ctx.fillStyle = '#ffe599';
    ctx.fillRect(px - 2, py - 11, 4, 5);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(px - 9, py + 5, 18, 6);
    ctx.fillStyle = '#3b4250';
    ctx.fillRect(px - 7, py - 1, 14, 7);
    ctx.fillStyle = '#5c667a';
    ctx.fillRect(px - 9, py - 3, 18, 3);
    ctx.fillStyle = '#2b8fcc';
    ctx.fillRect(px - 5, py - 13, 10, 10);
    ctx.fillStyle = '#55c8ff';
    ctx.fillRect(px - 3, py - 16, 6, 11);
    ctx.fillStyle = mod > 1.0 ? '#c8f0ff' : '#99e0ff';
    ctx.fillRect(px - 1, py - 14, 2, 7);
  }
  ctx.restore();
}
