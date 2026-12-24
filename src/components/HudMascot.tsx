import { Language } from '../types/workout';

interface HudMascotProps {
  level: number;
  lang: Language;
}

export function HudMascot({ level, lang }: HudMascotProps) {
  const tier: 1 | 2 | 3 = level >= 10 ? 3 : level >= 5 ? 2 : 1;

  const statusText =
    tier === 3
      ? lang === 'en'
        ? 'MACHINE'
        : 'МАШИНА'
      : tier === 2
        ? lang === 'en'
          ? 'LOCKED IN'
          : 'В ФОРМЕ'
        : lang === 'en'
          ? 'WARMING UP'
          : 'ГОТОВИТСЯ';

  const buddyLabel = lang === 'en' ? 'BUDDY • BELL' : 'НАПАРНИК • ГИРЬКА';
  const lvlText = `${lang === 'en' ? 'LVL.' : 'УР.'}${String(level).padStart(2, '0')}`;

  return (
    <div
      className="flex items-center gap-2.5 shrink-0"
      title={`${buddyLabel} — ${lvlText} // ${statusText}`}
    >
      {/* Compact pixel-art kettlebell mascot (16x16 crispEdges inline SVG) */}
      <div
        className={`flex flex-col items-center justify-center shrink-0 ${
          tier === 3 ? 'mascot-glow-emerald' : ''
        }`}
      >
        <svg
          viewBox="0 0.5 16 14"
          className="w-9 h-9 md:w-10 md:h-10 block mascot-bob select-none overflow-visible"
          shapeRendering="crispEdges"
          role="img"
          aria-label={buddyLabel}
        >
          {/* Handle arch */}
          <rect x="5" y="1" width="6" height="1" fill="#52525b" />
          <rect x="6" y="1" width="4" height="1" fill="#71717a" />
          <rect x="4" y="2" width="2" height="2" fill="#3f3f46" />
          <rect x="10" y="2" width="2" height="2" fill="#3f3f46" />
          <rect x="4" y="2" width="1" height="1" fill="#71717a" />

          {/* Level 10+: tiny flexed pixel biceps */}
          {tier === 3 && (
            <>
              <rect x="1" y="7" width="1" height="2" fill="#3f3f46" />
              <rect x="0" y="6" width="1" height="2" fill="#52525b" />
              <rect x="1" y="6" width="1" height="1" fill="#71717a" />

              <rect x="14" y="7" width="1" height="2" fill="#3f3f46" />
              <rect x="15" y="6" width="1" height="2" fill="#52525b" />
              <rect x="14" y="6" width="1" height="1" fill="#71717a" />
            </>
          )}

          {/* Kettlebell body rim/silhouette */}
          <rect x="4" y="4" width="8" height="1" fill="#3f3f46" />
          <rect x="3" y="5" width="10" height="1" fill="#3f3f46" />
          <rect x="2" y="6" width="12" height="4" fill="#3f3f46" />
          <rect x="3" y="10" width="10" height="1" fill="#3f3f46" />
          <rect x="4" y="11" width="8" height="1" fill="#3f3f46" />

          {/* Main iron body fill */}
          <rect x="4" y="5" width="8" height="5" fill="#27272a" />
          <rect x="3" y="6" width="10" height="4" fill="#27272a" />
          <rect x="4" y="10" width="8" height="1" fill="#18181b" />

          {/* Top-left bevel specular highlight */}
          <rect x="4" y="4" width="4" height="1" fill="#71717a" />
          <rect x="3" y="6" width="1" height="2" fill="#52525b" />
          <rect x="4" y="6" width="1" height="1" fill="#a1a1aa" />

          {/* Level 5+: terracotta/red headband + knot tail */}
          {tier >= 2 && (
            <>
              <rect x="3" y="5" width="10" height="1" fill="#dc4a3a" />
              <rect x="4" y="5" width="3" height="1" fill="#f07167" />
              <rect x="11" y="5" width="2" height="1" fill="#a8322e" />
              <rect x="13" y="5" width="1" height="1" fill="#dc4a3a" />
              <rect x="14" y="6" width="1" height="1" fill="#dc4a3a" />
              <rect x="13" y="6" width="1" height="1" fill="#a8322e" />
            </>
          )}

          {/* Cute pixel eyes */}
          <rect
            x="5"
            y="7"
            width="2"
            height="2"
            fill={tier === 3 ? '#34d399' : '#f4f4f5'}
          />
          <rect
            x="9"
            y="7"
            width="2"
            height="2"
            fill={tier === 3 ? '#34d399' : '#f4f4f5'}
          />
          {/* Subtle eye glint */}
          <rect x="5" y="7" width="1" height="1" fill="#ffffff" />
          <rect x="9" y="7" width="1" height="1" fill="#ffffff" />

          {/* Subtle cute mouth */}
          <rect
            x="7"
            y="9"
            width="2"
            height="1"
            fill={tier === 3 ? '#34d399' : '#a1a1aa'}
          />

          {/* Tiny pixel legs & feet */}
          <rect x="5" y="12" width="2" height="1" fill="#3f3f46" />
          <rect x="4" y="13" width="3" height="1" fill="#52525b" />
          <rect x="9" y="12" width="2" height="1" fill="#3f3f46" />
          <rect x="9" y="13" width="3" height="1" fill="#52525b" />
        </svg>
        <span
          className={`sm:hidden font-mono text-[8px] font-bold uppercase tracking-wider leading-none mt-0.5 ${
            tier === 3 ? 'hud-emerald' : 'hud-text-muted'
          }`}
        >
          {statusText}
        </span>
      </div>

      {/* Desktop / larger screen compact companion label */}
      <div className="hidden sm:flex flex-col justify-center text-left font-mono leading-tight">
        <div className="text-[9px] uppercase tracking-wider hud-text-muted">
          {buddyLabel}
        </div>
        <div
          className={`text-[10px] font-bold uppercase tracking-wider mt-0.5 ${
            tier === 3 ? 'hud-emerald' : 'hud-text-secondary'
          }`}
        >
          {statusText}
        </div>
      </div>
    </div>
  );
}
