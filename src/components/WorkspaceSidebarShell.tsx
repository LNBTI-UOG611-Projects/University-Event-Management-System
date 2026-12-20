import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useSidebarCollapse } from './ResponsiveShell';
import { useAuth, UserRole, getRoleHomeRoute } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { MenuToggleIcon } from './MenuToggleIcon';

export interface SidebarNavItem {
  label: string;
  to: string;
  icon: string;
  exact?: boolean;
  badge?: number;
}

const SEEN_BADGES_STORAGE_KEY = 'campuspulse_seen_nav_badges_v1';

function loadSeenBadges(): Record<string, number> {
  try {
    const raw = sessionStorage.getItem(SEEN_BADGES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveSeenBadges(map: Record<string, number>): void {
  try {
    sessionStorage.setItem(SEEN_BADGES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage restrictions
  }
}

function isNavItemActivePath(pathname: string, item: SidebarNavItem): boolean {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const cleanTo = item.to.replace(/\/+$/, '') || '/';
  if (item.exact) return cleanPath === cleanTo;
  return cleanPath === cleanTo || cleanPath.startsWith(`${cleanTo}/`);
}

const WORKSPACE_ROLE_LABELS: Record<UserRole, string> = {
  student: 'Student Workspace',
  organizer: 'Club Organizer',
  committee: 'Club Committee (Advisory)',
  coordinator: 'Lecturer Coordinator',
  authority: 'University Authority',
  verification: 'External Verification',
  admin: 'Central Administrator',
};

interface WorkspaceSidebarShellProps {
  workspaceLabel: string;
  ariaLabel: string;
  navAriaLabel: string;
  navItems: SidebarNavItem[];
  footerTitle: string;
  footerCode: string;
  brandTo?: string;
}

export const WorkspaceSidebarShell: React.FC<WorkspaceSidebarShellProps> = ({
  workspaceLabel,
  ariaLabel,
  navAriaLabel,
  navItems,
  footerTitle,
  footerCode,
  brandTo,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, role, signOut, switchRole } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { collapsed, toggleCollapsed, isMobileDrawer } = useSidebarCollapse();
  const isCollapsed = collapsed && !isMobileDrawer;
  const [seenBadges, setSeenBadges] = useState<Record<string, number>>(() => loadSeenBadges());

  const badgeStorageKey = (itemTo: string) => `${user?.id || 'anon'}:${role}:${itemTo}`;

  // Dismiss menu badges once the user visits/reviews that section, and clamp down
  // when counts fall so newly arriving items later re-trigger the badge cleanly.
  useEffect(() => {
    if (!user?.id) return;
    setSeenBadges((prev) => {
      let changed = false;
      const next = { ...prev };

      for (const item of navItems) {
        // Ignore items without a loaded numeric badge so remounting before async fetch completes never clamps seen state
        if (typeof item.badge !== 'number') continue;
        const count = item.badge > 0 ? item.badge : 0;
        const key = `${user.id}:${role}:${item.to}`;
        const currentSeen = next[key];

        if (isNavItemActivePath(location.pathname, item)) {
          if (count > 0 && (currentSeen === undefined || count > currentSeen)) {
            next[key] = count;
            changed = true;
          } else if (count === 0 && currentSeen !== undefined && currentSeen > 0) {
            next[key] = 0;
            changed = true;
          }
        } else if (currentSeen !== undefined && count < currentSeen) {
          next[key] = count;
          changed = true;
        }
      }

      if (changed) {
        saveSeenBadges(next);
        return next;
      }
      return prev;
    });
  }, [location.pathname, navItems, user?.id, role]);

  const isStaffWorkspace =
    location.pathname.startsWith('/authority') ||
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/coordinator') ||
    location.pathname.startsWith('/verification');

  const availableRoles: UserRole[] = user?.available_roles || [role];
  const canSwitchWorkspace = availableRoles.length > 1;

  const handleWorkspaceChange = (nextRole: UserRole) => {
    if (switchRole(nextRole)) {
      navigate(getRoleHomeRoute(nextRole));
    }
  };

  const handleCycleWorkspace = () => {
    if (!canSwitchWorkspace) return;
    const idx = availableRoles.indexOf(role);
    const next = availableRoles[(idx + 1) % availableRoles.length];
    handleWorkspaceChange(next);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const userInitials = user?.avatar_initials || 'CP';
  const userName = user?.name || 'Campus User';
  const userSubtitle =
    role === 'organizer' || role === 'committee'
      ? user?.club_name || footerTitle
      : footerCode || footerTitle;

  const workspaceHeading = (
    <div
      className={`flex flex-col min-w-0 pr-sm transition-opacity duration-200 whitespace-nowrap overflow-hidden ${
        isCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <span className="font-headline text-title-sm text-light-on-surface font-bold tracking-tight truncate">
        {workspaceLabel}
      </span>
      <span className="font-label text-[11px] text-light-on-surface-variant truncate">
        {footerTitle}
      </span>
    </div>
  );

  return (
    <aside
      className={`${
        isCollapsed ? 'w-[73px]' : 'w-64'
      } shrink-0 h-full bg-light-surface-container-lowest border-r border-light-outline-variant flex flex-col justify-between transition-[width] duration-200 ease-in-out select-none overflow-x-hidden`}
      aria-label={ariaLabel}
    >
      {/* Top Section: Pixel-locked 64px header (matches TopBar) + Navigation */}
      <div className="flex flex-col flex-1 min-h-0">
        {/* Header Row — exact 64px height, menu icon permanently locked at left (x = 12px..60px) */}
        <div className="h-16 px-3 border-b border-light-outline-variant flex items-center shrink-0 overflow-hidden">
          {!isMobileDrawer ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!isCollapsed}
              className="w-12 h-10 rounded-lg inline-flex items-center justify-center shrink-0 border-0 bg-transparent text-light-on-surface hover:bg-light-surface-container-low transition-colors cursor-pointer"
            >
              <MenuToggleIcon />
            </button>
          ) : (
            <div className="w-12 h-10 inline-flex items-center justify-center shrink-0 text-light-on-surface">
              <MenuToggleIcon />
            </div>
          )}

          {brandTo ? (
            <NavLink
              to={brandTo}
              tabIndex={isCollapsed ? -1 : 0}
              aria-hidden={isCollapsed}
              className="no-underline min-w-0 flex-1 overflow-hidden"
            >
              {workspaceHeading}
            </NavLink>
          ) : (
            <div className="min-w-0 flex-1 overflow-hidden" aria-hidden={isCollapsed}>
              {workspaceHeading}
            </div>
          )}
        </div>

        {/* Navigation List — every icon locked inside fixed w-12 column so 0px shift on toggle */}
        <nav
          aria-label={navAriaLabel}
          className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 flex flex-col gap-1"
        >
          {navItems.map((item) => {
            const rawBadge = typeof item.badge === 'number' && item.badge > 0 ? item.badge : 0;
            const seenCount = seenBadges[badgeStorageKey(item.to)] ?? 0;
            const visibleBadge = isNavItemActivePath(location.pathname, item)
              ? 0
              : Math.max(0, rawBadge - seenCount);

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                title={isCollapsed ? item.label : undefined}
                aria-label={item.label}
                className={({ isActive }) =>
                  `relative flex items-center h-11 rounded-lg transition-colors duration-state-change no-underline overflow-hidden shrink-0 ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary font-semibold shadow-sm'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Fixed 48px icon slot — identical X and Y position in collapsed & expanded states */}
                    <span className="relative w-12 h-11 inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        {item.icon}
                      </span>
                      {isCollapsed && visibleBadge > 0 && (
                        <span
                          role="status"
                          aria-label={`${visibleBadge} pending in ${item.label}`}
                          className="absolute top-1.5 right-1.5 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-light-secondary text-light-on-secondary text-[10px] font-mono font-bold tabular-nums ring-2 ring-light-surface-container-lowest"
                        >
                          {visibleBadge > 9 ? '9+' : visibleBadge}
                        </span>
                      )}
                    </span>

                    {/* Label + Badge fade smoothly without shifting the icon */}
                    <span
                      className={`flex items-center justify-between gap-sm flex-1 min-w-0 pr-3 transition-opacity duration-200 whitespace-nowrap ${
                        isCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
                      }`}
                    >
                      <span className="font-label text-label-lg truncate">{item.label}</span>
                      {visibleBadge > 0 && (
                        <span
                          role="status"
                          className={`inline-flex items-center justify-center min-w-[20px] h-[20px] px-xs rounded-full font-label text-label-sm tabular-nums shrink-0 ${
                            isActive
                              ? 'bg-light-secondary text-light-on-secondary'
                              : 'bg-light-secondary-container text-light-on-secondary-container'
                          }`}
                        >
                          {visibleBadge}
                        </span>
                      )}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Footer Section — identical single-row fixed w-12 icon slots so 0px shift on toggle */}
      <div className="px-3 py-3 border-t border-light-outline-variant bg-light-surface-container-low/40 flex flex-col gap-1 shrink-0 overflow-hidden">
        {/* Authorized Workspace Switcher (when account holds >1 role) */}
        {canSwitchWorkspace && (
          <div className="flex items-center h-10 rounded-lg hover:bg-light-surface-container-low transition-colors overflow-hidden">
            <button
              type="button"
              onClick={handleCycleWorkspace}
              title={`Switch workspace (${WORKSPACE_ROLE_LABELS[role]})`}
              aria-label="Switch workspace"
              className="w-12 h-10 inline-flex items-center justify-center shrink-0 border-0 bg-transparent text-light-primary cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                swap_horiz
              </span>
            </button>
            <div
              className={`flex-1 min-w-0 pr-2 transition-opacity duration-200 ${
                isCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              <label htmlFor="sidebar-workspace-selector" className="sr-only">
                Authorized workspace selector
              </label>
              <select
                id="sidebar-workspace-selector"
                aria-label="Authorized workspace selector"
                tabIndex={isCollapsed ? -1 : 0}
                value={role}
                onChange={(e) => handleWorkspaceChange(e.target.value as UserRole)}
                className="w-full bg-transparent border-0 p-0 font-label text-label-sm font-semibold text-light-on-surface focus:ring-0 cursor-pointer outline-none truncate"
              >
                {availableRoles.map((r) => (
                  <option key={r} value={r}>
                    {WORKSPACE_ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* User Identity Row */}
        <button
          type="button"
          onClick={() => (!isStaffWorkspace ? navigate('/my-profile') : null)}
          title={isCollapsed ? `${userName} · ${userSubtitle}` : !isStaffWorkspace ? 'Open Profile & Settings' : undefined}
          className={`flex items-center h-11 rounded-lg bg-transparent border-0 p-0 text-left overflow-hidden transition-colors ${
            !isStaffWorkspace ? 'cursor-pointer hover:bg-light-surface-container-low' : 'cursor-default'
          }`}
        >
          <span className="w-12 h-11 inline-flex items-center justify-center shrink-0">
            <span className="w-8 h-8 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center font-label text-label-sm font-bold shadow-xs">
              {userInitials}
            </span>
          </span>
          <span
            className={`flex flex-col min-w-0 flex-1 pr-2 transition-opacity duration-200 whitespace-nowrap ${
              isCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            <span className="font-label text-label-md text-light-on-surface font-semibold truncate">
              {userName}
            </span>
            <span className="font-mono text-[11px] text-light-on-surface-variant truncate">
              {userSubtitle}
            </span>
          </span>
        </button>

        {/* Theme Toggle Row */}
        <button
          type="button"
          onClick={toggleTheme}
          title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          className="flex items-center h-10 rounded-lg border-0 bg-transparent p-0 text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low transition-colors cursor-pointer overflow-hidden"
        >
          <span className="w-12 h-10 inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </span>
          <span
            className={`font-label text-label-md font-medium whitespace-nowrap transition-opacity duration-200 ${
              isCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            {isDark ? 'Light Mode' : 'Dark Mode'}
          </span>
        </button>

        {/* Sign Out Row */}
        <button
          type="button"
          onClick={handleSignOut}
          title="Sign out of CampusPulse"
          aria-label="Sign out"
          className="flex items-center h-10 rounded-lg border-0 bg-transparent p-0 text-light-error hover:bg-light-error-container/70 transition-colors cursor-pointer overflow-hidden"
        >
          <span className="w-12 h-10 inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              logout
            </span>
          </span>
          <span
            className={`font-label text-label-md font-medium whitespace-nowrap transition-opacity duration-200 ${
              isCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            Sign Out
          </span>
        </button>
      </div>
    </aside>
  );
};

export default WorkspaceSidebarShell;
