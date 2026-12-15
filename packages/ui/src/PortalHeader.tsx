'use client';

import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Menu, X, ArrowUpRight, ChevronRight, LogOut } from 'lucide-react';

export interface PortalHeaderNav {
  label: string;
  href: string;
}

export interface PortalHeaderAction {
  icon: ReactNode;
  href?: string;
  onClick?: () => void;
  label: string;
  badge?: number;
  showLabel?: boolean;
}

export interface PortalHeaderDropdownItem {
  label?: string;
  href?: string;
  onClick?: () => void;
  icon?: ReactNode;
  external?: boolean;
  divider?: boolean;
  destructive?: boolean;
}

export interface PortalHeaderProps {
  /** Portal name shown below logo, e.g. "Marketplace", "Academy" */
  portalName?: string;
  /** Navigation items for desktop center nav */
  navItems?: PortalHeaderNav[];
  /** Action icons on the right (search, bell, cart, etc.) */
  actions?: PortalHeaderAction[];
  /** User avatar initial or image URL */
  userAvatar?: string;
  /** User display name */
  userName?: string;
  /** Dropdown items shown when user clicks account icon */
  dropdownItems?: PortalHeaderDropdownItem[];
  /** Called when user clicks logo */
  onLogoClick?: () => void;
  /** Additional content rendered inside the header (e.g. tabs below nav) */
  children?: ReactNode;
  /** Whether the header should have scroll shadow */
  sticky?: boolean;
  /** Active nav item label (for underline highlight) */
  activeNav?: string;
}

