export interface NanoBananaDemo {
  slug: string;
  index: string;
  title: string;
  shortTitle: string;
  capability: string;
  summary: string;
  path: string;
  tags: string[];
}

export const NANO_BANANA_DEMOS: NanoBananaDemo[] = [
  {
    slug: 'optical-hall',
    index: '01',
    title: 'Optical Hall',
    shortTitle: 'Optical Hall',
    capability: 'Pixel-Perfect Depth + Normal Optics',
    summary:
      'WebGL2 gl_FragDepth reconstruction, multi-bounce laser ricochet, dispersive diamond prism, wet-floor reflections, and gravity sparks.',
    path: '/nanobanana3/optical-hall/',
    tags: ['WebGL2', 'gl_FragDepth', 'Ray-Bounce', 'Prism', 'SSR'],
  },
  {
    slug: 'xray-loupe',
    index: '02',
    title: 'X-Ray Loupe',
    shortTitle: 'X-Ray Loupe',
    capability: 'Refractive Multi-Layer Cutaway',
    summary:
      'Real-time WebGL glass lens with chromatic aberration and smooth depth-peeling across 4 pixel-aligned hardware layers.',
    path: '/nanobanana3/xray-loupe/',
    tags: ['WebGL', 'Chromatic Glass', 'Depth Peel', '4 Layers'],
  },
  {
    slug: 'abyssal-neon',
    index: '03',
    title: 'Abyssal Neon',
    shortTitle: 'Abyssal Neon',
    capability: '6-Layer 3D Explode + Live SVG',
    summary:
      'Separated transparent PNG layers, occluded background inpainting verification, 3D stack explode, and live-editable vector typography.',
    path: '/nanobanana3/abyssal-neon/',
    tags: ['6-Layer PNG', '3D Explode', 'Inpaint Proof', 'Live SVG'],
  },
];

export function getNanoBananaDemo(slug?: string | null): NanoBananaDemo {
  if (!slug) return NANO_BANANA_DEMOS[0];
  return NANO_BANANA_DEMOS.find((d) => d.slug === slug) ?? NANO_BANANA_DEMOS[0];
}
