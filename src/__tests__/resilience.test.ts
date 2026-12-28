import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  isConnectivityOrPauseError,
  recordDbResult,
  cachedRead,
  invalidateCache,
  subscribe,
  emitChange,
} from '../services/core';
import { dbHealthBus } from '../context/DatabaseStatusContext';
import { resolveRouteMeta } from '../utils/topBarRouteMeta';
import { buildTopBarQueue } from '../services/topBarFeedService';

describe('DB Health & Pause Detection (Supabase-Only)', () => {
  it('classifies Supabase HTTP 540 (project paused) and 5xx gateway errors as outages', () => {
    expect(isConnectivityOrPauseError({ status: 540, message: 'Project paused' })).toBe(true);
    expect(isConnectivityOrPauseError({ status: 503, message: 'Service Unavailable' })).toBe(true);
    expect(isConnectivityOrPauseError({ statusCode: 502, message: 'Bad Gateway' })).toBe(true);
    expect(isConnectivityOrPauseError({ status: 504, message: 'Gateway Timeout' })).toBe(true);
  });

  it('classifies cross-browser network errors and timeouts as outages', () => {
    expect(isConnectivityOrPauseError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isConnectivityOrPauseError({ message: 'Load failed' })).toBe(true);
    expect(isConnectivityOrPauseError({ message: 'NetworkError when attempting to fetch resource.' })).toBe(true);
    expect(isConnectivityOrPauseError({ name: 'AbortError', message: 'The operation was aborted.' })).toBe(true);
    expect(isConnectivityOrPauseError({ message: 'Database is paused' })).toBe(true);
  });

  it('classifies missing schema codes as outage triggers but NOT RLS permission errors', () => {
    expect(isConnectivityOrPauseError({ code: '42P01', message: 'relation "events" does not exist' })).toBe(true);
    expect(isConnectivityOrPauseError({ code: 'PGRST204', message: 'Could not find column' })).toBe(true);
    expect(
      isConnectivityOrPauseError({ code: '42501', status: 403, message: 'new row violates row-level security policy' })
    ).toBe(false);
  });

  it('recordDbResult emits offline on paused DB and live on success', () => {
    const events: Array<{ mode: 'live' | 'offline'; reason?: string }> = [];
    const unsub = dbHealthBus.subscribe((mode, reason) => events.push({ mode, reason }));

    try {
      const okPaused = recordDbResult({ status: 540, message: 'Project is paused' }, 'getEvents');
      expect(okPaused).toBe(false);
      expect(events[events.length - 1]?.mode).toBe('offline');

      const okRls = recordDbResult(
        { code: '42501', status: 403, message: 'permission denied' },
        'updateProposal'
      );
      expect(okRls).toBe(false);
      expect(events.length).toBe(1);

      const okLive = recordDbResult(null, 'getEvents');
      expect(okLive).toBe(true);
      expect(events[events.length - 1]?.mode).toBe('live');
    } finally {
      unsub();
    }
  });
});

