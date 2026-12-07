// Mesh2Stack v2.4.0 Three.js Runtime (Exact 3D Voxel DDA + Thick Slab + Multi-Light World-Space Normal Shading)
import * as THREE from 'three';

const VERT = `
varying vec3 vWorldPos;
varying vec3 vLocalPos;
void main() {
  vLocalPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = `
precision highp float;
uniform sampler2D uAlbedo;
uniform sampler2D uNormal;
uniform float uHasNormal;
uniform float uSliceCount;
uniform vec2 uSliceSize;
uniform float uFrameCount;
uniform float uFrame;
uniform float uExplode;
uniform float uZClip;
uniform vec3 uBoxSize;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uAmbientColor;
uniform vec3 uFillColor;
uniform float uThickSlab;
uniform float uSlabThickness;
uniform float uSlabShade;
uniform mat4 uInvModelMatrix;
uniform mat4 uModelMatrix;

uniform float uViewMode; // 0 = Lit, 1 = Albedo, 2 = Normal
uniform float uBuildingWindows;
uniform vec3 uAlbedoTint;
uniform vec3 uPointPos[12];
uniform vec3 uPointColor[12];
uniform float uPointRange[12];
uniform vec3 uSpotPos[4];
uniform vec3 uSpotDir[4];
uniform vec3 uSpotColor[4];
uniform vec3 uSpotParams[4]; // x=range, y=cosOuter, z=cosInner

varying vec3 vWorldPos;
varying vec3 vLocalPos;

vec2 sheetUV(float sIdx, float fIdx, vec2 suv) {
  vec2 pad = 0.5 / max(uSliceSize, vec2(1.0));
  vec2 csuv = clamp(suv, pad, 1.0 - pad);
  float u = (sIdx + csuv.x) / max(1.0, uSliceCount);
  // Three.js flipY=true: v=1 is TOP of PNG (Frame 0)
  float v = 1.0 - (fIdx + 1.0 - csuv.y) / max(1.0, uFrameCount);
  return vec2(u, v);
}