export function PortalHeader({
  portalName,
  navItems = [],
  actions = [],
  userAvatar,
  userName,
  dropdownItems = [],
  onLogoClick,
  children,
  sticky = true,
  activeNav,
}: PortalHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sticky) return;
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [sticky]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isActive = (href: string) => {
    if (!activeNav) return false;
    return activeNav === href;
  };

  return (
    <header
      className={`bhn-portal-header ${sticky ? 'sticky top-0 z-40' : 'relative z-40'} border-b backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-300 ${
        scrolled ? 'shadow-[var(--bhn-shadow-sm)]' : ''
      }`}
      style={{ borderColor: scrolled ? 'var(--bhn-border-strong)' : 'var(--bhn-border)', background: scrolled ? 'color-mix(in srgb, var(--bhn-surface) 96%, transparent)' : 'color-mix(in srgb, var(--bhn-surface) 92%, transparent)' }}
    >
      {/* Main row */}
      <div className="mx-auto flex min-h-[72px] max-w-[1520px] items-center justify-between gap-4 px-5 py-2.5 sm:px-7 lg:px-10">
        {/* Logo */}
        <button
          type="button"
          onClick={onLogoClick}
          className="flex shrink-0 items-center gap-3 rounded-xl outline-none ring-offset-2 transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-[var(--bhn-brand-600)]"
        >
          <img src="/Group1.png" alt="Bandhan Events Hub" width={433} height={96} className="h-10 w-auto rounded-lg px-2.5 py-1.5" style={{ background: '#2A1C16' }} />
          {portalName && (
            <span className="hidden border-l border-[var(--bhn-border)] pl-3 text-[11px] font-bold uppercase tracking-[0.13em] text-[var(--bhn-text-muted)] sm:inline">
              {portalName}
            </span>
          )}
        </button>

        {/* Desktop nav */}
        {navItems.length > 0 && (
          <nav aria-label="Primary navigation" className="portal-header-desktop-nav">
            <ul className="flex items-center gap-2">
              {navItems.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className="relative flex min-h-11 items-center rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--bhn-brand-50)]"
                    style={{
                      color: isActive(item.href) ? 'var(--bhn-brand-700)' : 'var(--bhn-text-muted)',
                      fontWeight: isActive(item.href) ? 600 : 500,
                    }}
                  >
                    {item.label}
                    {isActive(item.href) && (
                      <span
                        className="absolute inset-x-3 -bottom-px h-0.5 rounded-full"
                        style={{ background: 'var(--bhn-brand-600)' }}
                      />
                    )}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {/* Right actions */}
        <div className="flex items-center gap-1 sm:gap-2">
          {actions.map((action) => (
            <a
              key={action.label}
              href={action.href}
              onClick={(e) => {
                if (action.onClick) {
                  e.preventDefault();
                  action.onClick();
                }
              }}
              aria-label={action.label}
              className={`relative flex items-center justify-center rounded-full transition-colors hover:bg-[var(--bhn-brand-50)] hover:text-[var(--bhn-brand-700)] ${action.showLabel ? 'h-11 w-11 px-0 sm:w-auto sm:gap-2 sm:px-3.5 sm:text-sm sm:font-semibold' : 'h-11 w-11'}`}
              style={{ color: 'var(--bhn-text-muted)' }}
              target={action.href?.startsWith('http') ? '_blank' : undefined}
              rel={action.href?.startsWith('http') ? 'noopener noreferrer' : undefined}
            >
              <span aria-hidden="true">{action.icon}</span>
              {action.showLabel && <span className="hidden sm:inline">{action.label}</span>}
              {action.badge != null && action.badge > 0 && (
                <span
                  className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                  style={{ background: 'var(--bhn-brand-600)' }}
                >
                  {action.badge > 99 ? '99+' : action.badge}
                </span>
              )}
            </a>
          ))}

          {/* User dropdown */}
          {dropdownItems.length > 0 && (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((o) => !o)}
                aria-label="Account"
                aria-expanded={dropdownOpen}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border transition-colors hover:bg-[var(--bhn-surface-2)]"
                style={{
                  borderColor: dropdownOpen ? 'var(--bhn-brand-400)' : 'var(--bhn-border-strong)',
                  background: dropdownOpen ? 'var(--bhn-brand-50)' : 'var(--bhn-surface)',
                  color: dropdownOpen ? 'var(--bhn-brand-600)' : 'var(--bhn-text-muted)',
                }}
              >
                {userAvatar ? (
                  <img src={userAvatar} alt={userName || 'User'} width={36} height={36} className="h-9 w-9 rounded-full object-cover" />
                ) : (
                  <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white" style={{ background: 'var(--bhn-brand-700)' }}>{userName?.charAt(0)?.toUpperCase() || 'U'}</span>
                )}
              </button>

              {dropdownOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setDropdownOpen(false)} />
                  <div
                    className="absolute right-0 z-30 mt-3 w-80 overflow-hidden rounded-2xl border p-2 shadow-2xl"
                    style={{ background: 'var(--bhn-surface)', borderColor: 'var(--bhn-border)' }}
                  >
                    {userName && (
                      <div className="mb-2 flex items-center gap-3 rounded-xl px-3 py-3" style={{ background: 'var(--bhn-brand-50)' }}>
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white" style={{ background: 'var(--bhn-brand-700)' }}>
                          {userName.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[var(--bhn-text)]">{userName}</p>
                          <p className="mt-0.5 text-[11px] font-medium text-[var(--bhn-text-muted)]">Signed in to {portalName || 'Bandhan'}</p>
                        </div>
                      </div>
                    )}
                    {(() => {
                      let dividerIndex = 0;
                      return dropdownItems.map((item, i) => {
                      if (item.divider) {
                        dividerIndex += 1;
                        return <div key={i} className="mb-1 mt-2 border-t px-2 pt-2" style={{ borderColor: 'var(--bhn-border)' }}><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--bhn-text-muted)]">{dividerIndex === 1 ? 'Explore other portals' : 'Session'}</p></div>;
                      }
                      const content = (
                        <span className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${item.destructive ? 'text-red-600 hover:bg-red-50' : 'hover:bg-[var(--bhn-surface-2)]'}`} style={{ color: item.destructive ? undefined : 'var(--bhn-text-muted)' }}>
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: item.destructive ? 'rgb(254 242 242)' : 'var(--bhn-surface-2)', color: item.destructive ? 'rgb(220 38 38)' : 'var(--bhn-brand-700)' }}>
                            {item.icon || (item.destructive ? <LogOut size={15} /> : item.external ? <ArrowUpRight size={15} /> : <ChevronRight size={15} />)}
                          </span>
                          <span className="flex-1">{item.label}</span>
                          {item.external && <ArrowUpRight size={14} className="opacity-50" />}
                        </span>
                      );
                      return item.href ? (
                        <a
                          key={i}
                          href={item.href}
                          onClick={() => setDropdownOpen(false)}
                          target={item.external ? '_blank' : undefined}
                          rel={item.external ? 'noopener noreferrer' : undefined}
                        >
                          {content}
                        </a>
                      ) : (
                        <button key={i} type="button" onClick={() => { item.onClick?.(); setDropdownOpen(false); }} className="w-full text-left">
                          {content}
                        </button>
                      );
                    })})()}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Mobile hamburger */}
          {navItems.length > 0 && (
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-expanded={mobileOpen}
              className="portal-header-mobile-toggle h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[var(--bhn-border)] transition hover:bg-[var(--bhn-brand-50)]"
              style={{ color: 'var(--bhn-brand-600)' }}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              <span aria-hidden="true">{mobileOpen ? <X size={20} /> : <Menu size={20} />}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && navItems.length > 0 && (
        <nav aria-label="Primary navigation" className="portal-header-mobile-drawer border-t shadow-[0_14px_30px_rgba(74,42,26,0.08)]" style={{ borderColor: 'var(--bhn-border)', background: 'var(--bhn-surface)' }}>
          <ul className="max-h-[70vh] overflow-y-auto px-4 py-4">
            {navItems.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-xl px-4 py-3.5 text-base font-semibold"
                  style={{
                    color: isActive(item.href) ? 'var(--bhn-brand-700)' : 'var(--bhn-text)',
                    background: isActive(item.href) ? 'var(--bhn-surface)' : 'transparent',
                  }}
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {/* Extra content (tabs, etc.) */}
      {children && (
        <div className="border-t" style={{ borderColor: 'var(--bhn-border)' }}>
          {children}
        </div>
      )}
    </header>
  );
}