describe('Read Cache Deduplication & Topic-Scoped Pub/Sub', () => {
  beforeEach(() => {
    invalidateCache('all');
  });

  it('deduplicates concurrent in-flight reads and serves cached result within TTL', async () => {
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return ['evt-1', 'evt-2'];
    };

    const [a, b] = await Promise.all([
      cachedRead('test:events', ['events'], fetcher, 5000),
      cachedRead('test:events', ['events'], fetcher, 5000),
    ]);
    expect(calls).toBe(1);
    expect(a).toEqual(['evt-1', 'evt-2']);
    expect(b).toEqual(['evt-1', 'evt-2']);

    const c = await cachedRead('test:events', ['events'], fetcher, 5000);
    expect(calls).toBe(1);
    expect(c).toEqual(['evt-1', 'evt-2']);
  });

  it('invalidates only targeted cache topics without evicting unrelated topics', async () => {
    let eventCalls = 0;
    let proposalCalls = 0;

    await cachedRead('test:ev', ['events'], async () => ++eventCalls, 5000);
    await cachedRead('test:pr', ['proposals'], async () => ++proposalCalls, 5000);

    invalidateCache('events');

    await cachedRead('test:ev', ['events'], async () => ++eventCalls, 5000);
    await cachedRead('test:pr', ['proposals'], async () => ++proposalCalls, 5000);

    expect(eventCalls).toBe(2);
    expect(proposalCalls).toBe(1);
  });

  it('delivers topic-scoped notifications only to matching subscribers', () => {
    const notifSpy = vi.fn();
    const proposalSpy = vi.fn();
    const wildcardSpy = vi.fn();

    const u1 = subscribe(notifSpy, ['notifications']);
    const u2 = subscribe(proposalSpy, ['proposals']);
    const u3 = subscribe(wildcardSpy);

    try {
      emitChange('notifications');
      expect(notifSpy).toHaveBeenCalledTimes(1);
      expect(proposalSpy).toHaveBeenCalledTimes(0);
      expect(wildcardSpy).toHaveBeenCalledTimes(1);

      emitChange('proposals');
      expect(notifSpy).toHaveBeenCalledTimes(1);
      expect(proposalSpy).toHaveBeenCalledTimes(1);
      expect(wildcardSpy).toHaveBeenCalledTimes(2);
    } finally {
      u1();
      u2();
      u3();
    }
  });
});

describe('TopBar Route Metadata & Dynamic Queue Deduplication', () => {
  it('resolves exact routes, prefix routes, and keeps Student Dashboard free of quick actions', () => {
    const home = resolveRouteMeta('/home');
    expect(home.title).toBe('Home Overview');
    expect(home.quickAction).toBeUndefined();

    const eventDetail = resolveRouteMeta('/events/evt-123/');
    expect(eventDetail.title).toBe('Event Details');

    const regPage = resolveRouteMeta('/events/evt-123/register');
    expect(regPage.title).toBe('Event Registration');

    const cancelPage = resolveRouteMeta('/organizer/events/evt-123/cancel');
    expect(cancelPage.title).toBe('Event Cancellation');
  });

  it('deduplicates live notices, unread notifications, and newly published events with zero static filler', () => {
    expect(
      buildTopBarQueue({
        liveNotice: null,
        unreadNotifications: [],
        workspaceDetails: [],
      })
    ).toEqual([]);

    const queue = buildTopBarQueue({
      liveNotice: {
        uid: 'live-1',
        title: 'New Event: Hackathon',
        description: 'Tech Club · 20 Dec',
        type: 'success',
        icon: 'campaign',
        link: '/events/evt-42',
      },
      unreadNotifications: [
        {
          id: 'n-1',
          title: 'New Event: Hackathon',
          description: 'Tech Club · 20 Dec',
          timestamp: 'Just now',
          read: false,
          type: 'success',
          icon: 'campaign',
          link: '/events/evt-42',
        },
        {
          id: 'n-2',
          title: 'Refund Approved',
          description: 'LKR 500 refunded',
          timestamp: '2m ago',
          read: false,
          type: 'info',
          icon: 'currency_exchange',
          link: '/refund-status',
        },
      ],
      workspaceDetails: [
        {
          id: 'student-new-event-evt-42',
          tag: 'NEW EVENT',
          title: 'Hackathon',
          subtitle: 'Tech Club · 20 Dec · 50 seats left',
          icon: 'campaign',
          tone: 'success',
          to: '/events/evt-42',
        },
        {
          id: 'student-hold-reg-1',
          tag: 'HOLD',
          title: 'Complete payment: Sports Day',
          icon: 'timer',
          tone: 'warning',
          to: '/payment',
        },
      ],
    });

    // Duplicate event notification & matching NEW EVENT workspace detail collapsed cleanly
    expect(queue.map((i) => i.id)).toEqual(['live-1', 'notif-n-2', 'student-hold-reg-1']);
  });
});
