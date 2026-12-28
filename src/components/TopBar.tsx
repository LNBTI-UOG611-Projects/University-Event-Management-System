import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth, getRoleHomeRoute } from '../context/AuthContext';
import { useDatabaseStatus } from '../context/DatabaseStatusContext';
import { useTopBarTimeline } from '../context/TopBarTimelineContext';
import { resolveRouteMeta } from '../utils/topBarRouteMeta';
import { NotificationItem } from '../types';
import { DatabaseStatusBadge } from './DatabaseStatusBadge';
import { MenuToggleIcon } from './MenuToggleIcon';
import { TopBarTicker, TopBarTickerItem } from './TopBarTicker';
import { TopBarNotificationMenu } from './TopBarNotificationMenu';

interface TopBarProps {
  onMenuClick?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onMenuClick }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { role } = useAuth();
  const { status: dbStatus } = useDatabaseStatus();
  const showDbBadge = role !== 'student' || dbStatus === 'offline';
  const {
    notifications,
    unreadCount,
    isRoundActive,
    setBrandPaused,
    markNotificationRead,
    markAllNotificationsRead,
    dismissLiveNotice,
  } = useTopBarTimeline();

  const [notifOpen, setNotifOpen] = useState(false);
  const [brandHovered, setBrandHovered] = useState(false);

  const meta = useMemo(() => resolveRouteMeta(location.pathname), [location.pathname]);

  // Pause resting-brand timegap while hovering brand or viewing inbox (never interrupts active rounds)
  useEffect(() => {
    setBrandPaused(brandHovered || notifOpen);
  }, [brandHovered, notifOpen, setBrandPaused]);

  // Ensure pause never stays stuck if this TopBar unmounts during route transition
  useEffect(() => {
    return () => setBrandPaused(false);
  }, [setBrandPaused]);

  useEffect(() => {
    setNotifOpen(false);
  }, [location.pathname]);

  // Optimistic click handlers: close/navigate instantaneously while persistence runs in background
  const handleOpenNotifItem = useCallback(
    (item: NotificationItem) => {
      if (!item.read) {
        markNotificationRead(item.id);
      }
      setNotifOpen(false);
      navigate(item.link || '/notifications');
    },
    [markNotificationRead, navigate]
  );

  const handleSelectTickerItem = useCallback(
    (item: TopBarTickerItem) => {
      if (item.id.startsWith('live-')) {
        dismissLiveNotice();
      }
      if (item.notificationId) {
        markNotificationRead(item.notificationId);
      }
      if (item.to) {
        navigate(item.to);
      }
    },
    [dismissLiveNotice, markNotificationRead, navigate]
  );

  return (
    <header className="h-16 bg-light-surface-container-lowest/95 backdrop-blur-xs border-b border-light-outline-variant pl-md md:pl-lg pr-sm flex items-center justify-between gap-sm sticky top-0 z-20">
      {/* Left: Mobile Drawer Button & Route Contextual Action */}
      <div className="relative z-20 flex items-center gap-xs sm:gap-sm min-w-0">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-light-on-surface cursor-pointer shrink-0"
          >
            <MenuToggleIcon />
          </button>
        )}

        {meta.quickAction && (
          <Link
            to={meta.quickAction.to}
            tabIndex={isRoundActive ? -1 : 0}
            aria-hidden={isRoundActive}
            className={`hidden lg:inline-flex items-center gap-xs px-sm py-1.5 rounded-md font-label text-label-sm font-semibold no-underline transition-all duration-300 whitespace-nowrap ${
              meta.quickAction.primary
                ? 'bg-light-primary text-light-on-primary hover:bg-light-primary-container shadow-xs'
                : 'bg-light-surface-container-low text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container'
            } ${isRoundActive ? 'opacity-0 scale-95 pointer-events-none' : 'opacity-100 scale-100'}`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {meta.quickAction.icon}
            </span>
            <span>{meta.quickAction.label}</span>
          </Link>
        )}
      </div>

      {/* Center: Mathematically centered LNBTI Logo + App Name, morphing smoothly into Navigation Details on hover */}
      <div
        aria-hidden={isRoundActive}
        className={`pointer-events-none absolute inset-0 flex items-center justify-center px-14 md:px-24 transition-all duration-300 ease-out z-10 ${
          isRoundActive ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
        }`}
      >
        <div
          onMouseEnter={() => setBrandHovered(true)}
          onMouseLeave={() => setBrandHovered(false)}
          onFocusCapture={() => setBrandHovered(true)}
          onBlurCapture={() => setBrandHovered(false)}
          className={`group relative flex items-center justify-center h-11 min-w-[200px] sm:min-w-[290px] md:min-w-[380px] max-w-[460px] px-md rounded-full border border-transparent hover:border-light-outline-variant hover:bg-light-surface-container-low focus-within:border-light-outline-variant focus-within:bg-light-surface-container-low transition-all duration-300 ease-out overflow-hidden ${
            isRoundActive ? 'pointer-events-none' : 'pointer-events-auto'
          }`}
          aria-label={`CampusPulse LNBTI — ${meta.section}: ${meta.title}`}
        >
          {/* Resting State: Horizontal LNBTI Logo + CampusPulse Text */}
          <Link
            to={getRoleHomeRoute(role)}
            tabIndex={isRoundActive ? -1 : 0}
            className="flex items-center justify-center gap-sm no-underline whitespace-nowrap transition-all duration-300 ease-out group-hover:-translate-y-8 group-hover:opacity-0 group-hover:scale-95 group-focus-within:-translate-y-8 group-focus-within:opacity-0 group-focus-within:scale-95"
            aria-label="CampusPulse Home"
          >
            <div className="w-8 h-8 rounded bg-white border border-light-outline-variant p-0.5 flex items-center justify-center shrink-0 shadow-xs">
              <img src="/lnbti-emblem.png" alt="LNBTI Emblem" className="w-full h-full object-contain" />
            </div>
            <span className="font-headline text-title-md font-bold text-light-on-surface tracking-tight">
              CampusPulse
            </span>
            <span className="text-[10px] font-bold text-white bg-light-primary px-1.5 py-0.5 rounded tracking-wide leading-none">
              LNBTI
            </span>
            <span className="hidden md:inline text-light-outline-variant" aria-hidden="true">
              ·
            </span>
            <span className="hidden md:inline font-label text-label-sm text-light-on-surface-variant font-medium">
              Club &amp; Event Portal
            </span>
          </Link>

          {/* Hover / Focus State: Dynamic Navigation Details */}
          <div
            key={location.pathname}
            className="absolute inset-0 flex items-center justify-center gap-sm px-md whitespace-nowrap translate-y-8 opacity-0 scale-95 transition-all duration-300 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-hover:scale-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-focus-within:scale-100 pointer-events-none group-hover:pointer-events-auto group-focus-within:pointer-events-auto"
          >
            <span
              className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-light-secondary-container text-light-on-secondary-container shrink-0"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[17px]">{meta.icon}</span>
            </span>
            <div className="flex flex-col min-w-0 text-left">
              <div className="flex items-center gap-1 min-w-0">
                {meta.sectionTo ? (
                  <Link
                    to={meta.sectionTo}
                    tabIndex={isRoundActive ? -1 : 0}
                    className="font-label text-[11px] text-light-on-surface-variant hover:text-light-primary no-underline truncate"
                  >
                    {meta.section}
                  </Link>
                ) : (
                  <span className="font-label text-[11px] text-light-on-surface-variant truncate">
                    {meta.section}
                  </span>
                )}
                <span className="text-[11px] text-light-outline" aria-hidden="true">
                  ›
                </span>
                <span className="font-title text-label-md font-semibold text-light-on-surface truncate">
                  {meta.title}
                </span>
              </div>
              <span className="hidden sm:block font-body text-[11px] text-light-on-surface-variant truncate max-w-[300px]">
                {meta.subtitle}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Persistent Full-Bar Sequential Notification & Details Round */}
      <TopBarTicker onSelect={handleSelectTickerItem} />

      {/* Far Right Edge: Notifications Menu & Edge-Aligned Live DB Dot */}
      <div className="relative z-20 flex items-center gap-xs sm:gap-sm shrink-0">
        <TopBarNotificationMenu
          open={notifOpen}
          onOpenChange={setNotifOpen}
          notifications={notifications}
          unreadCount={unreadCount}
          onOpenItem={handleOpenNotifItem}
          onMarkAllRead={markAllNotificationsRead}
        />
        {showDbBadge && (
          <div className="flex items-center pl-xs">
            <DatabaseStatusBadge />
          </div>
        )}
      </div>
    </header>
  );
};

export default TopBar;
