import { Dumbbell, History, Settings } from 'lucide-react';
import { Language } from '../types/workout';
import { t } from '../utils/i18n';

export type TabId = 'workout' | 'history' | 'settings';

interface BottomNavProps {
  activeTab: TabId;
  lang: Language;
  onSelect: (tab: TabId) => void;
  hasActiveWorkout: boolean;
  historyCount: number;
}

export function BottomNav({
  activeTab,
  lang,
  onSelect,
  hasActiveWorkout,
  historyCount,
}: BottomNavProps) {
  const items: Array<{
    id: TabId;
    label: string;
    icon: typeof Dumbbell;
    badge?: string;
    pulse?: boolean;
  }> = [
    {
      id: 'workout',
      label: hasActiveWorkout ? t(lang, 'navSession') : t(lang, 'navWorkout'),
      icon: Dumbbell,
      pulse: hasActiveWorkout,
    },
    {
      id: 'history',
      label: t(lang, 'navHistory'),
      icon: History,
      badge: historyCount > 0 ? String(historyCount) : undefined,
    },
    {
      id: 'settings',
      label: t(lang, 'navSettings'),
      icon: Settings,
    },
  ];

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 hud-header backdrop-blur-md border-t safe-bottom">
      <div className="max-w-lg mx-auto grid grid-cols-3 px-2">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`relative flex flex-col items-center justify-center gap-1 py-2.5 active:opacity-70 ${
                isActive ? 'hud-text font-bold' : 'hud-text-muted'
              }`}
            >
              {isActive && (
                <span
                  className="absolute top-0 inset-x-6 h-[2px]"
                  style={{ backgroundColor: 'var(--text-primary)' }}
                />
              )}
              <div className="relative">
                <Icon className="w-[18px] h-[18px] stroke-[1.75]" />
                {item.pulse && (
                  <span className="absolute -top-0.5 -right-1.5 flex h-2 w-2">
                    <span
                      className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                      style={{ backgroundColor: 'var(--accent-emerald)' }}
                    />
                    <span
                      className="relative inline-flex rounded-full h-2 w-2"
                      style={{ backgroundColor: 'var(--accent-emerald)' }}
                    />
                  </span>
                )}
                {item.badge && (
                  <span className="absolute -top-1.5 -right-3.5 min-w-[16px] h-[16px] px-1 rounded-md hud-subtle font-mono text-[9px] font-bold hud-text-secondary flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider font-medium">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
