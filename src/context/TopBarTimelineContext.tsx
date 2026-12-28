import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { dataService } from '../services/dataService';
import { normalizeSectionRoute, TRACKED_SECTION_PREFIXES } from '../services/core';
import { subscribeTopBarRealtime } from '../services/realtimeSync';
import {
  buildTopBarQueue,
  fetchWorkspaceFeed,
  ROLE_SUBSCRIPTION_TOPICS,
  TopBarTickerItem,
  TopBarTickerTone,
} from '../services/topBarFeedService';
import { subscribeGovernanceNotices, GovernanceNotice } from '../utils/governance';
import type { NotificationItem } from '../types';

export type { TopBarTickerItem, TopBarTickerTone };

const INITIAL_BRAND_TIMEGAP_MS = 5500;
const REPEAT_BRAND_TIMEGAP_MS = 8000;
const SLIDE_DWELL_MS = 3800;
const EXIT_DURATION_MS = 700;
const MAX_ITEMS_PER_ROUND = 6;

interface TopBarTimelineContextValue {
  notifications: NotificationItem[];
  unreadCount: number;
  isRoundActive: boolean;
  activeItem: TopBarTickerItem | null;
  activeSeq: number;
  exitingItem: TopBarTickerItem | null;
  exitingSeq: number;
  slidePaused: boolean;
  dwellMs: number;
  getActiveElapsedMs: () => number;
  getExitingElapsedMs: () => number;
  setSlidePaused: (paused: boolean) => void;
  setBrandPaused: (paused: boolean) => void;
  markNotificationRead: (id: string) => void;
  markRouteNotificationsRead: (pathname: string) => void;
  markAllNotificationsRead: () => void;
  dismissLiveNotice: () => void;
}

const TopBarTimelineContext = createContext<TopBarTimelineContextValue | null>(null);

/**
 * Persistent role-scoped TopBar timeline & optimistic notification provider.
 * Mounted once above <Routes> so navigating between pages within the same role
 * never resets the round, never snaps back to the resting logo, and keeps the
 * bottom timing line continuous to the exact millisecond.
 */
