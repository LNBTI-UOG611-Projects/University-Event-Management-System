import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { NotificationItem } from '../types';

interface TopBarNotificationMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notifications: NotificationItem[];
  unreadCount: number;
  onOpenItem: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
}

const NOTIF_ICON_COLORS: Record<NotificationItem['type'], string> = {
  error: 'text-light-error',
  warning: 'text-warning',
  success: 'text-success',
  info: 'text-light-primary',
  secondary: 'text-light-secondary',
};

export const TopBarNotificationMenu: React.FC<TopBarNotificationMenuProps> = ({
  open,
  onOpenChange,
  notifications,
  unreadCount,
  onOpenItem,
  onMarkAllRead,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onOpenChange(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open, onOpenChange]);

  return (
    <div className="relative" ref={popoverRef}>
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-label={unreadCount > 0 ? `Open notifications (${unreadCount} unread)` : 'Open notifications'}
        aria-expanded={open}
        className={`relative inline-flex items-center justify-center w-[38px] h-[38px] rounded-md border transition-colors duration-state-change cursor-pointer ${
          open
            ? 'bg-light-secondary-container text-light-on-secondary-container border-light-secondary'
            : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
        }`}
      >
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          {unreadCount > 0 ? 'notifications_active' : 'notifications'}
        </span>
        {unreadCount > 0 && (
          <span
            role="status"
            aria-label={`${unreadCount} unread notifications`}
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-light-error text-white text-[10px] font-mono font-bold flex items-center justify-center ring-2 ring-light-surface-container-lowest tabular-nums"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Recent notifications"
          className="absolute right-0 mt-sm w-[340px] max-w-[92vw] bg-light-surface-container-lowest border border-light-outline-variant rounded-lg shadow-xl overflow-hidden z-50 animate-fade-in"
        >
          <div className="px-md py-sm border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-sm">
            <div className="flex items-center gap-xs">
              <span className="font-title text-label-lg font-semibold text-light-on-surface">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-light-error text-white text-[10px] font-mono font-bold">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="font-label text-label-sm text-light-primary hover:underline bg-transparent border-0 cursor-pointer p-0"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[320px] overflow-y-auto divide-y divide-light-outline-variant">
            {notifications.length === 0 ? (
              <div className="p-lg text-center flex flex-col items-center gap-xs text-light-on-surface-variant">
                <span className="material-symbols-outlined text-[28px] opacity-60">notifications_none</span>
                <span className="font-body text-body-sm">You’re all caught up.</span>
              </div>
            ) : (
              notifications.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenItem(item)}
                  className={`w-full text-left px-md py-sm flex items-start gap-sm border-0 cursor-pointer transition-colors ${
                    item.read
                      ? 'bg-light-surface-container-lowest hover:bg-light-surface-container-low'
                      : 'bg-light-surface-container-low hover:bg-light-surface-container'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[18px] mt-0.5 shrink-0 ${
                      NOTIF_ICON_COLORS[item.type] || 'text-light-primary'
                    }`}
                    aria-hidden="true"
                  >
                    {item.icon || 'notifications'}
                  </span>
                  <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-xs">
                      <span className="font-label text-label-md font-semibold text-light-on-surface truncate">
                        {item.title}
                      </span>
                      {!item.read && <span className="w-2 h-2 rounded-full bg-light-primary shrink-0" />}
                    </div>
                    <span className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
                      {item.description}
                    </span>
                    <span className="font-mono text-[10px] text-light-outline">{item.timestamp}</span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="px-md py-xs border-t border-light-outline-variant bg-light-surface-container-low text-center">
            <Link
              to="/notifications"
              onClick={() => onOpenChange(false)}
              className="font-label text-label-sm font-semibold text-light-primary hover:underline no-underline"
            >
              Open Full Notification Center →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

export default TopBarNotificationMenu;
