import { dataService, DataTopic } from './dataService';
import { emitNotice, unanimityProgress, GovernanceNotice } from '../utils/governance';
import type { UserProfile, UserRole } from '../data/defaultAccounts';
import type { NotificationItem } from '../types';

export type TopBarTickerTone = 'error' | 'warning' | 'success' | 'info' | 'primary';

export interface TopBarTickerItem {
  id: string;
  tag: string;
  title: string;
  subtitle?: string;
  icon: string;
  tone: TopBarTickerTone;
  to?: string;
  notificationId?: string;
}

const NEW_EVENT_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours

/** Narrow per-role data subscriptions so each interface only refreshes on relevant mutations. */
export const ROLE_SUBSCRIPTION_TOPICS: Record<UserRole, DataTopic[]> = {
  student: ['events', 'registrations', 'finance'],
  organizer: ['proposals', 'events', 'registrations', 'clubs', 'finance'],
  committee: ['proposals'],
  coordinator: ['proposals'],
  authority: ['proposals'],
  verification: ['proposals'],
  admin: ['admin'],
};

export function mapNotificationTone(type: NotificationItem['type']): TopBarTickerTone {
  switch (type) {
    case 'error':
      return 'error';
    case 'warning':
      return 'warning';
    case 'success':
      return 'success';
    case 'info':
      return 'info';
    default:
      return 'primary';
  }
}

async function fetchStudentFeed(
  user: UserProfile,
  seenEventIdsRef: { current: Set<string> | null }
): Promise<TopBarTickerItem[]> {
  const [events, registrations, refunds] = await Promise.all([
    dataService.getEvents(),
    dataService.getRegistrations({ userId: user.id, userEmail: user.email }),
    dataService.getRefundRequests(user.id),
  ]);

  const details: TopBarTickerItem[] = [];
  const publishedEvents = events.filter((e) => e.status === 'published');

  // Detect newly added published events arriving after initial load (even if Realtime replication is off)
  if (seenEventIdsRef.current === null) {
    seenEventIdsRef.current = new Set(publishedEvents.map((e) => e.id));
  } else {
    for (const ev of publishedEvents) {
      if (!seenEventIdsRef.current.has(ev.id)) {
        seenEventIdsRef.current.add(ev.id);
        emitNotice({
          title: `New Event: ${ev.title}`,
          description: `${ev.club_name} · ${ev.start_date} at ${ev.venue}`,
          type: 'success',
          icon: 'campaign',
          link: `/events/${ev.id}`,
        });
      }
    }
  }

  const pendingHolds = registrations.filter((r) => r.status === 'payment_pending');
  if (pendingHolds.length > 0) {
    details.push({
      id: `student-hold-${pendingHolds[0].id}`,
      tag: 'HOLD',
      title:
        pendingHolds.length === 1
          ? `Complete payment: ${pendingHolds[0].event_title}`
          : `${pendingHolds.length} payment holds awaiting completion`,
      subtitle: pendingHolds[0].venue
        ? `${pendingHolds[0].date} · ${pendingHolds[0].venue}`
        : 'Complete payment before seat hold expires',
      icon: 'timer',
      tone: 'warning',
      to: '/payment',
    });
  }

  const registeredEventIds = new Set(
    registrations
      .filter((r) => r.status !== 'cancelled' && r.status !== 'rejected')
      .map((r) => r.event_id)
  );
  const nowMs = Date.now();
  const newlyAddedEvents = publishedEvents
    .filter((ev) => {
      if (ev.registered >= ev.capacity || registeredEventIds.has(ev.id) || !ev.created_at) {
        return false;
      }
      const ts = Date.parse(ev.created_at);
      return !Number.isNaN(ts) && nowMs - ts <= NEW_EVENT_WINDOW_MS;
    })
    .sort((a, b) => Date.parse(b.created_at || '0') - Date.parse(a.created_at || '0'));

  for (const ev of newlyAddedEvents.slice(0, 2)) {
    const seatsLeft = Math.max(0, ev.capacity - ev.registered);
    details.push({
      id: `student-new-event-${ev.id}`,
      tag: 'NEW EVENT',
      title: ev.title,
      subtitle: `${ev.club_name} · ${ev.start_date} · ${seatsLeft} ${seatsLeft === 1 ? 'seat' : 'seats'} left`,
      icon: 'campaign',
      tone: 'success',
      to: `/events/${ev.id}`,
    });
  }

  const activeRefunds = refunds.filter((r) => !['Completed', 'Rejected'].includes(r.status));
  if (activeRefunds.length > 0) {
    details.push({
      id: `student-refund-${activeRefunds.length}-${activeRefunds[0].status}`,
      tag: 'REFUND',
      title: `${activeRefunds.length} refund ${activeRefunds.length === 1 ? 'request' : 'requests'} in progress`,
      subtitle: `${activeRefunds[0].event_title} · ${activeRefunds[0].status}`,
      icon: 'currency_exchange',
      tone: 'info',
      to: '/refund-status',
    });
  }

  return details;
}

