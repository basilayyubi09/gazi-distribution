import React, { useEffect, useState } from 'react';
import { ListChecks, LogOut, Map as MapIcon, MoreHorizontal, Package, Store, Users, X } from 'lucide-react';
import type { UserAccount } from '../types';
import { InstallAppButton } from './InstallAppWidget';

export type Section = 'today' | 'map' | 'distributors' | 'orders' | 'team';

const SECTIONS: Array<{ key: Section; label: string; icon: typeof MapIcon }> = [
  { key: 'today', label: 'Today', icon: ListChecks },
  { key: 'map', label: 'Map', icon: MapIcon },
  { key: 'distributors', label: 'Distributors', icon: Store },
  { key: 'orders', label: 'Orders', icon: Package },
  { key: 'team', label: 'Team', icon: Users },
];

export const roleLabel = (role: UserAccount['role']): string =>
  role === 'telecaller' ? 'Telecaller (view only)' : role === 'super_admin' ? 'Super admin' : 'Admin';

interface NavProps {
  section: Section;
  onChange: (section: Section) => void;
}

/** Five sections across the top, for screens of 1024px and wider */
export const TopNav: React.FC<NavProps> = ({ section, onChange }) => (
  <nav aria-label="Main" className="hidden lg:flex items-stretch gap-1 -my-2 text-sm">
    {SECTIONS.map(({ key, label }) => (
      <button
        key={key}
        type="button"
        data-section={key}
        aria-current={section === key ? 'page' : undefined}
        onClick={() => onChange(key)}
        className={`h-[52px] px-3 border-b-2 cursor-pointer transition ${
          section === key ? 'border-brand font-semibold text-ink' : 'border-transparent text-muted hover:text-ink'
        }`}
      >
        {label}
      </button>
    ))}
  </nav>
);

/** Bar at the bottom of phones and tablets. The less used sections are under More. */
export const BottomNav: React.FC<NavProps & { user: UserAccount; onSignOut: () => void }> = ({
  section,
  onChange,
  user,
  onSignOut,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMoreOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const go = (key: Section) => {
    setMoreOpen(false);
    onChange(key);
  };
  const main = SECTIONS.filter((s) => s.key === 'today' || s.key === 'map' || s.key === 'orders');
  const more = SECTIONS.filter((s) => s.key === 'distributors' || s.key === 'team');
  const inMore = more.some((s) => s.key === section);
  const item = 'flex-1 flex flex-col items-center justify-center gap-1 text-xs cursor-pointer';

  return (
    <div className="lg:hidden">
      {moreOpen && (
        <div className="fixed inset-0 z-40 bg-ink/40" onClick={() => setMoreOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More"
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-[var(--bar)] max-h-[80vh] overflow-y-auto bg-white border-t border-line px-4 pb-4 sm:max-w-md sm:left-auto sm:border-l"
          >
            <div className="flex items-center justify-between gap-4 py-4 border-b border-line">
              <div className="min-w-0">
                <div className="text-base font-semibold text-ink truncate">{user.name}</div>
                <div className="text-xs text-muted">{roleLabel(user.role)}</div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setMoreOpen(false)}
                className="p-3 -mr-2 rounded-md text-muted hover:bg-ground cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="divide-y divide-line border-b border-line">
              {more.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  data-section={key}
                  aria-current={section === key ? 'page' : undefined}
                  onClick={() => go(key)}
                  className={`w-full min-h-14 flex items-center gap-4 text-base text-left cursor-pointer ${
                    section === key ? 'font-semibold text-brand' : 'text-ink'
                  }`}
                >
                  <Icon className="w-5 h-5" /> {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-4 text-xs">
              <InstallAppButton />
              <button
                type="button"
                onClick={onSignOut}
                className="px-3 py-2.5 rounded-md border border-control text-ink font-semibold flex items-center gap-2 cursor-pointer hover:bg-ground"
              >
                <LogOut className="w-4 h-4" /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 h-[var(--bar)] pb-[env(safe-area-inset-bottom)] flex bg-white border-t border-line"
      >
        {main.map(({ key, label, icon: Icon }) => {
          const on = section === key && !moreOpen;
          return (
            <button
              key={key}
              type="button"
              data-section={key}
              aria-current={section === key ? 'page' : undefined}
              onClick={() => go(key)}
              className={`${item} ${on ? 'text-brand font-semibold' : 'text-muted'}`}
            >
              <Icon className="w-5 h-5" /> {label}
            </button>
          );
        })}
        <button
          type="button"
          data-section="more"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((o) => !o)}
          className={`${item} ${moreOpen || inMore ? 'text-brand font-semibold' : 'text-muted'}`}
        >
          <MoreHorizontal className="w-5 h-5" /> {inMore && !moreOpen ? SECTIONS.find((s) => s.key === section)?.label : 'More'}
        </button>
      </nav>
    </div>
  );
};
