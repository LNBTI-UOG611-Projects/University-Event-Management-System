import { supabase, isSupabaseConfigured } from '../supabaseClient';
import { emitNotice } from '../utils/governance';
import { emitChange, getActiveSubscribedTopics, invalidateCache, DataTopic } from './core';
import type { EventItem, NotificationItem } from '../types';

const RECENT_NOTICE_TTL_MS = 4000;
const FOCUS_REFRESH_THROTTLE_MS = 15000;
const BACKGROUND_SYNC_INTERVAL_MS = 45000;

/**
 * Subscribe to live Supabase Realtime changes across key campus tables plus
 * visibility/focus refresh fallback so newly published events, incoming notifications,
 * and workflow handoffs appear automatically across open tabs/users.
 */
export function subscribeTopBarRealtime(currentUserId?: string): () => void {
  if (typeof window === 'undefined') return () => {};

  const seenNotices = new Map<string, number>();
  const shouldEmit = (key: string): boolean => {
    const now = Date.now();
    for (const [k, ts] of seenNotices.entries()) {
      if (now - ts > RECENT_NOTICE_TTL_MS) seenNotices.delete(k);
    }
    if (seenNotices.has(key)) return false;
    seenNotices.set(key, now);
    return true;
  };

  const notifyTopics = (...topics: DataTopic[]) => {
    invalidateCache(...topics);
    emitChange(...topics);
  };

  let channel: ReturnType<typeof supabase.channel> | null = null;

  if (isSupabaseConfigured && typeof supabase.channel === 'function') {
    try {
      channel = supabase
        .channel(`campuspulse-topbar-live-${currentUserId || 'guest'}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'events' },
          (payload) => {
            notifyTopics('events');
            const ev = payload.new as Partial<EventItem> | undefined;
            if (ev?.id && ev.title && ev.status === 'published') {
              const dedupeKey = `evt:${ev.id}`;
              if (shouldEmit(dedupeKey)) {
                emitNotice({
                  title: `New Event: ${ev.title}`,
                  description: [ev.club_name, ev.start_date, ev.venue].filter(Boolean).join(' · '),
                  type: 'success',
                  icon: 'campaign',
                  link: `/events/${ev.id}`,
                });
              }
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'events' },
          () => notifyTopics('events')
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications' },
          (payload) => {
            notifyTopics('notifications');
            const n = payload.new as Partial<NotificationItem> | undefined;
            if (!n?.title || n.read) return;
            if (n.user_id && currentUserId && n.user_id !== currentUserId) return;
            const dedupeKey = `notif:${n.link || ''}:${n.title}`;
            if (shouldEmit(dedupeKey)) {
              emitNotice({
                title: n.title,
                description: n.description || '',
                type: n.type || 'info',
                icon: n.icon || 'notifications_active',
                link: n.link,
                userId: n.user_id,
              });
            }
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'notifications' },
          () => notifyTopics('notifications')
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'proposals' },
          () => notifyTopics('proposals')
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'external_verifications' },
          () => notifyTopics('proposals')
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'registrations' },
          () => notifyTopics('registrations')
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'refund_requests' },
          () => notifyTopics('finance')
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'club_members' },
          () => notifyTopics('clubs')
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'support_requests' },
          () => notifyTopics('admin')
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'official_clubs' },
          () => notifyTopics('admin')
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'student_roster' },
          () => notifyTopics('admin')
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'system_config' },
          () => notifyTopics('admin')
        )
        .subscribe();
    } catch {
      // Fall back gracefully to visibility/interval sync below
    }
  }

  let lastRefreshAt = Date.now();
  const refreshAllVisible = () => {
    if (document.visibilityState !== 'visible') return;
    const now = Date.now();
    if (now - lastRefreshAt < FOCUS_REFRESH_THROTTLE_MS) return;
    const activeTopics = getActiveSubscribedTopics();
    if (activeTopics.length === 0) return;
    lastRefreshAt = now;
    notifyTopics(...activeTopics);
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') refreshAllVisible();
  };

  window.addEventListener('focus', refreshAllVisible);
  document.addEventListener('visibilitychange', handleVisibility);
  const intervalId = window.setInterval(refreshAllVisible, BACKGROUND_SYNC_INTERVAL_MS);

  return () => {
    window.removeEventListener('focus', refreshAllVisible);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.clearInterval(intervalId);
    if (channel && typeof supabase.removeChannel === 'function') {
      try {
        supabase.removeChannel(channel);
      } catch {
        // ignore channel teardown errors
      }
    }
  };
}