async function fetchOrganizerFeed(user: UserProfile): Promise<TopBarTickerItem[]> {
  const [proposals, events, registrations, refunds, members] = await Promise.all([
    dataService.getProposalsScoped({
      role: 'organizer',
      clubId: user.club_id,
      clubName: user.club_name,
    }),
    dataService.getAllEventsForManagement(),
    dataService.getRegistrations(),
    dataService.getRefundRequests(),
    dataService.getClubMembers(user.club_id || 'club-sports'),
  ]);

  const details: TopBarTickerItem[] = [];

  const revisions = proposals.filter((p) => p.status === 'Revision Requested');
  if (revisions.length > 0) {
    details.push({
      id: `org-rev-${revisions.length}-${revisions[0].id}`,
      tag: 'REVISION',
      title: `${revisions.length} ${revisions.length === 1 ? 'proposal needs' : 'proposals need'} revision`,
      subtitle: revisions[0].title,
      icon: 'edit_note',
      tone: 'warning',
      to: `/organizer/proposals/${revisions[0].id}`,
    });
  }

  const readyToPublish = proposals.filter((p) => p.status === 'Approved');
  if (readyToPublish.length > 0) {
    details.push({
      id: `org-pub-${readyToPublish.length}-${readyToPublish[0].id}`,
      tag: 'PUBLISH',
      title: `${readyToPublish.length} approved ${readyToPublish.length === 1 ? 'proposal' : 'proposals'} ready to publish`,
      subtitle: readyToPublish[0].title,
      icon: 'publish',
      tone: 'success',
      to: `/organizer/proposals/${readyToPublish[0].id}`,
    });
  }

  const clubEventIds = new Set(
    events
      .filter(
        (e) =>
          !user.club_id ||
          e.club_id === user.club_id ||
          (user.club_name && e.club_name === user.club_name)
      )
      .map((e) => e.id)
  );
  const pendingRegs = registrations.filter(
    (r) => r.status === 'pending' && (clubEventIds.size === 0 || clubEventIds.has(r.event_id))
  );
  if (pendingRegs.length > 0) {
    details.push({
      id: `org-reg-${pendingRegs.length}`,
      tag: 'APPROVAL',
      title: `${pendingRegs.length} attendee ${pendingRegs.length === 1 ? 'registration' : 'registrations'} awaiting approval`,
      subtitle: pendingRegs[0].event_title,
      icon: 'how_to_reg',
      tone: 'info',
      to: '/organizer/registrations',
    });
  }

  const pendingMembers = members.filter((m) => m.status === 'Pending');
  if (pendingMembers.length > 0) {
    details.push({
      id: `org-mem-${pendingMembers.length}`,
      tag: 'MEMBERS',
      title: `${pendingMembers.length} club join ${pendingMembers.length === 1 ? 'request' : 'requests'} pending`,
      subtitle: user.club_name || 'Club Membership Roster',
      icon: 'group_add',
      tone: 'primary',
      to: '/organizer/members',
    });
  }

  const pendingRefunds = refunds.filter((r) => ['Requested', 'Under Review'].includes(r.status));
  if (pendingRefunds.length > 0) {
    details.push({
      id: `org-ref-${pendingRefunds.length}`,
      tag: 'REFUND',
      title: `${pendingRefunds.length} student ${pendingRefunds.length === 1 ? 'refund' : 'refunds'} awaiting review`,
      subtitle: pendingRefunds[0].event_title,
      icon: 'payments',
      tone: 'warning',
      to: '/organizer/refunds',
    });
  }

  return details;
}

