import React, { useState, useEffect, createContext, useContext } from 'react';
import { useLocation } from 'react-router-dom';
import { TopBar } from './TopBar';
import { useAuth } from '../context/AuthContext';
import { useTopBarTimeline } from '../context/TopBarTimelineContext';

interface SidebarCollapseContextValue {
  collapsed: boolean;
  toggleCollapsed: () => void;
  isMobileDrawer: boolean;
}

const SidebarCollapseContext = createContext<SidebarCollapseContextValue>({
  collapsed: false,
  toggleCollapsed: () => {},
  isMobileDrawer: false,
});

export const useSidebarCollapse = () => useContext(SidebarCollapseContext);

interface ResponsiveShellProps {
  sidebar: React.ReactNode;
  children: React.ReactNode;
  bottomNav?: React.ReactNode;
  footer?: React.ReactNode;
}

const STORAGE_KEY = 'campuspulse_sidebar_collapsed';

export const ResponsiveShell: React.FC<ResponsiveShellProps> = ({
  sidebar,
  children,
  bottomNav,
  footer,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const location = useLocation();
  const { user } = useAuth();
  const { unreadCount, markRouteNotificationsRead } = useTopBarTimeline();

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  // Clear unread notification count automatically when user visits/reviews each section
  useEffect(() => {
    markRouteNotificationsRead(location.pathname);
  }, [location.pathname, user?.id, unreadCount, markRouteNotificationsRead]);

  return (
    <div className="min-h-screen flex bg-light-surface text-light-on-surface font-body antialiased">
      {/* Desktop Sticky Sidebar (supports icon-rail collapse) */}
      <SidebarCollapseContext.Provider value={{ collapsed, toggleCollapsed, isMobileDrawer: false }}>
        <div className="hidden md:flex shrink-0 sticky top-0 h-screen">{sidebar}</div>
      </SidebarCollapseContext.Provider>

      {/* Mobile Slide-Over Drawer (always expanded for readability) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <SidebarCollapseContext.Provider
            value={{ collapsed: false, toggleCollapsed, isMobileDrawer: true }}
          >
            <div
              className="relative z-10 w-64 max-w-[85vw] h-full overflow-y-auto bg-light-surface-container-lowest shadow-2xl"
              onClick={() => setMobileMenuOpen(false)}
            >
              {sidebar}
            </div>
          </SidebarCollapseContext.Provider>
        </div>
      )}

      {/* Main Content Column */}
      <div className={`flex-1 min-w-0 flex flex-col min-h-screen ${bottomNav ? 'pb-16 md:pb-0' : ''}`}>
        <TopBar onMenuClick={() => setMobileMenuOpen(true)} />
        {children}
        {footer}
      </div>

      {bottomNav}
    </div>
  );
};

export default ResponsiveShell;