export const TopBarTimelineProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, role } = useAuth();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [liveToast, setLiveToast] = useState<(GovernanceNotice & { uid: string }) | null>(null);
  const [workspaceDetails, setWorkspaceDetails] = useState<TopBarTickerItem[]>([]);

  const [roundItems, setRoundItems] = useState<TopBarTickerItem[] | null>(null);
  const [currentIdx, setCurrentIdx] = useState<number | null>(null);
  const [activeSeq, setActiveSeq] = useState(0);
  const [exiting, setExiting] = useState<{ item: TopBarTickerItem; seq: number } | null>(null);
  const [slidePaused, setSlidePausedState] = useState(false);
  const [brandPaused, setBrandPausedState] = useState(false);

  const seqRef = useRef(0);
  const hasCompletedRoundRef = useRef(false);
  const lastTriggeredLiveUidRef = useRef<string | null>(null);
  const tickerItemsRef = useRef<TopBarTickerItem[]>([]);
  const notificationsRef = useRef<NotificationItem[]>([]);
  const seenEventIdsRef = useRef<Set<string> | null>(null);
  const pendingReadIdsRef = useRef<Set<string>>(new Set());
  const exitTimerRef = useRef<number | undefined>(undefined);

  // Exact millisecond clock refs for seamless CSS animationDelay continuity across route remounts
  const slideAccumulatedMsRef = useRef(0);
  const slideStartedAtRef = useRef<number | null>(null);
  const exitingStartedAtRef = useRef<number | null>(null);

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current !== undefined) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = undefined;
    }
  }, []);

  useEffect(() => clearExitTimer, [clearExitTimer]);

  // Reset timeline ONLY when the signed-in user or active role actually changes
  useEffect(() => {
    clearExitTimer();
    setRoundItems(null);
    setCurrentIdx(null);
    setExiting(null);
    setSlidePausedState(false);
    setBrandPausedState(false);
    hasCompletedRoundRef.current = false;
    slideAccumulatedMsRef.current = 0;
    slideStartedAtRef.current = null;
    exitingStartedAtRef.current = null;
    seenEventIdsRef.current = null;
    pendingReadIdsRef.current.clear();
  }, [role, user?.id, clearExitTimer]);

  // Single persistent Supabase Realtime + focus/visibility sync per authenticated session
  useEffect(() => {
    if (!user?.id) return;
    return subscribeTopBarRealtime(user.id);
  }, [user?.id]);

  // Persistent notifications subscription (overlays in-flight optimistic reads to avoid flicker)
  useEffect(() => {
    if (!user?.id) {
      setNotifications([]);
      return;
    }
    let active = true;
    const loadNotifications = async () => {
      try {
        const items = await dataService.getNotifications(user.id);
        if (!active) return;
        const pending = pendingReadIdsRef.current;
        setNotifications(
          pending.size > 0
            ? items.map((n) => (pending.has(n.id) ? { ...n, read: true } : n))
            : items
        );
      } catch (err) {
        console.warn('TopBar notification load error:', err);
      }
    };
    loadNotifications();
    const unsub = dataService.subscribe(loadNotifications, ['notifications']);
    return () => {
      active = false;
      unsub();
    };
  }, [user?.id]);

  // Ephemeral live notices pushed from same-tab mutations or Supabase Realtime
  useEffect(() => {
    if (!user?.id) {
      setLiveToast(null);
      return;
    }
    let timeoutId: number | undefined;
    const unsub = subscribeGovernanceNotices((notice) => {
      if (notice.userId && notice.userId !== user.id) return;
      setLiveToast({ ...notice, uid: `live-${Date.now()}` });
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => setLiveToast(null), 6000);
    });
    return () => {
      unsub();
      window.clearTimeout(timeoutId);
    };
  }, [user?.id]);

  // Strictly role-scoped actionable workspace details (subscribes only to topics relevant to `role`)
  useEffect(() => {
    if (!user?.id) {
      setWorkspaceDetails([]);
      return;
    }
    let active = true;
    const loadWorkspaceDetails = async () => {
      try {
        const details = await fetchWorkspaceFeed(role, user, seenEventIdsRef);
        if (active) setWorkspaceDetails(details);
      } catch (err) {
        console.warn('TopBar workspace details load error:', err);
      }
    };

    loadWorkspaceDetails();
    const unsub = dataService.subscribe(loadWorkspaceDetails, ROLE_SUBSCRIPTION_TOPICS[role]);
    return () => {
      active = false;
      unsub();
    };
  }, [role, user]);

  const unreadList = useMemo(() => notifications.filter((n) => !n.read), [notifications]);
  const unreadCount = unreadList.length;

  const tickerItems = useMemo(
    () =>
      buildTopBarQueue({
        liveNotice: liveToast,
        unreadNotifications: unreadList,
        workspaceDetails,
      }),
    [liveToast, unreadList, workspaceDetails]
  );

  tickerItemsRef.current = tickerItems;
  notificationsRef.current = notifications;
  const isRoundActive = roundItems !== null && roundItems.length > 0;
  const hasTickerItems = tickerItems.length > 0;

  const startRound = useCallback(
    (snapshot: TopBarTickerItem[]) => {
      if (snapshot.length === 0) return;
      clearExitTimer();
      seqRef.current += 1;
      slideAccumulatedMsRef.current = 0;
      slideStartedAtRef.current = Date.now();
      exitingStartedAtRef.current = null;
      setExiting(null);
      setSlidePausedState(false);
      setRoundItems(snapshot);
      setCurrentIdx(0);
      setActiveSeq(seqRef.current);
    },
    [clearExitTimer]
  );

  // Immediately glide newly arriving real-time notices across the top bar (unless hovering brand)
  useEffect(() => {
    if (!liveToast || liveToast.uid === lastTriggeredLiveUidRef.current) return;
    if (brandPaused) return;
    lastTriggeredLiveUidRef.current = liveToast.uid;
    const snapshot = tickerItemsRef.current.slice(0, MAX_ITEMS_PER_ROUND);
    if (snapshot.length > 0) {
      startRound(snapshot);
    }
  }, [liveToast, brandPaused, startRound]);

  // Persistent resting-brand timegap scheduler (survives all route changes inside the same role)
  useEffect(() => {
    if (!user?.id || isRoundActive || brandPaused || !hasTickerItems) return;

    const gapMs = hasCompletedRoundRef.current ? REPEAT_BRAND_TIMEGAP_MS : INITIAL_BRAND_TIMEGAP_MS;
    const timerId = window.setTimeout(() => {
      const snapshot = tickerItemsRef.current.slice(0, MAX_ITEMS_PER_ROUND);
      if (snapshot.length > 0) {
        startRound(snapshot);
      }
    }, gapMs);

    return () => window.clearTimeout(timerId);
  }, [user?.id, isRoundActive, brandPaused, hasTickerItems, startRound]);

  // Persistent per-slide dwell clock (never restarts when switching pages inside the same role)
  useEffect(() => {
    if (!roundItems || currentIdx === null || currentIdx >= roundItems.length) return;

    if (slidePaused) {
      if (slideStartedAtRef.current !== null) {
        slideAccumulatedMsRef.current = Math.min(
          SLIDE_DWELL_MS,
          slideAccumulatedMsRef.current + (Date.now() - slideStartedAtRef.current)
        );
        slideStartedAtRef.current = null;
      }
      return;
    }

    const remainingMs = Math.max(120, SLIDE_DWELL_MS - slideAccumulatedMsRef.current);
    slideStartedAtRef.current = Date.now();

    const timerId = window.setTimeout(() => {
      slideStartedAtRef.current = null;
      const curItem = roundItems[currentIdx];
      const prevSeq = seqRef.current;

      clearExitTimer();
      if (curItem) {
        exitingStartedAtRef.current = Date.now();
        setExiting({ item: curItem, seq: prevSeq });
      }

      const nextIdx = currentIdx + 1;
      if (nextIdx < roundItems.length) {
        seqRef.current = prevSeq + 1;
        slideAccumulatedMsRef.current = 0;
        slideStartedAtRef.current = Date.now();
        setCurrentIdx(nextIdx);
        setActiveSeq(seqRef.current);
        exitTimerRef.current = window.setTimeout(() => {
          exitingStartedAtRef.current = null;
          setExiting(null);
        }, EXIT_DURATION_MS);
      } else {
        setCurrentIdx(null);
        exitTimerRef.current = window.setTimeout(() => {
          exitingStartedAtRef.current = null;
          setExiting(null);
          hasCompletedRoundRef.current = true;
          setRoundItems(null);
        }, EXIT_DURATION_MS);
      }
    }, remainingMs);

    return () => window.clearTimeout(timerId);
  }, [roundItems, currentIdx, slidePaused, activeSeq, clearExitTimer]);

  const getActiveElapsedMs = useCallback(() => {
    const running = slideStartedAtRef.current !== null ? Date.now() - slideStartedAtRef.current : 0;
    return Math.max(0, Math.min(SLIDE_DWELL_MS, slideAccumulatedMsRef.current + running));
  }, []);

  const getExitingElapsedMs = useCallback(() => {
    if (exitingStartedAtRef.current === null) return 0;
    return Math.max(0, Math.min(EXIT_DURATION_MS, Date.now() - exitingStartedAtRef.current));
  }, []);

  const setSlidePaused = useCallback((paused: boolean) => {
    setSlidePausedState(paused);
  }, []);

  const setBrandPaused = useCallback((paused: boolean) => {
    setBrandPausedState(paused);
  }, []);

  // Optimistic single-notification read with automatic rollback if persistence fails
  const markNotificationRead = useCallback((id: string) => {
    pendingReadIdsRef.current.add(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));

    void dataService.markNotificationRead(id).then((ok) => {
      pendingReadIdsRef.current.delete(id);
      if (!ok) {
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: false } : n)));
      }
    });
  }, []);

  // Optimistically clear all unread notifications belonging to the visited section route
  const markRouteNotificationsRead = useCallback(
    (pathname: string) => {
      const normalizedPath = normalizeSectionRoute(pathname);
      const matchedSection = TRACKED_SECTION_PREFIXES.find(
        (prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`)
      );
      if (!matchedSection) return;

      const matchedIds = notificationsRef.current
        .filter((n) => {
          if (n.read || !n.link) return false;
          const linkPath = normalizeSectionRoute(n.link);
          return linkPath === matchedSection || linkPath.startsWith(`${matchedSection}/`);
        })
        .map((n) => n.id);

      if (matchedIds.length === 0) return;

      const idSet = new Set(matchedIds);
      for (const id of matchedIds) pendingReadIdsRef.current.add(id);
      setNotifications((prev) => prev.map((n) => (idSet.has(n.id) ? { ...n, read: true } : n)));

      void dataService.markNotificationsReadForRoute(pathname, user?.id).finally(() => {
        for (const id of matchedIds) pendingReadIdsRef.current.delete(id);
      });
    },
    [user?.id]
  );

  // Optimistic mark-all-read with automatic rollback if persistence fails
  const markAllNotificationsRead = useCallback(() => {
    const unreadIds = new Set<string>();
    setNotifications((prev) =>
      prev.map((n) => {
        if (!n.read) {
          unreadIds.add(n.id);
          pendingReadIdsRef.current.add(n.id);
          return { ...n, read: true };
        }
        return n;
      })
    );
    if (unreadIds.size === 0) return;

    void dataService.markAllNotificationsRead(user?.id).then((ok) => {
      for (const id of unreadIds) pendingReadIdsRef.current.delete(id);
      if (!ok) {
        setNotifications((prev) =>
          prev.map((n) => (unreadIds.has(n.id) ? { ...n, read: false } : n))
        );
      }
    });
  }, [user?.id]);

  const dismissLiveNotice = useCallback(() => {
    setLiveToast(null);
  }, []);

  const activeItem =
    roundItems && currentIdx !== null && currentIdx < roundItems.length ? roundItems[currentIdx] : null;

  const value = useMemo<TopBarTimelineContextValue>(
    () => ({
      notifications,
      unreadCount,
      isRoundActive,
      activeItem,
      activeSeq,
      exitingItem: exiting?.item ?? null,
      exitingSeq: exiting?.seq ?? 0,
      slidePaused,
      dwellMs: SLIDE_DWELL_MS,
      getActiveElapsedMs,
      getExitingElapsedMs,
      setSlidePaused,
      setBrandPaused,
      markNotificationRead,
      markRouteNotificationsRead,
      markAllNotificationsRead,
      dismissLiveNotice,
    }),
    [
      notifications,
      unreadCount,
      isRoundActive,
      activeItem,
      activeSeq,
      exiting,
      slidePaused,
      getActiveElapsedMs,
      getExitingElapsedMs,
      setSlidePaused,
      setBrandPaused,
      markNotificationRead,
      markRouteNotificationsRead,
      markAllNotificationsRead,
      dismissLiveNotice,
    ]
  );

  return <TopBarTimelineContext.Provider value={value}>{children}</TopBarTimelineContext.Provider>;
};

export function useTopBarTimeline(): TopBarTimelineContextValue {
  const ctx = useContext(TopBarTimelineContext);
  if (!ctx) {
    throw new Error('useTopBarTimeline must be used inside TopBarTimelineProvider');
  }
  return ctx;
}
