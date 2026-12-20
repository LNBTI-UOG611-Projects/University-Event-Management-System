export interface RouteQuickAction {
  label: string;
  to: string;
  icon: string;
  primary?: boolean;
}

export interface RouteContextMeta {
  section: string;
  sectionTo?: string;
  title: string;
  subtitle: string;
  icon: string;
  quickAction?: RouteQuickAction;
}

const DEFAULT_ROUTE_META: RouteContextMeta = {
  section: 'CampusPulse',
  title: 'LNBTI Portal',
  subtitle: 'Club & Event Governance Platform',
  icon: 'apps',
};

const EXACT_ROUTE_META: Record<string, RouteContextMeta> = {
  // Student Portal
  '/home': {
    section: 'Student Portal',
    title: 'Home Overview',
    subtitle: 'Upcoming published events & activity summary',
    icon: 'home',
  },
  '/events': {
    section: 'Discover',
    title: 'Explore Events',
    subtitle: 'Browse & register for approved campus events',
    icon: 'explore',
    quickAction: { label: 'Calendar', to: '/calendar', icon: 'calendar_month' },
  },
  '/calendar': {
    section: 'Discover',
    title: 'Campus Calendar',
    subtitle: 'Monthly event timeline & .ics export',
    icon: 'calendar_month',
    quickAction: { label: 'Explore Events', to: '/events', icon: 'explore' },
  },
  '/my-registrations': {
    section: 'My Activity',
    title: 'My Registrations',
    subtitle: 'Confirmed seats, payment holds & cancellations',
    icon: 'confirmation_number',
    quickAction: { label: 'My QR Pass', to: '/my-qr', icon: 'qr_code_2', primary: true },
  },
  '/my-qr': {
    section: 'My Activity',
    sectionTo: '/my-registrations',
    title: 'Dynamic QR Pass',
    subtitle: 'Signed single-use gate entry pass',
    icon: 'qr_code_2',
  },
  '/clubs': {
    section: 'Community',
    title: 'Clubs Directory',
    subtitle: 'Chartered LNBTI student societies',
    icon: 'groups',
    quickAction: { label: 'My Memberships', to: '/my-memberships', icon: 'badge' },
  },
  '/my-memberships': {
    section: 'Community',
    sectionTo: '/clubs',
    title: 'My Memberships',
    subtitle: 'Active society roles & pending requests',
    icon: 'badge',
  },
  '/refund-status': {
    section: 'Finance',
    sectionTo: '/payment',
    title: 'Refund Status',
    subtitle: 'Track refund requests & finance decisions',
    icon: 'currency_exchange',
  },
  '/refunds': {
    section: 'Finance',
    sectionTo: '/payment',
    title: 'Refund Status',
    subtitle: 'Track refund requests & finance decisions',
    icon: 'currency_exchange',
  },
  '/my-badges': {
    section: 'Credentials',
    title: 'My Badges',
    subtitle: 'Verified attendance & membership credentials',
    icon: 'workspace_premium',
  },
  '/badges': {
    section: 'Credentials',
    title: 'My Badges',
    subtitle: 'Verified attendance & membership credentials',
    icon: 'workspace_premium',
  },
  '/my-profile': {
    section: 'Account',
    title: 'Profile & Security',
    subtitle: 'Identity, password, device binding & privacy tickets',
    icon: 'person',
  },
  '/profile': {
    section: 'Account',
    title: 'Profile & Security',
    subtitle: 'Identity, password, device binding & privacy tickets',
    icon: 'person',
  },
  '/notifications': {
    section: 'Inbox',
    title: 'Notifications Center',
    subtitle: 'Real-time approvals, holds & campus updates',
    icon: 'notifications',
  },

  // Organizer Workspace
  '/organizer': {
    section: 'Club Organizer',
    title: 'Organizer Dashboard',
    subtitle: 'Club metrics, pending proposals & live events',
    icon: 'dashboard',
    quickAction: { label: 'New Proposal', to: '/organizer/proposals/new', icon: 'add', primary: true },
  },
  '/organizer/proposals': {
    section: 'Club Organizer',
    title: 'Proposals & Approvals',
    subtitle: 'Submit, revise & publish approved events',
    icon: 'description',
    quickAction: { label: 'New Proposal', to: '/organizer/proposals/new', icon: 'add', primary: true },
  },
  '/organizer/proposals/new': {
    section: 'Proposals',
    sectionTo: '/organizer/proposals',
    title: 'New Event Proposal',
    subtitle: 'Venue conflict check, budget & supporting documents',
    icon: 'post_add',
  },
  '/organizer/events': {
    section: 'Club Organizer',
    title: 'Manage Events',
    subtitle: 'Operational settings, capacity & event status',
    icon: 'event',
    quickAction: { label: 'QR Scanner', to: '/organizer/attendance', icon: 'qr_code_scanner' },
  },
  '/organizer/refunds': {
    section: 'Club Organizer',
    title: 'Refunds & Finance',
    subtitle: 'Review & resolve student refund requests',
    icon: 'payments',
  },
  '/organizer/members': {
    section: 'Club Organizer',
    title: 'Club & Members',
    subtitle: 'Membership applications & club roster',
    icon: 'groups',
  },

  // Committee Workspace
  '/committee': {
    section: 'Club Committee',
    title: 'Committee Overview',
    subtitle: 'Advisory club governance tracker',
    icon: 'dashboard',
  },

  // Coordinator Workspace
  '/coordinator': {
    section: 'Lecturer Coordinator',
    title: 'Coordinator Dashboard',
    subtitle: 'Assigned clubs & Gate 1 endorsement queue',
    icon: 'dashboard',
    quickAction: { label: 'Review Queue', to: '/coordinator/proposals', icon: 'rate_review', primary: true },
  },
  '/coordinator/proposals': {
    section: 'Lecturer Coordinator',
    title: 'Proposal Review Queue',
    subtitle: 'Verify documents, endorse & route to authorities',
    icon: 'rate_review',
  },
  '/coordinator/queue': {
    section: 'Lecturer Coordinator',
    title: 'Proposal Review Queue',
    subtitle: 'Verify documents, endorse & route to authorities',
    icon: 'rate_review',
  },
  '/coordinator/clubs': {
    section: 'Lecturer Coordinator',
    title: 'Assigned Clubs',
    subtitle: 'Chartered societies under your faculty oversight',
    icon: 'diversity_3',
  },

  // Higher Authority Workspace
  '/authority': {
    section: 'Higher Authority',
    title: 'Executive Dashboard',
    subtitle: 'Gate 2 multi-seat unanimous approval queue',
    icon: 'dashboard',
    quickAction: { label: 'Approval Stages', to: '/authority/stages', icon: 'verified_user', primary: true },
  },
  '/authority/stages': {
    section: 'Higher Authority',
    title: 'Approval Stages',
    subtitle: 'Proposals awaiting your executive seat decision',
    icon: 'verified_user',
  },
  '/authority/history': {
    section: 'Higher Authority',
    title: 'Decision History',
    subtitle: 'Immutable log of past executive sign-offs',
    icon: 'history',
  },

  // Central Admin Workspace
  '/admin': {
    section: 'Central Admin',
    title: 'Administration Dashboard',
    subtitle: 'Institutional oversight, clubs & system health',
    icon: 'dashboard',
    quickAction: { label: 'System Audits', to: '/admin/audits', icon: 'history' },
  },
  '/admin/records': {
    section: 'Central Admin',
    title: 'Official Club Records',
    subtitle: 'Chartered societies & faculty coordinator registry',
    icon: 'account_balance',
  },
  '/admin/roles': {
    section: 'Central Admin',
    title: 'Roles & Permissions',
    subtitle: 'Institutional role-based access assignments',
    icon: 'admin_panel_settings',
  },
  '/admin/merchants': {
    section: 'Central Admin',
    title: 'Merchants & QR Devices',
    subtitle: 'Authorized payment gateways & gate scanner devices',
    icon: 'point_of_sale',
  },
  '/admin/roster': {
    section: 'Central Admin',
    title: 'Student Roster',
    subtitle: 'Verified student registry, CSV import/export & eligibility control',
    icon: 'school',
    quickAction: { label: 'System Config', to: '/admin/config', icon: 'tune' },
  },
  '/admin/config': {
    section: 'Central Admin',
    title: 'System Config & Policies',
    subtitle: 'Global timeouts, gate security, content moderation & support',
    icon: 'tune',
    quickAction: { label: 'Student Roster', to: '/admin/roster', icon: 'school' },
  },
  '/admin/governance': {
    section: 'Central Admin',
    title: 'System Config & Policies',
    subtitle: 'Global timeouts, gate security, content moderation & support',
    icon: 'tune',
  },
  '/admin/audits': {
    section: 'Central Admin',
    title: 'System Audit Logs',
    subtitle: 'Immutable institutional security & governance trail',
    icon: 'history',
  },
};