async function fetchCommitteeFeed(user: UserProfile): Promise<TopBarTickerItem[]> {
  const proposals = await dataService.getProposalsScoped({
    role: 'committee',
    clubId: user.club_id,
    clubName: user.club_name,
  });
  const details: TopBarTickerItem[] = [];

  const inPipeline = proposals.filter((p) =>
    ['Pending Review', 'Higher Authority', 'Revision Requested'].includes(p.status)
  );
  if (inPipeline.length > 0) {
    details.push({
      id: `com-pipe-${inPipeline.length}-${inPipeline[0].id}`,
      tag: 'PIPELINE',
      title: `${inPipeline.length} club ${inPipeline.length === 1 ? 'proposal' : 'proposals'} in review`,
      subtitle: `${inPipeline[0].title} · ${inPipeline[0].status}`,
      icon: 'fact_check',
      tone: 'warning',
      to: '/committee/actions',
    });
  }

  const readyToPublish = proposals.filter((p) => p.status === 'Approved');
  if (readyToPublish.length > 0) {
    details.push({
      id: `com-pub-${readyToPublish.length}-${readyToPublish[0].id}`,
      tag: 'PUBLISH',
      title: `${readyToPublish.length} approved ${readyToPublish.length === 1 ? 'proposal' : 'proposals'} ready to publish`,
      subtitle: readyToPublish[0].title,
      icon: 'publish',
      tone: 'success',
      to: '/committee/actions',
    });
  }

  return details;
}

async function fetchCoordinatorFeed(): Promise<TopBarTickerItem[]> {
  const proposals = await dataService.getProposals();
  const gate1 = proposals.filter((p) => p.status === 'Pending Review');
  if (gate1.length === 0) return [];

  return [
    {
      id: `coord-g1-${gate1.length}-${gate1[0].id}`,
      tag: 'GATE 1',
      title: `${gate1.length} ${gate1.length === 1 ? 'proposal' : 'proposals'} awaiting endorsement`,
      subtitle: `${gate1[0].title} · ${gate1[0].club_name}`,
      icon: 'rate_review',
      tone: 'warning',
      to: `/coordinator/proposals/${gate1[0].id}`,
    },
  ];
}

async function fetchAuthorityFeed(user: UserProfile): Promise<TopBarTickerItem[]> {
  const proposals = await dataService.getProposals();
  const dept = (user.department || '').toLowerCase();
  const waitingForMySeat = proposals.filter((p) => {
    if (p.status !== 'Higher Authority') return false;
    const prog = unanimityProgress(p);
    if (prog.required === 0) return true;
    if (!dept) return prog.pending.length > 0;
    return prog.pending.some(
      (seat) => seat.toLowerCase().includes(dept) || dept.includes(seat.toLowerCase())
    );
  });

  if (waitingForMySeat.length === 0) return [];

  const details: TopBarTickerItem[] = [
    {
      id: `auth-wait-${waitingForMySeat.length}-${waitingForMySeat[0].id}`,
      tag: 'SIGN-OFF',
      title: `${waitingForMySeat.length} ${waitingForMySeat.length === 1 ? 'proposal' : 'proposals'} awaiting your sign-off`,
      subtitle: `${waitingForMySeat[0].title} · ${waitingForMySeat[0].club_name}`,
      icon: 'verified_user',
      tone: 'warning',
      to: `/authority/stages/${waitingForMySeat[0].id}`,
    },
  ];

  if (waitingForMySeat.length > 1) {
    details.push({
      id: `auth-next-${waitingForMySeat[1].id}`,
      tag: 'SIGN-OFF',
      title: waitingForMySeat[1].title,
      subtitle: `${waitingForMySeat[1].club_name} · ${waitingForMySeat[1].event_date}`,
      icon: 'gavel',
      tone: 'warning',
      to: `/authority/stages/${waitingForMySeat[1].id}`,
    });
  }

  return details;
}

async function fetchVerificationFeed(): Promise<TopBarTickerItem[]> {
  const vers = await dataService.getExternalVerifications();
  const pending = vers.filter((v) => v.status === 'Pending Verification');
  if (pending.length === 0) return [];

  return [
    {
      id: `ver-pend-${pending.length}-${pending[0].id}`,
      tag: 'VERIFY',
      title: `${pending.length} ${pending.length === 1 ? 'clearance' : 'clearances'} awaiting verification`,
      subtitle: `${pending[0].event_title} · ${pending[0].issuer}`,
      icon: 'verified',
      tone: 'warning',
      to: '/verification',
    },
  ];
}