float hash31(vec3 p) {
  p = fract(p * vec3(443.8975, 397.2973, 491.1871));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

void main() {
  // Ray in local box space (Three.js Y-up, box centered at origin)
  vec3 ro = (uInvModelMatrix * vec4(cameraPosition, 1.0)).xyz;
  vec3 rd = normalize(vLocalPos - ro);

  vec3 halfBox = uBoxSize * 0.5;
  vec3 safeRd = vec3(
    abs(rd.x) < 1e-6 ? 1e-6 : rd.x,
    abs(rd.y) < 1e-6 ? 1e-6 : rd.y,
    abs(rd.z) < 1e-6 ? 1e-6 : rd.z
  );
  vec3 invD = 1.0 / safeRd;
  vec3 t0 = (-halfBox - ro) * invD;
  vec3 t1 = (halfBox - ro) * invD;
  vec3 tminV = min(t0, t1);
  vec3 tmaxV = max(t0, t1);
  float tNear = max(max(tminV.x, tminV.y), tminV.z);
  float tFar  = min(min(tmaxV.x, tmaxV.y), tmaxV.z);
  float tStart = max(0.0, tNear);
  if (tNear > tFar || tFar <= tStart) discard;

  vec3 boxSz = max(uBoxSize, vec3(1e-4));
  vec3 gridRes = vec3(max(uSliceSize.x, 1.0), max(uSliceCount, 1.0), max(uSliceSize.y, 1.0));
  float maxSlice = floor((uSliceCount - 1.0) * clamp(uZClip, 0.0, 1.0));
  float baseThick = (uThickSlab > 0.5) ? clamp(uSlabThickness, 0.15, 1.0) : 0.22;
  float effThickness = mix(baseThick, 0.22, clamp(uExplode, 0.0, 1.0));

  float tCur = min(tStart + 1e-5, tFar);
  vec3 pos0 = clamp(((ro + rd * tCur) + halfBox) / boxSz * gridRes, vec3(0.0), gridRes - 1e-4);
  vec3 cell = floor(pos0);
  vec3 rayGrid = rd / boxSz * gridRes;
  vec3 stepSign = vec3(
    rayGrid.x >= 0.0 ? 1.0 : -1.0,
    rayGrid.y >= 0.0 ? 1.0 : -1.0,
    rayGrid.z >= 0.0 ? 1.0 : -1.0
  );
  vec3 tDelta = vec3(
    abs(rayGrid.x) > 1e-7 ? 1.0 / abs(rayGrid.x) : 1e9,
    abs(rayGrid.y) > 1e-7 ? 1.0 / abs(rayGrid.y) : 1e9,
    abs(rayGrid.z) > 1e-7 ? 1.0 / abs(rayGrid.z) : 1e9
  );
  vec3 nextBound = cell + max(stepSign, vec3(0.0));
  vec3 tMax = vec3(
    abs(rayGrid.x) > 1e-7 ? tCur + (nextBound.x - pos0.x) / rayGrid.x : 1e9,
    abs(rayGrid.y) > 1e-7 ? tCur + (nextBound.y - pos0.y) / rayGrid.y : 1e9,
    abs(rayGrid.z) > 1e-7 ? tCur + (nextBound.z - pos0.z) / rayGrid.z : 1e9
  );

  vec4 hitCol = vec4(0.0);
  vec2 hitUV = vec2(0.0);
  vec3 hitLocalPos = vec3(0.0);
  float hitSlice = 0.0;
  float hitFrac = 0.0;
  bool hit = false;

  for (int i = 0; i < 420; i++) {
    if (tCur >= tFar) break;
    float tNext = max(tCur, min(tFar, min(tMax.x, min(tMax.y, tMax.z))));

    if (cell.y >= 0.0 && cell.y <= maxSlice) {
      float y0 = ((ro.y + rd.y * tCur)  + halfBox.y) / boxSz.y * gridRes.y - cell.y;
      float y1 = ((ro.y + rd.y * tNext) + halfBox.y) / boxSz.y * gridRes.y - cell.y;
      if (min(y0, y1) <= effThickness) {
        float tSlab0 = tCur;
        float tSlab1 = tNext;
        bool hitTopCap = false;
        if (abs(y1 - y0) > 1e-6) {
          float tCut = mix(tCur, tNext, (effThickness - y0) / (y1 - y0));
          if (y0 > effThickness) {
            tSlab0 = max(tCur, tCut);
            hitTopCap = true;
          } else if (y1 > effThickness) {
            tSlab1 = min(tNext, tCut);
          }
        }
        vec3 pHit = ro + rd * (0.5 * (tSlab0 + tSlab1));
        vec3 uvw = (pHit + halfBox) / boxSz;
        // Blender +X = Three +X, Blender +Y = Three -Z
        vec2 suv = vec2(uvw.x, 1.0 - uvw.z);
        if (suv.x >= 0.0 && suv.x <= 1.0 && suv.y >= 0.0 && suv.y <= 1.0) {
          vec2 uv = sheetUV(cell.y, uFrame, suv);
          vec4 c = texture2D(uAlbedo, uv);
          if (c.a > 0.5) {
            hit = true;
            hitCol = c;
            hitUV = uv;
            hitLocalPos = pHit;
            hitSlice = cell.y;
            float ySample = hitTopCap ? effThickness : y0;
            hitFrac = clamp(ySample / max(0.01, effThickness), 0.0, 1.0);
            break;
          }
        }
      }
    }

    if (tNext >= tFar - 1e-6) break;
    if (tMax.x <= tMax.y && tMax.x <= tMax.z) {
      tCur = tMax.x;
      tMax.x += tDelta.x;
      cell.x += stepSign.x;
    } else if (tMax.y <= tMax.z) {
      tCur = tMax.y;
      tMax.y += tDelta.y;
      cell.y += stepSign.y;
    } else {
      tCur = tMax.z;
      tMax.z += tDelta.z;
      cell.z += stepSign.z;
    }
    if (cell.x < 0.0 || cell.x >= gridRes.x || cell.y < 0.0 || cell.y >= gridRes.y || cell.z < 0.0 || cell.z >= gridRes.z) break;
  }

  if (!hit) discard;

  vec3 nLocal = vec3(0.0, 1.0, 0.0);
  if (uHasNormal > 0.5) {
    vec3 bn = texture2D(uNormal, hitUV).rgb * 2.0 - 1.0;
    // Map Blender Z-up (x, y, z) -> Three.js Y-up (x, z, -y)
    nLocal = normalize(vec3(bn.x, bn.z, -bn.y));
  }
  vec3 nWorld = normalize(
    normalize(uModelMatrix[0].xyz) * nLocal.x +
    normalize(uModelMatrix[1].xyz) * nLocal.y +
    normalize(uModelMatrix[2].xyz) * nLocal.z
  );

  if (uViewMode > 1.5) {
    gl_FragColor = vec4(nWorld * 0.5 + 0.5, 1.0);
    return;
  }

  if (uViewMode > 0.5) {
    gl_FragColor = vec4(hitCol.rgb, 1.0);
    return;
  }

  vec3 rawAlbedo = hitCol.rgb;
  if (uThickSlab > 0.5) {
    float slabFade = 1.0 - clamp(uExplode, 0.0, 1.0);
    float wallDark = mix(0.25, 1.0, 1.0 - hitFrac);
    float bottomAO = mix(0.08, 0.0, hitSlice / max(1.0, uSliceCount - 1.0));
    hitCol.rgb *= clamp(1.0 - uSlabShade * wallDark * 0.65 * slabFade - bottomAO * slabFade, 0.0, 1.0);
  }

  vec3 baseRgb = hitCol.rgb * uAlbedoTint;
  vec3 hitWorldPos = (uModelMatrix * vec4(hitLocalPos, 1.0)).xyz;

  // Glowing nighttime interior windows on building facades (Lit mode only)
  // Verified: sky-blue window glass RGB never appears on roof top slices (top 4 slices = 0)
  bool isWindowGlass = (uBuildingWindows > 0.5)
    && (hitSlice > 2.5)
    && (hitSlice < uSliceCount - 3.5)
    && (rawAlbedo.b - rawAlbedo.r > 0.20)
    && (rawAlbedo.b - rawAlbedo.g > 0.09)
    && (rawAlbedo.g - rawAlbedo.r > 0.06)
    && (rawAlbedo.b > 0.65);

  if (isWindowGlass) {
    vec3 nloc = clamp((hitLocalPos + halfBox) / boxSz, 0.0, 0.999);
    vec2 bSeed = floor(uModelMatrix[3].xz * 0.25 + 0.5);
    vec3 winCell = vec3(
      floor(nloc.x * 4.0) + bSeed.x * 7.0,
      floor(nloc.y * 6.0),
      floor(nloc.z * 4.0) + bSeed.y * 13.0
    );
    float wHash = hash31(winCell);
    if (wHash < 0.46) {
      vec3 warmCol = mix(vec3(1.0, 0.67, 0.27), vec3(1.0, 0.84, 0.50), fract(wHash * 17.3));
      float grad = 0.88 + 0.22 * fract(nloc.y * 6.0);
      vec3 emissive = warmCol * grad * 1.28;
      emissive = emissive / (1.0 + max(emissive - 0.95, 0.0) * 0.30);
      gl_FragColor = vec4(emissive, 1.0);
      return;
    } else {
      baseRgb *= 0.45;
    }
  }

  vec3 viewDir = normalize(cameraPosition - hitWorldPos);

  vec3 L = normalize(uLightDir);
  float key = max(dot(nWorld, L), 0.0);
  float fill = max(dot(nWorld, normalize(vec3(-L.x, 0.35, -L.z))), 0.0);
  vec3 lightAccum = uAmbientColor * 0.42 + uFillColor * (fill * 0.28) + uLightColor * (key * 0.68);

  // Dynamic point lights (police red/blue sirens + explosion flash + warm amber streetlamps)
  for (int i = 0; i < 12; i++) {
    vec3 toLight = uPointPos[i] - hitWorldPos;
    float dist = length(toLight);
    float range = max(uPointRange[i], 0.01);
    float att = clamp(1.0 - dist / range, 0.0, 1.0);
    if (att > 0.0) {
      att = att * att;
      vec3 lDir = toLight / max(dist, 1e-4);
      float ndotl = max(dot(nWorld, lDir), 0.0);
      vec3 H = normalize(lDir + viewDir);
      float spec = pow(max(dot(nWorld, H), 0.0), 18.0) * 0.26;
      lightAccum += uPointColor[i] * (att * (ndotl * 1.15 + spec));
    }
  }

  // Dynamic spot lights (player & police dual headlights)
  for (int i = 0; i < 4; i++) {
    vec3 toSpot = uSpotPos[i] - hitWorldPos;
    float dist = length(toSpot);
    float range = max(uSpotParams[i].x, 0.01);
    float distAtt = clamp(1.0 - dist / range, 0.0, 1.0);
    if (distAtt > 0.0) {
      vec3 lDir = toSpot / max(dist, 1e-4);
      float cosAng = dot(-lDir, normalize(uSpotDir[i]));
      float cone = smoothstep(uSpotParams[i].y, uSpotParams[i].z, cosAng);
      if (cone > 0.0) {
        float att = distAtt * distAtt * cone;
        float ndotl = max(dot(nWorld, lDir), 0.0);
        vec3 H = normalize(lDir + viewDir);
        float spec = pow(max(dot(nWorld, H), 0.0), 22.0) * 0.32;
        lightAccum += uSpotColor[i] * (att * (ndotl * 1.30 + spec));
      }
    }
  }

  vec3 lit = baseRgb * lightAccum;
  lit = lit / (1.0 + max(lit - 0.90, 0.0) * 0.45);
  gl_FragColor = vec4(lit, 1.0);
}
`;

const TURNTABLE_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const TURNTABLE_FRAG = `
precision highp float;
varying vec2 vUv;
uniform float uGroundStyle;
uniform float uGroundScroll;
uniform float uTileDensity;
uniform float uShadowStrength;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 gp = (vUv - 0.5) * 2.0;
  float r = length(gp);
  if (r > 0.96) discard;

  vec2 guv = vec2(gp.x, gp.y + uGroundScroll);

  vec3 outRgb = vec3(0.0);
  float outA = 0.0;

  if (uGroundStyle > 0.5 && r < 0.90) {
    float discFade = smoothstep(0.90, 0.58, r);
    float density = max(2.0, uTileDensity);
    if (uGroundStyle < 1.5) {
      vec2 gScaled = guv * (density * 0.72);
      vec2 qUv = (floor(gScaled * 8.0) + 0.5) / 8.0;
      vec2 cell = floor(qUv);
      vec2 f = fract(qUv);
      float checker = mod(abs(cell.x + cell.y), 2.0);
      float lineMask = step(0.875, f.x) + step(0.875, f.y);
      vec3 tileA = vec3(0.145, 0.185, 0.235);
      vec3 tileB = vec3(0.168, 0.215, 0.268);
      vec3 grout = vec3(0.24, 0.31, 0.39);
      outRgb = mix(mix(tileA, tileB, checker), grout, clamp(lineMask, 0.0, 1.0) * 0.65);
      outA = discFade * 0.68;
    } else {
      vec2 cScaled = guv * (density * 0.55);
      vec2 qUv = (floor(cScaled * 8.0) + 0.5) / 8.0;
      float rowId = floor(qUv.y);
      float offsetX = mod(abs(rowId), 2.0) * 0.5;
      vec2 st = vec2(qUv.x + offsetX, qUv.y);
      vec2 id = floor(st);
      vec2 f = fract(st);
      float stoneVal = hash21(id);
      float mortar = (f.x < 0.125 || f.x > 0.875 || f.y < 0.125 || f.y > 0.875) ? 1.0 : 0.0;
      float topEdge = (f.y > 0.625 && f.y < 0.875 && mortar < 0.5) ? 1.0 : 0.0;
      vec3 stoneCol = mix(vec3(0.14, 0.175, 0.22), vec3(0.21, 0.26, 0.32), stoneVal) + vec3(0.05, 0.06, 0.08) * topEdge;
      vec3 mortarCol = vec3(0.075, 0.092, 0.12);
      outRgb = mix(stoneCol, mortarCol, mortar);
      outA = discFade * 0.72;
    }
  }

  float shadow = smoothstep(0.68, 0.08, r) * clamp(uShadowStrength, 0.0, 1.0);
  outRgb *= (1.0 - shadow * 0.78);
  outA = clamp(outA + shadow * (1.0 - outA), 0.0, 1.0);

  float ring1 = smoothstep(0.030, 0.0, abs(r - 0.88)) * 0.28;
  float ring2 = smoothstep(0.022, 0.0, abs(r - 0.62)) * 0.14;
  float ringA = clamp(ring1 + ring2, 0.0, 1.0);
  if (ringA > 0.002) {
    float newA = clamp(outA + ringA * (1.0 - outA), 0.0, 1.0);
    outRgb = mix(outRgb, vec3(0.45, 0.54, 0.68), ringA / max(newA, 0.001));
    outA = newA;
  }

  if (outA < 0.002) discard;
  gl_FragColor = vec4(outRgb, outA);
}
`;

function parseGroundStyleValue(style) {
  if (style === 'off' || style === 0 || style === false) return 0.0;
  if (style === 'cobble' || style === 2) return 2.0;
  return 1.0;
}

export function createSharedNightLighting() {
  return {
    uViewMode: { value: 0.0 },
    uExplode: { value: 0.0 },
    uLightDir: { value: new THREE.Vector3(-0.35, 0.88, -0.32).normalize() },
    uLightColor: { value: new THREE.Color(0xb8e0ff) },
    uAmbientColor: { value: new THREE.Color(0x55c8ff) },
    uFillColor: { value: new THREE.Color(0x3a6499) },
    uPointPos: { value: Array.from({ length: 12 }, () => new THREE.Vector3(0, -100, 0)) },
    uPointColor: { value: Array.from({ length: 12 }, () => new THREE.Color(0x000000)) },
    uPointRange: { value: new Float32Array(12).fill(1.0) },
    uSpotPos: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, -100, 0)) },
    uSpotDir: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, 1)) },
    uSpotColor: { value: Array.from({ length: 4 }, () => new THREE.Color(0x000000)) },
    uSpotParams: { value: Array.from({ length: 4 }, () => new THREE.Vector3(1.0, 0.7, 0.9)) },
  };
}

export function createSpriteStackMesh({
  albedoTexture,
  normalTexture = null,
  meta,
  scale = 1.0,
  groundStyle = 'grid',
  groundScrollSpeed = 0.60,
  groundTileDensity = 6.5,
  showTurntable = true,
  lightingUniforms = null,
  boxSide = THREE.FrontSide,
  albedoTint = null,
  buildingWindows = false,
}) {
  [albedoTexture, normalTexture].forEach((tex) => {
    if (!tex) return;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
  });

  const zRatio = meta.z_height_ratio || (meta.slice_count / meta.slice_width);
  const boxSize = new THREE.Vector3(scale, scale * zRatio, scale);
  const shared = lightingUniforms || createSharedNightLighting();

  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    side: boxSide,
    depthWrite: true,
    uniforms: {
      uAlbedo: { value: albedoTexture },
      uNormal: { value: normalTexture || albedoTexture },
      uHasNormal: { value: normalTexture ? 1.0 : 0.0 },
      uSliceCount: { value: meta.slice_count || 32 },
      uSliceSize: { value: new THREE.Vector2(meta.slice_width || 64, meta.slice_height || 64) },
      uFrameCount: { value: Math.max(1, meta.frame_count || 1) },
      uFrame: { value: 0 },
      uExplode: lightingUniforms ? shared.uExplode : { value: 0 },
      uZClip: { value: 1 },
      uBoxSize: { value: boxSize },
      uLightDir: shared.uLightDir,
      uLightColor: shared.uLightColor,
      uAmbientColor: shared.uAmbientColor,
      uFillColor: shared.uFillColor,
      uViewMode: shared.uViewMode,
      uBuildingWindows: { value: buildingWindows ? 1.0 : 0.0 },
      uAlbedoTint: { value: albedoTint ? albedoTint.clone() : new THREE.Color(1, 1, 1) },
      uPointPos: shared.uPointPos,
      uPointColor: shared.uPointColor,
      uPointRange: shared.uPointRange,
      uSpotPos: shared.uSpotPos,
      uSpotDir: shared.uSpotDir,
      uSpotColor: shared.uSpotColor,
      uSpotParams: shared.uSpotParams,
      uThickSlab: { value: 1.0 },
      uSlabThickness: { value: 1.0 },
      uSlabShade: { value: 0.18 },
      uInvModelMatrix: { value: new THREE.Matrix4() },
      uModelMatrix: { value: new THREE.Matrix4() },
    },
  });

  const geo = new THREE.BoxGeometry(boxSize.x, boxSize.y, boxSize.z);
  const mesh = new THREE.Mesh(geo, mat);

  let turntableMat = null;
  let turntableMesh = null;
  if (showTurntable) {
    turntableMat = new THREE.ShaderMaterial({
      vertexShader: TURNTABLE_VERT,
      fragmentShader: TURNTABLE_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uGroundStyle: { value: parseGroundStyleValue(groundStyle) },
        uGroundScroll: { value: 0.0 },
        uTileDensity: { value: groundTileDensity },
        uShadowStrength: { value: 0.48 },
      },
    });
    const turntableGeo = new THREE.PlaneGeometry(scale * 1.45, scale * 1.45);
    turntableMesh = new THREE.Mesh(turntableGeo, turntableMat);
    turntableMesh.rotation.x = -Math.PI / 2;
    turntableMesh.position.y = -boxSize.y * 0.5 - 0.002;
    turntableMesh.renderOrder = -1;
    mesh.add(turntableMesh);
  }

  mesh.onBeforeRender = () => {
    mat.uniforms.uModelMatrix.value.copy(mesh.matrixWorld);
    mat.uniforms.uInvModelMatrix.value.copy(mesh.matrixWorld).invert();
  };
  mesh.userData = {
    meta,
    boxSize,
    fps: meta.fps || 10,
    frameCount: Math.max(1, meta.frame_count || 1),
    timer: 0,
    playing: true,
    groundScrollSpeed,
    turntableMesh,
    update(dt) {
      if (this.playing && this.frameCount > 1 && this.fps > 0) {
        this.timer += dt;
        mat.uniforms.uFrame.value = Math.floor(this.timer * this.fps) % this.frameCount;
        if (turntableMat) {
          turntableMat.uniforms.uGroundScroll.value += dt * this.groundScrollSpeed * (this.fps / 10.0);
        }
      }
    },
    setExplode(v) { mat.uniforms.uExplode.value = THREE.MathUtils.clamp(v, 0, 1); },
    setZClip(v) { mat.uniforms.uZClip.value = THREE.MathUtils.clamp(v, 0, 1); },
    setThickSlab(v) { mat.uniforms.uThickSlab.value = v ? 1.0 : 0.0; },
    setSlabThickness(v) { mat.uniforms.uSlabThickness.value = THREE.MathUtils.clamp(v, 0.15, 1.5); },
    setGroundStyle(style) { if (turntableMat) turntableMat.uniforms.uGroundStyle.value = parseGroundStyleValue(style); },
    setGroundScrollSpeed(v) { this.groundScrollSpeed = Math.max(0.0, v); },
  };
  return mesh;
}
