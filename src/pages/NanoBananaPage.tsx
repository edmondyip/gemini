import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  getNanoBananaDemo,
  NANO_BANANA_DEMOS,
  type NanoBananaDemo,
} from '../data/nanoBananaDemos';
import { trackEvent } from '../utils/analytics';

export function NanoBananaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const requestedSlug = searchParams.get('demo');
  const activeDemo = getNanoBananaDemo(requestedSlug);

  useEffect(() => {
    if (requestedSlug !== activeDemo.slug) {
      setSearchParams({ demo: activeDemo.slug }, { replace: true });
    }
  }, [requestedSlug, activeDemo.slug, setSearchParams]);

  useEffect(() => {
    document.title = `${activeDemo.title} — Nano Banana 3 Lab · 256pages`;
  }, [activeDemo.title]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const handleSelectDemo = (demo: NanoBananaDemo) => {
    setSearchParams({ demo: demo.slug }, { replace: true });
    setDrawerOpen(false);
    trackEvent('nanobanana3_select_demo', { slug: demo.slug });
  };

  return (
    <div className="h-dvh w-full overflow-hidden bg-[#05070A] text-[#F2F5FA] flex flex-col">
      {/* Compact 44px Dark Frosted Top Switcher Bar */}
      <header className="h-11 shrink-0 bg-[#090B0E]/90 backdrop-blur-md border-b border-white/10 px-2.5 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 z-30">
        {/* Left: Back link + subtle lab badge */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/"
            className="font-mono text-xs text-slate-300 hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 px-1.5 py-1 rounded-[3px]"
          >
            ← 256pages
          </Link>
          <span className="hidden md:inline-flex items-center font-mono text-[10px] tracking-[0.14em] uppercase px-2 py-0.5 rounded-[3px] bg-white/5 border border-white/10 text-slate-300 whitespace-nowrap shrink-0">
            NANO BANANA 3 LAB
          </span>
        </div>

        {/* Center: Horizontally scrollable numbered pill switcher */}
        <nav
          aria-label="Nano Banana 3 Demos"
          className="flex-1 min-w-0 flex items-center justify-start sm:justify-center overflow-x-auto no-scrollbar"
        >
          <div className="inline-flex items-center gap-1 py-1">
            {NANO_BANANA_DEMOS.map((demo) => {
              const isActive = demo.slug === activeDemo.slug;
              return (
                <button
                  key={demo.slug}
                  type="button"
                  onClick={() => handleSelectDemo(demo)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                    isActive
                      ? 'bg-[#15803D]/25 text-emerald-300 border-emerald-400/60 shadow-[0_0_12px_rgba(21,128,61,0.28)]'
                      : 'bg-white/[0.04] text-slate-300 border-white/10 hover:text-white hover:bg-white/[0.09] hover:border-white/20'
                  }`}
                >
                  <span
                    className={
                      isActive ? 'text-emerald-400 font-semibold' : 'text-slate-400'
                    }
                  >
                    {demo.index}
                  </span>
                  <span>{demo.shortTitle}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Right: All Demos drawer toggle + standalone link */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-expanded={drawerOpen}
            aria-controls="nanobanana-demos-drawer"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] border font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              drawerOpen
                ? 'bg-white/15 text-white border-white/30'
                : 'bg-white/[0.04] text-slate-200 border-white/12 hover:bg-white/10 hover:border-white/25'
            }`}
          >
            <span aria-hidden="true">⊞</span>
            <span className="hidden sm:inline">All Demos</span>
            <span className="font-mono text-[10px] text-emerald-400">
              {NANO_BANANA_DEMOS.length}
            </span>
          </button>

          <a
            href={activeDemo.path}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackEvent('nanobanana3_open_standalone', { slug: activeDemo.slug })
            }
            title={`Open ${activeDemo.title} standalone in new tab`}
            aria-label={`Open ${activeDemo.title} standalone in new tab`}
            className="inline-flex items-center justify-center w-7 h-7 rounded-[3px] border border-white/12 bg-white/[0.04] text-slate-200 hover:text-white hover:bg-white/10 hover:border-white/25 font-mono text-xs transition-colors shrink-0"
          >
            ↗
          </a>
        </div>
      </header>

      {/* Main Stage: Mount ONLY ONE active iframe at a time */}
      <main className="flex-1 min-h-0 relative bg-[#030406]">
        <iframe
          key={activeDemo.slug}
          src={`${activeDemo.path}?embed=1`}
          title={`${activeDemo.title} — ${activeDemo.capability}`}
          className="w-full h-full border-0 block bg-[#030406]"
          allow="fullscreen; accelerometer; gyroscope"
        />
      </main>

      {/* All Demos Slide-Over Drawer */}
      {drawerOpen && (
        <div
          id="nanobanana-demos-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="All Nano Banana 3 Demos"
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full max-w-md h-full bg-[#090B0E] border-l border-white/12 flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div>
                <div className="font-mono text-[10px] tracking-[0.16em] uppercase text-emerald-400">
                  NANO BANANA 3 · {NANO_BANANA_DEMOS.length} LIVE DEMOS
                </div>
                <h2 className="font-serif text-2xl text-white mt-0.5">
                  Interactive Showcase Lab
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close All Demos drawer"
                className="w-8 h-8 inline-flex items-center justify-center rounded-[3px] border border-white/12 bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/10 font-mono text-sm cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {NANO_BANANA_DEMOS.map((demo) => {
                const isActive = demo.slug === activeDemo.slug;
                return (
                  <div
                    key={demo.slug}
                    className={`rounded-[4px] border p-4 transition-colors ${
                      isActive
                        ? 'bg-[#15803D]/12 border-emerald-400/50'
                        : 'bg-white/[0.03] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectDemo(demo)}
                        className="text-left flex-1 min-w-0 cursor-pointer group"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-emerald-400">
                            {demo.index}
                          </span>
                          <span className="font-serif text-xl text-white group-hover:text-emerald-300 transition-colors">
                            {demo.title}
                          </span>
                          {isActive && (
                            <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-[2px] bg-[#15803D] text-white">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-emerald-300/90 mt-1">
                          {demo.capability}
                        </div>
                        <p className="text-xs text-slate-300/85 mt-2 leading-relaxed">
                          {demo.summary}
                        </p>
                      </button>

                      <a
                        href={demo.path}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Open ${demo.title} standalone`}
                        aria-label={`Open ${demo.title} standalone`}
                        className="shrink-0 w-7 h-7 inline-flex items-center justify-center rounded-[3px] border border-white/12 bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/10 font-mono text-xs"
                      >
                        ↗
                      </a>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {demo.tags.map((tag) => (
                          <span
                            key={tag}
                            className="font-mono text-[10px] px-1.5 py-0.5 rounded-[2px] bg-white/[0.05] border border-white/10 text-slate-300"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => handleSelectDemo(demo)}
                          className="font-mono text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer whitespace-nowrap"
                        >
                          Load Demo →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