const PREFIX_ROUTE_META: Array<{ match: (path: string) => boolean; meta: RouteContextMeta }> = [
  {
    match: (p) => p.includes('/cancel'),
    meta: {
      section: 'Manage Events',
      sectionTo: '/organizer/events',
      title: 'Event Cancellation',
      subtitle: 'Impact assessment & refund request queueing',
      icon: 'event_busy',
    },
  },
  {
    match: (p) => p.startsWith('/events/') && p.endsWith('/register'),
    meta: {
      section: 'Explore Events',
      sectionTo: '/events',
      title: 'Event Registration',
      subtitle: 'Seat reservation & confirmation',
      icon: 'how_to_reg',
    },
  },
  {
    match: (p) => p.startsWith('/register/'),
    meta: {
      section: 'Explore Events',
      sectionTo: '/events',
      title: 'Event Registration',
      subtitle: 'Seat reservation & confirmation',
      icon: 'how_to_reg',
    },
  },
  {
    match: (p) => p.startsWith('/events/'),
    meta: {
      section: 'Explore Events',
      sectionTo: '/events',
      title: 'Event Details',
      subtitle: 'Approved event schedule, capacity & registration',
      icon: 'event',
      quickAction: { label: 'All Events', to: '/events', icon: 'arrow_back' },
    },
  },
  {
    match: (p) => p.startsWith('/clubs/'),
    meta: {
      section: 'Clubs Directory',
      sectionTo: '/clubs',
      title: 'Club Profile',
      subtitle: 'Society charter, committee & announcements',
      icon: 'diversity_3',
    },
  },
  {
    match: (p) => p.startsWith('/payment'),
    meta: {
      section: 'Finance',
      title: 'Payments & Receipts',
      subtitle: 'Sandbox payment simulator & receipt history',
      icon: 'receipt_long',
      quickAction: { label: 'Refunds', to: '/refund-status', icon: 'currency_exchange' },
    },
  },
  {
    match: (p) => p.startsWith('/organizer/proposals/'),
    meta: {
      section: 'Proposals',
      sectionTo: '/organizer/proposals',
      title: 'Proposal Details',
      subtitle: 'Revision timeline, unanimity status & publish gate',
      icon: 'fact_check',
    },
  },
  {
    match: (p) => p.startsWith('/organizer/registrations') || p.includes('/registrations'),
    meta: {
      section: 'Club Organizer',
      title: 'Attendee Registrations',
      subtitle: 'Participant roster & manual approval queue',
      icon: 'how_to_reg',
    },
  },
  {
    match: (p) => p.startsWith('/organizer/attendance') || p.includes('/scanner'),
    meta: {
      section: 'Club Organizer',
      title: 'QR Attendance Scanner',
      subtitle: 'Cryptographic single-use gate verification',
      icon: 'qr_code_scanner',
    },
  },
  {
    match: (p) => p.startsWith('/committee/actions'),
    meta: {
      section: 'Club Committee',
      sectionTo: '/committee',
      title: 'Club Proposals Tracker',
      subtitle: 'Read-only status of your club’s submissions',
      icon: 'fact_check',
    },
  },
  {
    match: (p) => p.startsWith('/coordinator/proposals/'),
    meta: {
      section: 'Review Queue',
      sectionTo: '/coordinator/proposals',
      title: 'Endorsement & Routing',
      subtitle: 'Gate 1 document audit & authority seat selection',
      icon: 'assignment_turned_in',
    },
  },
  {
    match: (p) => p.startsWith('/authority/stages/'),
    meta: {
      section: 'Approval Stages',
      sectionTo: '/authority/stages',
      title: 'Stage Decision Sign-Off',
      subtitle: 'Version-locked unanimous approval decision',
      icon: 'gavel',
    },
  },
  {
    match: (p) => p.startsWith('/verification/history'),
    meta: {
      section: 'External Verification',
      title: 'Verification History',
      subtitle: 'External regulatory & sponsor clearance history',
      icon: 'verified',
    },
  },
  {
    match: (p) => p.startsWith('/verification'),
    meta: {
      section: 'External Verification',
      title: 'Evidence Queue',
      subtitle: 'External regulatory & sponsor clearance verification',
      icon: 'verified',
    },
  },
];

export function resolveRouteMeta(pathname: string): RouteContextMeta {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const exact = EXACT_ROUTE_META[normalized];
  if (exact) return exact;

  for (const entry of PREFIX_ROUTE_META) {
    if (entry.match(normalized)) return entry.meta;
  }

  return DEFAULT_ROUTE_META;
}
