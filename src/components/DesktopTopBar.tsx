import { Cloud, CloudAlert, CloudOff, Dumbbell, History, Loader2, Settings } from 'lucide-react';
import { AuthUser, Language, SyncStatus } from '../types/workout';
import { t } from '../utils/i18n';
import { TabId } from './BottomNav';

interface DesktopTopBarProps {
  activeTab: TabId;
  lang: Language;
  onSelect: (tab: TabId) => void;
  hasActiveWorkout: boolean;
  historyCount: number;
  backendAvailable: boolean;
  user: AuthUser | null;
  syncStatus: SyncStatus;
  syncError: string | null;
}

export function DesktopTopBar({
  activeTab,
  lang,
  onSelect,
  hasActiveWorkout,
  historyCount,
  backendAvailable,
  user,
  syncStatus,
  syncError,
}: DesktopTopBarProps) {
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

  const renderStatusPill = () => {
    if (user) {
      if (syncStatus === 'syncing') {
        return {
          icon: <Loader2 className="w-3 h-3 animate-spin hud-emerald" />,
          label: lang === 'en' ? 'SYNCING' : 'СИНК...',
          className: 'hud-subtle hud-text-secondary',
          title: user.email,
        };
      }
      if (syncStatus === 'error') {
        return {
          icon: <CloudAlert className="w-3 h-3 hud-warn-title" />,
          label: lang === 'en' ? 'SYNC ERR' : 'ОШИБКА',
          className: 'hud-warn-box',
          title: syncError || user.email,
        };
      }
      return {
        icon: <Cloud className="w-3 h-3 hud-emerald" />,
        label: lang === 'en' ? 'SYNCED' : 'СИНК',
        className: 'hud-badge-emerald',
        title: `${user.email} (${lang === 'en' ? 'Synced' : 'Синхронизировано'})`,
      };
    }

    if (backendAvailable) {
      return {
        icon: <CloudOff className="w-3 h-3 hud-text-muted" />,
        label: lang === 'en' ? 'GUEST' : 'ГОСТЬ',
        className: 'hud-subtle hud-text-secondary',
        title: lang === 'en' ? 'Guest mode (localStorage)' : 'Гостевой режим (localStorage)',
      };
    }

    return {
      icon: <CloudOff className="w-3 h-3 hud-text-muted" />,
      label: lang === 'en' ? 'LOCAL' : 'ЛОКАЛЬНО',
      className: 'hud-subtle hud-text-muted',
      title: lang === 'en' ? 'Offline local mode' : 'Локальный режим (без сервера)',
    };
  };

  const pill = renderStatusPill();

  return (
    <header className="hidden md:block sticky top-0 z-40 hud-header border-b">
      <div className="max-w-3xl lg:max-w-4xl mx-auto px-6 h-14 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onSelect('workout')}
          className="justify-self-start font-mono text-xs font-bold tracking-[0.22em] uppercase hud-text flex items-center gap-2 shrink-0 hover:opacity-80 transition-opacity"
        >
          <span
            className="w-2 h-2 rounded-sm"
            style={{ backgroundColor: 'var(--accent-emerald)' }}
          />
          IRON HUD
        </button>

        {/* Horizontal Navigation */}
        <nav className="justify-self-center flex items-center gap-1 h-14">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={`relative h-full px-3.5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                  isActive ? 'hud-text font-bold' : 'hud-text-muted hover:hud-text'
                }`}
              >
                <div className="relative flex items-center">
                  <Icon className="w-4 h-4 stroke-[1.75]" />
                  {item.pulse && (
                    <span className="absolute -top-0.5 -right-1 flex h-2 w-2">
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
                </div>
                <span>{item.label}</span>
                {item.badge && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-md hud-subtle font-mono text-[10px] font-bold hud-text-secondary flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
                {isActive && (
                  <span
                    className="absolute bottom-0 inset-x-3 h-[2px]"
                    style={{ backgroundColor: 'var(--text-primary)' }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Mode / Sync Status Badge */}
        <button
          type="button"
          onClick={() => onSelect('settings')}
          title={pill.title}
          className={`justify-self-end h-7 px-2.5 rounded-lg font-mono text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 shrink-0 hover:opacity-85 transition-opacity ${pill.className}`}
        >
          {pill.icon}
          <span>{pill.label}</span>
        </button>
      </div>
    </header>
  );
}
