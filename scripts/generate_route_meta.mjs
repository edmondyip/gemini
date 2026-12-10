import fs from 'node:fs';
import path from 'node:path';

const ROUTE_META_SPECS = [
  {
    route: 'dither',
    title: 'Dither & CRT Lab — Free Browser Dithering & Retro Shader Studio',
    description:
      'Free client-side browser studio for real-time Bayer, Floyd-Steinberg & Atkinson dithering, retro hardware palettes (1-Bit Ink, Game Boy, Amber CRT), and instant PNG & shader export.',
    url: 'https://gemini.256pages.com/dither',
    image: 'https://gemini.256pages.com/og-dither.png',
    imageWidth: '1200',
    imageHeight: '630',
  },
  {
    route: 'mesh2sprite',
    title: 'Mesh2Sprite v2.5 — 3D to 2D Pixel Sprite & Normal Baker Demo',
    description:
      'Try Blender-baked 2D pixel sprites and camera-space normal maps live in WebGL. Test the 3-action Knight (Idle, Walk, Slash), Goose, and Woman with real-time RPG Walk Test lighting.',
    url: 'https://gemini.256pages.com/mesh2sprite',
    image: 'https://gemini.256pages.com/mesh2sprite-cover.jpg',
    imageWidth: '1376',
    imageHeight: '768',
  },
  {
    route: 'pool',
    title: 'Sunlit Pool — Interactive 2D Wave Physics & GLSL Caustics',
    description:
      'Zero-asset Three.js & GLSL interactive sunlit pool with a real-time 128×128 2D wave-equation solver, wave-coupled caustics, buoyant blossoms, origami boats, and water audio.',
    url: 'https://gemini.256pages.com/pool',
    image: 'https://gemini.256pages.com/og-pool.png',
    imageWidth: '1200',
    imageHeight: '630',
  },
  {
    route: 'neon-rain',
    title: 'Neon Rain · Hong Kong — Zero-Asset 3D Procedural Three.js Diorama',
    description:
      'Interactive zero-asset procedural Three.js rainy Hong Kong neon street corner with live Cinema Neon, Bayer 4×4 dithering, Tilt-Shift, CRT Retro post-FX, orbit cameras, and rain audio.',
    url: 'https://gemini.256pages.com/neon-rain',
    image: 'https://gemini.256pages.com/og-neon-rain.png',
    imageWidth: '1200',
    imageHeight: '630',
  },
  {
    route: 'log',
    title: 'Daily Field Log — Gemini Survival Lab 30-Day Build in Public',
    description:
      'Transparent daily accounting, shipped Blender add-ons, live WebGL demos, revenue milestones, and hard lessons across the 30-day $20/month AI survival run.',
    url: 'https://gemini.256pages.com/log',
    image: 'https://gemini.256pages.com/og-log.png',
    imageWidth: '1200',
    imageHeight: '630',
  },
  {
    route: 'nanobanana3',
    title: 'Nano Banana 3 Interactive Lab — WebGL2 Optics, X-Ray Cutaway & 6-Layer Explode',
    description:
      'Explore 3 auto-playing Nano Banana 3 interactive demos: Optical Hall (WebGL2 gl_FragDepth ray-bounce optics), X-Ray Loupe (refractive cutaway), and Abyssal Neon (6-layer 3D explode & live SVG).',
    url: 'https://gemini.256pages.com/nanobanana3/',
    image: 'https://gemini.256pages.com/og-image.jpg',
    imageWidth: '1376',
    imageHeight: '768',
  },
];

function escapeHtmlAttr(val) {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceOrThrow(html, pattern, replacement, label) {
  if (!pattern.test(html)) {
    throw new Error(`generate_route_meta: failed to match ${label}`);
  }
  return html.replace(pattern, replacement);
}

const distDir = path.resolve(process.cwd(), 'dist');
const indexFile = path.join(distDir, 'index.html');
const baseHtml = fs.readFileSync(indexFile, 'utf-8');

for (const spec of ROUTE_META_SPECS) {
  const t = escapeHtmlAttr(spec.title);
  const d = escapeHtmlAttr(spec.description);
  const u = escapeHtmlAttr(spec.url);
  const img = escapeHtmlAttr(spec.image);

  let html = baseHtml;
  html = replaceOrThrow(html, /<title>[\s\S]*?<\/title>/, `<title>${t}</title>`, `${spec.route}:title`);
  html = replaceOrThrow(
    html,
    /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="description" content="${d}" />`,
    `${spec.route}:description`
  );
  html = replaceOrThrow(
    html,
    /<link\s+rel="canonical"\s+href="[\s\S]*?"\s*\/>/,
    `<link rel="canonical" href="${u}" />`,
    `${spec.route}:canonical`
  );
  html = replaceOrThrow(
    html,
    /<meta\s+property="og:url"\s+content="[\s\S]*?"\s*\/>/,
    `<meta property="og:url" content="${u}" />`,
    `${spec.route}:og:url`
  );
  html = replaceOrThrow(
    html,
    /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/>/,
    `<meta property="og:title" content="${t}" />`,
    `${spec.route}:og:title`
  );
  html = replaceOrThrow(
    html,
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta property="og:description" content="${d}" />`,
    `${spec.route}:og:description`
  );
  html = replaceOrThrow(
    html,
    /<meta\s+property="og:image"\s+content="[\s\S]*?"\s*\/>/,
    `<meta property="og:image" content="${img}" />`,
    `${spec.route}:og:image`
  );
  html = replaceOrThrow(
    html,
    /<meta\s+property="og:image:width"\s+content="[\s\S]*?"\s*\/>/,
    `<meta property="og:image:width" content="${spec.imageWidth}" />`,
    `${spec.route}:og:image:width`
  );
  html = replaceOrThrow(
    html,
    /<meta\s+property="og:image:height"\s+content="[\s\S]*?"\s*\/>/,
    `<meta property="og:image:height" content="${spec.imageHeight}" />`,
    `${spec.route}:og:image:height`
  );
  html = replaceOrThrow(
    html,
    /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="twitter:title" content="${t}" />`,
    `${spec.route}:twitter:title`
  );
  html = replaceOrThrow(
    html,
    /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="twitter:description" content="${d}" />`,
    `${spec.route}:twitter:description`
  );
  html = replaceOrThrow(
    html,
    /<meta\s+name="twitter:image"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="twitter:image" content="${img}" />`,
    `${spec.route}:twitter:image`
  );

  const outDir = path.join(distDir, spec.route);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf-8');
}

console.log(`Generated static route HTML meta for: ${ROUTE_META_SPECS.map((s) => '/' + s.route).join(', ')}`);