async function fetchAdminFeed(): Promise<TopBarTickerItem[]> {
  const [support, clubs, roster] = await Promise.all([
    dataService.getSupportRequests(),
    dataService.getOfficialClubs(),
    dataService.getStudentRoster(),
  ]);

  const details: TopBarTickerItem[] = [];

  const openSupport = support.filter((s) => s.status === 'Open');
  if (openSupport.length > 0) {
    details.push({
      id: `adm-sup-${openSupport.length}`,
      tag: 'SUPPORT',
      title: `${openSupport.length} open support ${openSupport.length === 1 ? 'ticket' : 'tickets'}`,
      subtitle: `${openSupport[0].category} · ${openSupport[0].subject}`,
      icon: 'support_agent',
      tone: 'warning',
      to: '/admin/config?tab=support',
    });
  }

  const pendingClubs = clubs.filter((c) => c.status !== 'Active');
  if (pendingClubs.length > 0) {
    details.push({
      id: `adm-club-${pendingClubs.length}`,
      tag: 'CHARTER',
      title: `${pendingClubs.length} club ${pendingClubs.length === 1 ? 'charter' : 'charters'} pending activation`,
      subtitle: pendingClubs[0].name,
      icon: 'account_balance',
      tone: 'info',
      to: '/admin/records',
    });
  }

  const pendingRoster = roster.filter((r) => r.status === 'Pending Review');
  if (pendingRoster.length > 0) {
    details.push({
      id: `adm-roster-${pendingRoster.length}`,
      tag: 'ROSTER',
      title: `${pendingRoster.length} student roster ${pendingRoster.length === 1 ? 'entry' : 'entries'} pending review`,
      subtitle: pendingRoster[0].full_name,
      icon: 'badge',
      tone: 'info',
      to: '/admin/roster',
    });
  }

  return details;
}

/** Load strictly dynamic, actionable workspace items for the active role (zero static filler). */
export async function fetchWorkspaceFeed(
  role: UserRole,
  user: UserProfile,
  seenEventIdsRef: { current: Set<string> | null }
): Promise<TopBarTickerItem[]> {
  switch (role) {
    case 'student':
      return fetchStudentFeed(user, seenEventIdsRef);
    case 'organizer':
      return fetchOrganizerFeed(user);
    case 'committee':
      return fetchCommitteeFeed(user);
    case 'coordinator':
      return fetchCoordinatorFeed();
    case 'authority':
      return fetchAuthorityFeed(user);
    case 'verification':
      return fetchVerificationFeed();
    case 'admin':
      return fetchAdminFeed();
    default:
      return [];
  }
}

/** Combine live notice, unread notifications, and actionable workspace items with strict deduplication. */
export function buildTopBarQueue(params: {
  liveNotice: (GovernanceNotice & { uid: string }) | null;
  unreadNotifications: NotificationItem[];
  workspaceDetails: TopBarTickerItem[];
}): TopBarTickerItem[] {
  const { liveNotice, unreadNotifications, workspaceDetails } = params;
  const queue: TopBarTickerItem[] = [];
  const seenKeys = new Set<string>();
  const seenEventLinks = new Set<string>();

  const pushUnique = (item: TopBarTickerItem) => {
    const key = `${(item.to || '').toLowerCase()}::${item.title.toLowerCase()}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    if (item.to && item.to.startsWith('/events/')) {
      seenEventLinks.add(item.to.toLowerCase());
    }
    queue.push(item);
  };

  if (liveNotice) {
    pushUnique({
      id: liveNotice.uid,
      tag: 'NEW',
      title: liveNotice.title,
      subtitle: liveNotice.description || 'Just received',
      icon: liveNotice.icon || 'notifications_active',
      tone: mapNotificationTone(liveNotice.type),
      to: liveNotice.link || '/notifications',
    });
  }

  for (const n of unreadNotifications) {
    pushUnique({
      id: `notif-${n.id}`,
      tag: n.type === 'error' || n.type === 'warning' ? 'ALERT' : 'NOTICE',
      title: n.title,
      subtitle: n.timestamp || n.description,
      icon: n.icon || 'notifications',
      tone: mapNotificationTone(n.type),
      to: n.link || '/notifications',
      notificationId: n.id,
    });
  }

  for (const detail of workspaceDetails) {
    if (detail.to && detail.to.startsWith('/events/') && seenEventLinks.has(detail.to.toLowerCase())) {
      continue;
    }
    pushUnique(detail);
  }

  return queue;
}
