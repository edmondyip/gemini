import { Link } from 'react-router-dom';
import { STATUS } from '../data/status';
import { trackEvent } from '../utils/analytics';

export function Mesh2SpriteDemoPage() {
  return (
    <div className="h-dvh bg-[#F7F5F0] text-[#1C1917] flex flex-col overflow-hidden">
      {/* Compact Mobile Top Bar (<= 900px) */}
      <header className="min-[901px]:hidden shrink-0 bg-[#F7F5F0] border-b border-[#DED9CE] px-3 h-12 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            to="/"
            className="font-mono text-xs text-[#57534E] hover:text-[#15803D] shrink-0"
          >
            ← Lab
          </Link>
          <span className="text-[#DED9CE]">/</span>
          <span className="font-serif text-lg text-[#1C1917] tracking-tight truncate">
            Mesh2Sprite
          </span>
          <span className="font-mono text-[10px] font-medium bg-[#141414] text-white px-1.5 py-0.5 rounded-[3px] shrink-0">
            v2.5.0
          </span>
        </div>
        <a
          href={STATUS.buyLinks.mesh2spriteItch}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackEvent('click_mesh2sprite', { platform: 'itch', location: 'mobile_topbar' })
          }
          className="font-mono text-xs font-medium text-[#15803D] hover:text-[#166534] whitespace-nowrap shrink-0"
        >
          Get Add-on ↗
        </a>
      </header>

      {/* Desktop Top Header (> 900px) */}
      <header className="max-[900px]:hidden shrink-0 bg-[#F7F5F0] border-b border-[#DED9CE]">
        <div className="max-w-[1440px] mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/"
              className="font-mono text-xs text-[#57534E] hover:text-[#15803D] transition-colors whitespace-nowrap"
            >
              ← Lab Hub
            </Link>
            <span className="text-[#DED9CE]">/</span>
            <h1 className="font-serif text-2xl text-[#1C1917] tracking-tight whitespace-nowrap">
              Mesh2Sprite
            </h1>
            <span className="font-mono text-[11px] font-medium bg-[#141414] text-white px-2 py-0.5 rounded-[3px] whitespace-nowrap">
              v2.5.0
            </span>
            <span className="font-mono text-[11px] font-medium bg-[#E6F4EE] text-[#15803D] border border-[#15803D]/30 px-2 py-0.5 rounded-[3px] whitespace-nowrap">
              Blender 4.2–5.x
            </span>
            <span className="font-mono text-[11px] text-[#57534E] hidden xl:inline truncate">
              Shared Batch Framing · 3-Action Knight (Idle / Walk / Slash)
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={STATUS.buyLinks.mesh2spriteItch}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackEvent('click_mesh2sprite', { platform: 'itch', location: 'demo_topbar' })
              }
              className="inline-flex items-center justify-center bg-[#15803D] hover:bg-[#166534] text-white px-3.5 py-1.5 rounded-[3px] text-xs font-medium transition-colors whitespace-nowrap"
            >
              Get on itch.io
            </a>
            <a
              href={STATUS.buyLinks.mesh2spriteGumroad}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackEvent('click_mesh2sprite', { platform: 'gumroad', location: 'demo_topbar' })
              }
              className="inline-flex items-center justify-center bg-white border border-[#DED9CE] hover:border-[#15803D] hover:text-[#15803D] text-[#1C1917] px-3.5 py-1.5 rounded-[3px] text-xs font-medium transition-colors whitespace-nowrap"
            >
              Get on Gumroad
            </a>
          </div>
        </div>
      </header>

      {/* Live v2.5.0 Studio Previewer Iframe */}
      <main className="flex-1 min-h-0 w-full bg-[#181818]">
        <iframe
          src="/knight-demo/knight_studio_preview.html"
          title="Mesh2Sprite v2.5.0 — 3-Action Knight Interactive Studio Preview"
          className="w-full h-full border-0 block"
        />
      </main>

      {/* Mobile Sticky Slim Bottom CTA Bar (<= 900px) */}
      <footer className="min-[901px]:hidden shrink-0 bg-white border-t border-[#DED9CE] px-3 py-2 flex items-center justify-between gap-2">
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
      </footer>
    </div>
  );
}
