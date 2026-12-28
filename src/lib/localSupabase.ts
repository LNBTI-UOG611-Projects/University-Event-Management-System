/**
 * Local in-memory / localStorage Supabase client fallback.
 * Activated ONLY when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not configured.
 * Seeded faithfully from supabase_setup.sql and defaultAccounts.ts so all CampusPulse
 * portals work interactively out of the box without requiring external credentials.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { defaultAccounts } from '../data/defaultAccounts';

type Row = Record<string, unknown>;

const STORAGE_KEY = 'campuspulse_local_db_v1';
const SESSION_KEY = 'campuspulse_local_auth_email';

const ALLOWED_CUSTOM_WORKSPACES = new Set([
  'student',
  'organizer',
  'committee',
  'coordinator',
  'authority',
  'verification',
]);

function buildSystemRoleDefinitions(): Row[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'sys-student',
      name: 'Student',
      description:
        'Browse published events, register, pay in sandbox, use QR passes, manage memberships and badges.',
      base_workspace: 'student',
      is_system: true,
      is_active: true,
      created_by: 'system',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'sys-organizer',
      name: 'Club Organizer',
      description:
        'Submit event proposals, publish approved events, manage club registrations, attendance scanning, refunds and members.',
      base_workspace: 'organizer',
      is_system: true,
      is_active: true,
      created_by: 'system',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'sys-committee',
      name: 'Committee Member',
      description: 'Read-only advisory tracker for own club proposals and committee sign-off status.',
      base_workspace: 'committee',
      is_system: true,
      is_active: true,
      created_by: 'system',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'sys-coordinator',
      name: 'Lecturer Coordinator',
      description:
        'Gate 1 review queue for assigned clubs, endorse and route proposals to Higher Authority seats.',
      base_workspace: 'coordinator',
      is_system: true,
      is_active: true,
      created_by: 'system',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'sys-authority',
      name: 'Higher Authority',
      description: 'Gate 2 approval stages and decision history for assigned authority seats.',
      base_workspace: 'authority',
      is_system: true,
      is_active: true,
      created_by: 'system',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'sys-verification',
      name: 'External Verification Staff',
      description: 'Review and clear external sponsor, venue and clearance documentation.',
      base_workspace: 'verification',
      is_system: true,
      is_active: true,
      created_by: 'system',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'sys-admin',
      name: 'Central Admin',
      description:
        'Manage official club charters, roles, payment merchants, QR devices, student roster, config and audit logs.',
      base_workspace: 'admin',
      is_system: true,
      is_active: true,
      created_by: 'system',
      created_at: now,
      updated_at: now,
    },
  ];
}

function buildSeedTables(): Record<string, Row[]> {
  const tenMinsFromNow = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const profiles: Row[] = Object.values(defaultAccounts).map((acc) => ({
    id: acc.id,
    email: acc.email,
    full_name: acc.name,
    role: acc.role,
    custom_role_id: null,
    student_id: acc.student_id ?? null,
    staff_id: acc.staff_id ?? null,
    faculty: acc.faculty ?? null,
    department: acc.department ?? null,
    club_id: acc.club_id ?? null,
    club_name: acc.club_name ?? null,
    avatar_initials: acc.avatar_initials,
    email_verified: true,
    registered_device_name: acc.registered_device_name ?? null,
    registered_device_date: acc.registered_device_date ?? null,
    pref_registration: acc.pref_registration ?? true,
    pref_reminders: acc.pref_reminders ?? true,
    pref_announcements: acc.pref_announcements ?? true,
  }));

  return {
    profiles,
    role_definitions: buildSystemRoleDefinitions(),
    system_config: [
      {
        id: 'global',
        payment_hold_minutes: 10,
        qr_ttl_seconds: 30,
        refund_window_hours: 48,
        reward_tokens_per_event: 10,
        allow_external_registrations: true,
      },
    ],
    clubs: [
      {
        id: 'club-sports',
        name: 'University Sports Council',
        category: 'Sports',
        description:
          'Coordinating inter-faculty athletic meets, university color awards, equipment loaning, and intramural championships.',
        member_count: 148,
        status: 'Active Member',
        annual_fee: 1000,
        lead: 'Captain A. Senanayake',
        committee: [
          { name: 'Ishara De Silva', role: 'President' },
          { name: 'Nethmi Perera', role: 'Secretary' },
          { name: 'Chamod Perera', role: 'Treasurer' },
        ],
        announcements: [
          {
            title: 'Indoor Gymnasium Opening Hours Extended',
            date: '2 days ago',
            content: 'Open until 10:00 PM daily for registered student athletes.',
          },
        ],
      },
      {
        id: 'club-ieee',
        name: 'IEEE Student Branch',
        category: 'Technical',
        description:
          'The premier technical student organization empowering undergraduates through workshops, hackathons, robotics, and professional networking.',
        member_count: 215,
        status: 'Active Member',
        annual_fee: 600,
        lead: 'Dr. Ruwan Wickramasinghe (Branch Counselor)',
        committee: [
          { name: 'Ashan Perera', role: 'Chairperson' },
          { name: 'Janani Silva', role: 'Vice Chairperson' },
          { name: 'Thilina Fernando', role: 'Secretary' },
          { name: 'Devin De Alwis', role: 'Treasurer' },
        ],
        announcements: [
          {
            title: 'Call for HackUCSC 2026 Volunteers',
            date: 'Yesterday',
            content: 'Volunteers required for registration desk and technical staging.',
          },
        ],
      },
      {
        id: 'club-robotics',
        name: 'Robotics Society',
        category: 'Technical',
        description:
          'Advancing autonomous robotics, embedded systems, aerial drones, and national robocup championships.',
        member_count: 94,
        status: 'Active Member',
        annual_fee: 500,
        lead: 'Tharindu Wickramasinghe (President)',
        committee: [],
        announcements: [],
      },
      {
        id: 'club-rotaract',
        name: 'Rotaract Club of University',
        category: 'Community Service',
        description:
          'Fellowship through service. Organizing blood drives, rural school development, and environmental sustainability campaigns.',
        member_count: 280,
        status: 'Application Sent',
        annual_fee: 500,
        lead: 'Rtr. Chathura Weerakoon',
        committee: [],
        announcements: [],
      },
      {
        id: 'club-drama',
        name: 'University Drama Society',
        category: 'Cultural',
        description:
          'Fostering performing arts, stage production, screenwriting, and inter-university drama competitions.',
        member_count: 145,
        status: 'Following',
        annual_fee: 400,
        lead: 'Prof. Malini Fonseka',
        committee: [],
        announcements: [],
      },
    ],
    proposals: [
      {
        id: 'prop-1084',
        code: 'PROP-1084',
        title: 'Annual Athletics Meet 2026',
        club_id: 'club-sports',
        club_name: 'University Sports Council',
        category: 'Sports & Athletics',
        event_date: '2026-12-12',
        time: '07:30 AM – 05:30 PM',
        venue: 'University Main Athletics Track',
        capacity: 450,
        fee: 0,
        budget: 85000,
        status: 'Higher Authority',
        stage: 3,
        stage_label: 'Stage 3: Dean of Student Affairs',
        comment:
          'Endorsed by Dr. Kavinda Silva. Routed to Dean of Student Affairs and External Verification.',
        submitted_at: '02 Nov 2026',
        external_approval: 'Yes — External venue / sponsor clearance',
        image_url:
          'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=80',
        description:
          'Annual inter-faculty track and field championship with medical standby unit, certified track marshals, and digital QR check-in.',
        document_name: 'Athletics_Meet_Budget_and_Safety_Plan.pdf',
        current_revision: 1,
        authorities: ['Dean of Student Affairs', 'External-Approval Verification Staff'],
        committee_signoffs: [
          {
            name: 'Sports Club Committee (5 of 5)',
            role: 'Committee Verification',
            date: '01 Nov',
            status: 'Approved',
          },
        ],
        coordinator_endorsement: {
          name: 'Dr. Kavinda Silva',
          date: '03 Nov 2026',
          comment: 'Budget and ground reservation clearance verified.',
        },
      },
      {
        id: 'prop-1094',
        code: 'PROP-1094',
        title: 'Inter-University Robotics Hackathon',
        club_id: 'club-robotics',
        club_name: 'Robotics Society',
        category: 'Technical & Engineering',
        event_date: '2026-12-05',
        time: '08:00 AM – 08:00 PM',
        venue: 'Engineering Block B · Innovation Lab',
        capacity: 120,
        fee: 0,
        budget: 120000,
        status: 'Higher Authority',
        stage: 3,
        stage_label: 'Stage 3: Dean of Student Affairs',
        comment: 'Hardware lab safety and sponsor MoU vetted.',
        submitted_at: '08 Nov 2026',
        external_approval: 'Yes — External venue / sponsor clearance',
        image_url:
          'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=1200&q=80',
        description:
          '24-hour hardware prototyping challenge open to undergraduates across 4 partner universities.',
        document_name: 'Robotics_Hackathon_Budget_and_Hardware_Safety.pdf',
        current_revision: 1,
        authorities: ['Dean of Student Affairs', 'Faculty Dean', 'External-Approval Verification Staff'],
        committee_signoffs: [
          { name: 'Kavindu Senaratne', role: 'President', date: '08 Nov', status: 'Approved' },
        ],
        coordinator_endorsement: {
          name: 'Dr. Kavinda Silva',
          date: '09 Nov 2026',
          comment: 'Hardware lab safety and sponsor MoU vetted.',
        },
      },
      {
        id: 'prop-1099',
        code: 'PROP-1099',
        title: 'Cultural Night & Awards Gala',
        club_id: 'club-drama',
        club_name: 'University Drama Society',
        category: 'Cultural & Arts',
        event_date: '2026-12-18',
        time: '05:00 PM – 10:00 PM',
        venue: 'University Grand Auditorium',
        capacity: 350,
        fee: 400,
        budget: 95000,
        status: 'Higher Authority',
        stage: 3,
        stage_label: 'Stage 3: Dean of Student Affairs',
        comment: 'Auditorium booking confirmed.',
        submitted_at: '10 Nov 2026',
        external_approval: 'No — On-campus internal event',
        image_url:
          'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80',
        description:
          'Annual cultural talent presentation, acoustic performances, and drama awards.',
        document_name: 'Cultural_Night_Auditorium_Clearance_and_Budget.pdf',
        current_revision: 1,
        authorities: ['Dean of Student Affairs'],
        committee_signoffs: [],
        coordinator_endorsement: {
          name: 'Prof. Nalin Wickrama',
          date: '11 Nov 2026',
          comment: 'Auditorium booking confirmed.',
        },
      },
      {
        id: 'prop-1096',
        code: 'PROP-1096',
        title: 'Cloud & Embedded Systems Bootcamp',
        club_id: 'club-ieee',
        club_name: 'IEEE Student Branch',
        category: 'Technical Workshop',
        event_date: '2026-12-10',
        time: '09:00 AM – 04:00 PM',
        venue: 'Lecture Hall 03',
        capacity: 80,
        fee: 0,
        budget: 35000,
        status: 'Pending Review',
        stage: 2,
        stage_label: 'Lecturer Coordinator Review',
        comment: null,
        submitted_at: '09 Nov 2026',
        external_approval: 'No — On-campus internal event',
        image_url:
          'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80',
        description: 'Practical training on edge IoT deployment and AWS IoT Core architecture.',
        document_name: 'IEEE_Bootcamp_Lab_Reservation_and_Budget.pdf',
        current_revision: 1,
        authorities: ['Faculty Dean'],
        committee_signoffs: [
          { name: 'Ashan Perera', role: 'Chairperson', date: '09 Nov', status: 'Approved' },
        ],
        coordinator_endorsement: null,
      },
      {
        id: 'prop-1091',
        code: 'PROP-1091',
        title: 'Badminton Coaching Clinic',
        club_id: 'club-sports',
        club_name: 'University Sports Council',
        category: 'Workshop & Clinic',
        event_date: '2026-12-22',
        time: '09:00 AM – 03:00 PM',
        venue: 'Main Indoor Hall',
        capacity: 50,
        fee: 250,
        budget: 18000,
        status: 'Revision Requested',
        stage: 2,
        stage_label: 'Lecturer Coordinator',
        comment: 'Please attach updated shuttlecock & safety kit quotation from Treasurer.',
        submitted_at: '05 Nov 2026',
        external_approval: 'No — On-campus internal event',
        image_url:
          'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1200&q=80',
        description: 'Badminton skills clinic and doubles drill session.',
        document_name: 'Badminton_Clinic_Equipment_and_Coach_Quote.pdf',
        current_revision: 2,
        authorities: [],
        committee_signoffs: [],
        coordinator_endorsement: null,
      },
      {
        id: 'prop-1062',
        code: 'PROP-1062',
        title: 'University Indoor Games Day 2026',
        club_id: 'club-sports',
        club_name: 'University Sports Council',
        category: 'Sports & Recreation',
        event_date: '2026-12-05',
        time: '08:30 AM – 05:00 PM',
        venue: 'Indoor Sports Gymnasium, Main Campus',
        capacity: 40,
        fee: 500,
        budget: 65000,
        status: 'Approved & Published',
        stage: 4,
        stage_label: 'Published on Explorer',
        comment: 'Main Hall booking confirmed.',
        submitted_at: '20 Oct 2026',
        external_approval: 'No — On-campus internal event',
        image_url:
          'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1200&q=80',
        description: 'Annual inter-faculty indoor sports championship.',
        document_name: 'Indoor_Games_Facility_Clearance_and_Schedule.pdf',
        current_revision: 1,
        authorities: ['Dean of Student Affairs'],
        committee_signoffs: [],
        coordinator_endorsement: { name: 'Dr. Kavinda Silva', date: '22 Oct 2026' },
      },
      {
        id: 'prop-1098',
        code: 'PROP-1098',
        title: 'Table Tennis Open Tournament',
        club_id: 'club-sports',
        club_name: 'University Sports Council',
        category: 'Sports & Recreation',
        event_date: '2026-12-08',
        time: '09:00 AM – 04:00 PM',
        venue: 'Indoor Gymnasium · Main Hall',
        capacity: 64,
        fee: 350,
        budget: 24500,
        status: 'Draft',
        stage: 1,
        stage_label: 'Committee Draft',
        comment: 'Missing venue confirmation document',
        submitted_at: '08 Nov 2026',
        external_approval: 'No — On-campus internal event',
        image_url:
          'https://images.unsplash.com/photo-1534158914592-062992fbe900?auto=format&fit=crop&w=1200&q=80',
        description: 'Inter-faculty table tennis knockout tournament.',
        document_name: 'Table_Tennis_Open_Tournament_Draft.pdf',
        current_revision: 1,
        authorities: [],
        committee_signoffs: [],
        coordinator_endorsement: null,
      },
    ],
    proposal_revisions: [
      {
        id: 'rev-1091-1',
        proposal_id: 'prop-1091',
        revision_number: 1,
        title: 'Badminton Coaching Clinic',
        event_date: '2026-12-22',
        venue: 'Main Indoor Hall',
        capacity: 50,
        fee: 250,
        budget: 15000,
        status: 'Revision Requested',
        submitted_at: '02 Nov 2026',
        reviewer_comment:
          'Please attach updated shuttlecock & safety kit quotation from Treasurer.',
      },
      {
        id: 'rev-1091-2',
        proposal_id: 'prop-1091',
        revision_number: 2,
        title: 'Badminton Coaching Clinic',
        event_date: '2026-12-22',
        venue: 'Main Indoor Hall',
        capacity: 50,
        fee: 250,
        budget: 18000,
        status: 'Revision Requested',
        submitted_at: '05 Nov 2026',
        reviewer_comment: 'Updated quotation pending Treasurer sign-off.',
      },
      {
        id: 'rev-1062-1',
        proposal_id: 'prop-1062',
        revision_number: 1,
        title: 'University Indoor Games Day 2026',
        event_date: '2026-12-05',
        venue: 'Indoor Sports Gymnasium, Main Campus',
        capacity: 40,
        fee: 500,
        budget: 65000,
        status: 'Approved',
        submitted_at: '20 Oct 2026',
        reviewer_comment: 'Approved by Dean of Student Affairs.',
      },
    ],
    events: [
      {
        id: 'evt-1',
        code: 'EVT-2026-041',
        title: 'University Indoor Games Day 2026',
        club_name: 'University Sports Council',
        club_id: 'club-sports',
        category: 'Sports',
        start_date: '2026-12-05',
        time: '08:30 AM – 05:00 PM',
        venue: 'Indoor Sports Gymnasium, Main Campus',
        fee: 500,
        capacity: 40,
        registered: 28,
        eligibility: 'All Registered Undergraduates',
        status: 'published',
        description:
          'Annual inter-faculty indoor sports championship featuring badminton, table tennis, basketball 3v3, and chess tournaments. Trophies and participation certificates awarded.',
        image_url:
          'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1200&q=80',
        schedule: [
          {
            time: '08:30 AM',
            title: 'Opening Ceremony & Roll Call',
            description: 'Faculty march-in and registration verification.',
          },
          {
            time: '10:00 AM',
            title: 'Preliminary Rounds',
            description: 'Simultaneous court matches across all indoor sports.',
          },
          {
            time: '03:30 PM',
            title: 'Finals & Awards Ceremony',
            description: 'Championship matches followed by medal distribution.',
          },
        ],
        manual_approval: true,
        proposal_id: 'prop-1062',
        revision_number: 1,
      },
      {
        id: 'evt-2',
        code: 'EVT-2026-088',
        title: 'HackUCSC 2026: AI & Systems Hackathon',
        club_name: 'IEEE Student Branch',
        club_id: 'club-ieee',
        category: 'Technical',
        start_date: '2026-12-12',
        time: '09:00 AM – 09:00 PM',
        venue: 'Computing Complex Lab 03',
        fee: 0,
        capacity: 100,
        registered: 86,
        eligibility: 'Computing & Engineering Students',
        status: 'published',
        description:
          'A 12-hour intensive hackathon building next-generation AI agents and distributed systems. Mentored by industry leaders with cash prizes for top 3 teams.',
        image_url:
          'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=1200&q=80',
        schedule: [
          {
            time: '09:00 AM',
            title: 'Keynote & Problem Release',
            description: 'Theme reveal and workspace setup.',
          },
          {
            time: '01:00 PM',
            title: 'Mid-point Check & Mentorship',
            description: 'Architecture review with judges.',
          },
          {
            time: '07:30 PM',
            title: 'Pitch Presentations & Judging',
            description: '5-minute live demos and evaluation.',
          },
        ],
        manual_approval: false,
        proposal_id: null,
        revision_number: 1,
      },
      {
        id: 'evt-3',
        code: 'EVT-2026-015',
        title: 'Rotaract Leadership Summit & Gala',
        club_name: 'Rotaract Club of University',
        club_id: 'club-rotaract',
        category: 'Community Service',
        start_date: '2026-12-18',
        time: '04:00 PM – 09:00 PM',
        venue: 'University Grand Auditorium',
        fee: 1200,
        capacity: 350,
        registered: 310,
        eligibility: 'Open to All Students & Alumni',
        status: 'published',
        description:
          'An evening of inspiring keynotes on social impact leadership, networking banquet, and musical performances celebrating youth-led community projects.',
        image_url:
          'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1200&q=80',
        schedule: [],
        manual_approval: true,
        proposal_id: null,
        revision_number: 1,
      },
      {
        id: 'evt-4',
        code: 'EVT-2026-092',
        title: 'Drama Society Annual Theatre Night',
        club_name: 'University Drama Society',
        club_id: 'club-drama',
        category: 'Cultural',
        start_date: '2026-12-22',
        time: '06:00 PM – 09:00 PM',
        venue: 'Lionel Wendt Memorial Hall',
        fee: 400,
        capacity: 250,
        registered: 250,
        eligibility: 'All University Members',
        status: 'closed',
        description:
          'A showcase of three student-written one-act plays touching on university life, identity, and satire.',
        image_url:
          'https://images.unsplash.com/photo-1469488865564-c2de10f69f96?auto=format&fit=crop&w=1200&q=80',
        schedule: [],
        manual_approval: false,
        proposal_id: null,
        revision_number: 1,
      },
      {
        id: 'evt-5',
        code: 'EVT-2026-104',
        title: 'Research Methodology & LaTeX Workshop',
        club_name: 'Academic Research Forum',
        club_id: 'club-research',
        category: 'Academic',
        start_date: '2027-01-08',
        time: '02:00 PM – 05:00 PM',
        venue: 'Science Faculty Auditorium',
        fee: 0,
        capacity: 80,
        registered: 35,
        eligibility: 'Final Year & Postgraduate Students',
        status: 'published',
        description:
          'Hands-on practical guide to thesis typesetting in LaTeX, citation management with BibTeX, and submitting to peer-reviewed journals.',
        image_url:
          'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=1200&q=80',
        schedule: [],
        manual_approval: true,
        proposal_id: null,
        revision_number: 1,
      },
      {
        id: 'evt-6',
        code: 'EVT-2026-033',
        title: 'Inter-Faculty Debate Series: Round 1',
        club_name: 'Debating Circle',
        club_id: 'club-debating',
        category: 'Academic',
        start_date: '2026-11-20',
        time: '03:00 PM – 06:00 PM',
        venue: 'Arts Faculty Board Room',
        fee: 0,
        capacity: 60,
        registered: 60,
        eligibility: 'Registered Debate Team Members',
        status: 'cancelled',
        description:
          'Parliamentary style debate on tech ethics. Cancelled due to faculty exam scheduling clash.',
        image_url:
          'https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1200&q=80',
        schedule: [],
        manual_approval: false,
        proposal_id: null,
        revision_number: 1,
      },
      {
        id: 'evt-7',
        code: 'EVT-2026-049',
        title: 'Inter-Faculty Futsal Cup',
        club_name: 'University Sports Council',
        club_id: 'club-sports',
        category: 'Sports',
        start_date: '2026-11-29',
        time: '08:00 AM – 06:00 PM',
        venue: 'University Sports Complex',
        fee: 0,
        capacity: 80,
        registered: 66,
        eligibility: 'All Registered Undergraduates',
        status: 'published',
        description:
          'Annual fast-paced inter-faculty futsal competition. Team captain and squad verification active.',
        image_url:
          'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&q=80',
        schedule: [],
        manual_approval: false,
        proposal_id: null,
        revision_number: 1,
      },
      {
        id: 'evt-8',
        code: 'EVT-2026-018',
        title: 'Freshers Sports Orientation',
        club_name: 'University Sports Council',
        club_id: 'club-sports',
        category: 'Sports',
        start_date: '2026-10-18',
        time: '09:00 AM – 03:00 PM',
        venue: 'Indoor Sports Gymnasium',
        fee: 0,
        capacity: 120,
        registered: 112,
        eligibility: 'First Year Students',
        status: 'closed',
        description:
          'Orientation to campus athletics facilities, intramural leagues, and gym memberships.',
        image_url:
          'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=80',
        schedule: [],
        manual_approval: false,
        proposal_id: null,
        revision_number: 1,
      },
    ],
    event_editions: [
      {
        id: 'ed-1',
        event_id: 'evt-1',
        proposal_id: 'prop-1062',
        revision_number: 1,
        edition_number: 1,
        title: 'University Indoor Games Day 2026',
      },
    ],
    registrations: [
      {
        id: 'reg-88514',
        reg_code: 'REG-88514',
        event_id: 'evt-1',
        event_title: 'University Indoor Games Day 2026',
        club_name: 'University Sports Council',
        user_id: 'user-student-02',
        user_name: 'Dilshan Fernando',
        student_id: 'UG/2024/CS/0215',
        user_email: 'dilshan.f@university.edu',
        activity: 'Table Tennis Doubles',
        date: '2026-12-05',
        time: '08:30 AM',
        venue: 'Indoor Sports Gymnasium',
        status: 'pending',
        fee: 500,
        rejection_reason: null,
        image_url:
          'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1200&q=80',
        check_in_status: 'not_checked_in',
        checked_in_time: null,
        hold_expires_at: null,
      },
      {
        id: 'reg-88519',
        reg_code: 'REG-88519',
        event_id: 'evt-1',
        event_title: 'University Indoor Games Day 2026',
        club_name: 'University Sports Council',
        user_id: 'user-student-03',
        user_name: 'Sajini Wickramasinghe',
        student_id: 'UG/2025/MG/0044',
        user_email: 'sajini.w@university.edu',
        activity: 'Carrom Mixed Pairs',
        date: '2026-12-05',
        time: '08:30 AM',
        venue: 'Indoor Sports Gymnasium',
        status: 'pending',
        fee: 500,
        rejection_reason: null,
        image_url:
          'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1200&q=80',
        check_in_status: 'not_checked_in',
        checked_in_time: null,
        hold_expires_at: null,
      },
      {
        id: 'reg-88201',
        reg_code: 'REG-88201',
        event_id: 'evt-1',
        event_title: 'University Indoor Games Day 2026',
        club_name: 'University Sports Council',
        user_id: 'user-student-04',
        user_name: 'Kaveen Bandara',
        student_id: 'UG/2023/EN/0890',
        user_email: 'kaveen.b@university.edu',
        activity: 'Basketball 3v3',
        date: '2026-12-05',
        time: '08:30 AM',
        venue: 'Indoor Sports Gymnasium',
        status: 'confirmed',
        fee: 500,
        rejection_reason: null,
        image_url:
          'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1200&q=80',
        check_in_status: 'not_checked_in',
        checked_in_time: null,
        hold_expires_at: null,
      },
      {
        id: 'reg-88145',
        reg_code: 'REG-88145',
        event_id: 'evt-1',
        event_title: 'University Indoor Games Day 2026',
        club_name: 'University Sports Council',
        user_id: '11111111-1111-4111-8111-000000000001',
        user_name: 'Nethmi Perera',
        student_id: 'UG/2024/CS/0142',
        user_email: 'nethmi.p@university.edu',
        activity: 'Badminton Singles',
        date: '2026-12-05',
        time: '08:30 AM',
        venue: 'Indoor Sports Gymnasium',
        status: 'payment_pending',
        fee: 500,
        rejection_reason: null,
        image_url:
          'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1200&q=80',
        check_in_status: 'not_checked_in',
        checked_in_time: null,
        hold_expires_at: tenMinsFromNow,
      },
      {
        id: 'reg-88099',
        reg_code: 'REG-88099',
        event_id: 'evt-1',
        event_title: 'University Indoor Games Day 2026',
        club_name: 'University Sports Council',
        user_id: 'user-student-05',
        user_name: 'Hasitha Senarath',
        student_id: 'UG/2023/CS/0440',
        user_email: 'hasitha.s@university.edu',
        activity: 'Badminton Singles',
        date: '2026-12-05',
        time: '08:30 AM',
        venue: 'Indoor Sports Gymnasium',
        status: 'checked_in',
        fee: 500,
        rejection_reason: null,
        image_url:
          'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1200&q=80',
        check_in_status: 'checked_in',
        checked_in_time: '08:42 AM',
        hold_expires_at: null,
      },
      {
        id: 'reg-2',
        reg_code: 'REG-2026-4401',
        event_id: 'evt-2',
        event_title: 'HackUCSC 2026: AI & Systems Hackathon',
        club_name: 'IEEE Student Branch',
        user_id: '11111111-1111-4111-8111-000000000001',
        user_name: 'Nethmi Perera',
        student_id: 'UG/2024/CS/0142',
        user_email: 'nethmi.p@university.edu',
        activity: 'Hackathon General',
        date: '2026-12-12',
        time: '09:00 AM',
        venue: 'Computing Complex Lab 03',
        status: 'confirmed',
        fee: 0,
        rejection_reason: null,
        image_url:
          'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=1200&q=80',
        check_in_status: 'not_checked_in',
        checked_in_time: null,
        hold_expires_at: null,
      },
      {
        id: 'reg-3',
        reg_code: 'REG-2026-1193',
        event_id: 'evt-3',
        event_title: 'Rotaract Leadership Summit & Gala',
        club_name: 'Rotaract Club of University',
        user_id: '11111111-1111-4111-8111-000000000001',
        user_name: 'Nethmi Perera',
        student_id: 'UG/2024/CS/0142',
        user_email: 'nethmi.p@university.edu',
        activity: 'Delegate Pass',
        date: '2026-12-18',
        time: '04:00 PM',
        venue: 'University Grand Auditorium',
        status: 'pending',
        fee: 1200,
        rejection_reason: null,
        image_url:
          'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1200&q=80',
        check_in_status: 'not_checked_in',
        checked_in_time: null,
        hold_expires_at: null,
      },
      {
        id: 'reg-4',
        reg_code: 'REG-2026-0922',
        event_id: 'evt-5',
        event_title: 'Research Methodology & LaTeX Workshop',
        club_name: 'Academic Research Forum',
        user_id: '11111111-1111-4111-8111-000000000001',
        user_name: 'Nethmi Perera',
        student_id: 'UG/2024/CS/0142',
        user_email: 'nethmi.p@university.edu',
        activity: 'General',
        date: '2027-01-08',
        time: '02:00 PM',
        venue: 'Science Faculty Auditorium',
        status: 'rejected',
        fee: 0,
        rejection_reason: 'Eligibility restricted to Year 4 and Postgraduate candidates.',
        image_url:
          'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=1200&q=80',
        check_in_status: 'not_checked_in',
        checked_in_time: null,
        hold_expires_at: null,
      },
      {
        id: 'reg-5',
        reg_code: 'REG-2026-0331',
        event_id: 'evt-6',
        event_title: 'Inter-Faculty Debate Series: Round 1',
        club_name: 'Debating Circle',
        user_id: '11111111-1111-4111-8111-000000000001',
        user_name: 'Nethmi Perera',
        student_id: 'UG/2024/CS/0142',
        user_email: 'nethmi.p@university.edu',
        activity: 'Debate Delegate',
        date: '2026-11-20',
        time: '03:00 PM',
        venue: 'Arts Faculty Board Room',
        status: 'cancelled',
        fee: 0,
        rejection_reason: null,
        image_url:
          'https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1200&q=80',
        check_in_status: 'not_checked_in',
        checked_in_time: null,
        hold_expires_at: null,
      },
    ],
    badges: [
      {
        id: 'bdg-1',
        code: 'BDG-MEM-0023',
        name: 'IEEE Active Member',
        type: 'Membership',
        status: 'Issued',
        club: 'IEEE Student Branch',
        description:
          'Verified active membership with attendance in at least 3 technical sessions during Academic Year 2025/2026.',
        icon: 'verified_user',
        user_id: '11111111-1111-4111-8111-000000000001',
        date_issued: 'Oct 14, 2026',
      },
      {
        id: 'bdg-2',
        code: 'BDG-MEM-0024',
        name: 'Leo Club Service Badge',
        type: 'Membership',
        status: 'Requirements Pending',
        club: 'Leo Club of Colombo',
        description:
          'Requires completion of 20 community volunteer service hours and advisor sign-off.',
        icon: 'hourglass_top',
        user_id: '11111111-1111-4111-8111-000000000001',
        date_issued: null,
      },
      {
        id: 'bdg-3',
        code: 'BDG-EVT-0089',
        name: 'Hackathon Finalist 2025',
        type: 'Participation',
        status: 'Issued',
        club: 'IEEE Student Branch',
        description:
          'Achieved top 5 finalist position in National Inter-University Algorithmic Challenge.',
        icon: 'workspace_premium',
        user_id: '11111111-1111-4111-8111-000000000001',
        date_issued: 'Nov 02, 2025',
      },
      {
        id: 'bdg-4',
        code: 'BDG-EVT-0067',
        name: 'Inter-Faculty Athlete',
        type: 'Participation',
        status: 'Issued',
        club: 'University Sports Council',
        description:
          'Represented Faculty of Computing in the 2025 Inter-Faculty Badminton Championship.',
        icon: 'military_tech',
        user_id: '11111111-1111-4111-8111-000000000001',
        date_issued: 'Aug 19, 2025',
      },
    ],
    notifications: [
      {
        id: 'notif-1',
        title: 'Payment Hold Expiring Soon',
        description:
          'Your seat for University Indoor Games Day 2026 will be released in less than 10 minutes if unpaid.',
        timestamp: '2 mins ago',
        read: false,
        type: 'warning',
        icon: 'timer',
        user_id: '11111111-1111-4111-8111-000000000001',
        link: '/payment',
      },
      {
        id: 'notif-2',
        title: 'Registration Approved: HackUCSC 2026',
        description:
          'Your team application has been approved by IEEE Student Branch. QR attendance pass generated.',
        timestamp: '1 hour ago',
        read: false,
        type: 'success',
        icon: 'check_circle',
        user_id: '11111111-1111-4111-8111-000000000001',
        link: '/my-qr',
      },
      {
        id: 'notif-5',
        title: 'Badge Issued: Verified Club Member',
        description:
          'Your IEEE Student Branch co-curricular credential is ready in your Badges wallet.',
        timestamp: '3 hours ago',
        read: false,
        type: 'info',
        icon: 'workspace_premium',
        user_id: '11111111-1111-4111-8111-000000000001',
        link: '/my-badges',
      },
      {
        id: 'notif-org-1',
        title: 'Revision Requested: PROP-1091',
        description:
          'Coordinator requested budget itemization adjustments on Annual Badminton Cup 2026.',
        timestamp: '15 mins ago',
        read: false,
        type: 'warning',
        icon: 'edit_note',
        user_id: '11111111-1111-4111-8111-000000000002',
        link: '/organizer/proposals',
      },
      {
        id: 'notif-org-2',
        title: 'Registration Pending Screening',
        description:
          'A student registration requires manual eligibility approval for University Indoor Games Day.',
        timestamp: '35 mins ago',
        read: false,
        type: 'info',
        icon: 'how_to_reg',
        user_id: '11111111-1111-4111-8111-000000000002',
        link: '/organizer/registrations',
      },
      {
        id: 'notif-org-3',
        title: 'New Membership Application',
        description: 'Ravindu Senanayake applied to join University Sports Council.',
        timestamp: '2 hours ago',
        read: false,
        type: 'info',
        icon: 'group_add',
        user_id: '11111111-1111-4111-8111-000000000002',
        link: '/organizer/members',
      },
      {
        id: 'notif-com-1',
        title: 'Committee Sign-Off Required',
        description:
          '2 budget & event proposals await your executive committee quorum signature.',
        timestamp: '20 mins ago',
        read: false,
        type: 'warning',
        icon: 'fact_check',
        user_id: '11111111-1111-4111-8111-000000000003',
        link: '/committee/actions',
      },
      {
        id: 'notif-crd-1',
        title: 'Proposals Awaiting Coordinator Review',
        description:
          'New club proposals are queued for faculty vetting and Higher Authority routing.',
        timestamp: '10 mins ago',
        read: false,
        type: 'info',
        icon: 'rate_review',
        user_id: '11111111-1111-4111-8111-000000000004',
        link: '/coordinator/proposals',
      },
      {
        id: 'notif-auth-1',
        title: 'Stage 3 Approval Pending Sign-Off',
        description: 'Endorsed proposals are awaiting Dean of Student Affairs decision.',
        timestamp: '18 mins ago',
        read: false,
        type: 'warning',
        icon: 'verified_user',
        user_id: '11111111-1111-4111-8111-000000000005',
        link: '/authority/stages',
      },
      {
        id: 'notif-ver-1',
        title: 'External Evidence Awaiting Verification',
        description:
          'Sponsor permits and external clearances are queued for document verification.',
        timestamp: '25 mins ago',
        read: false,
        type: 'info',
        icon: 'verified',
        user_id: '11111111-1111-4111-8111-000000000006',
        link: '/verification',
      },
      {
        id: 'notif-adm-1',
        title: 'Device Transfer Request Open',
        description:
          'Student support & hardware device transfer ticket requires Central Admin resolution.',
        timestamp: '40 mins ago',
        read: false,
        type: 'info',
        icon: 'support_agent',
        user_id: '11111111-1111-4111-8111-000000000007',
        link: '/admin/governance',
      },
      {
        id: 'notif-3',
        title: 'New Announcement: Extended Gym Hours',
        description:
          'University Sports Council posted: Indoor Gymnasium open until 10:00 PM this week.',
        timestamp: 'Yesterday',
        read: true,
        type: 'secondary',
        icon: 'campaign',
        user_id: null,
        link: '/clubs/club-sports',
      },
      {
        id: 'notif-4',
        title: 'Debate Series Cancelled',
        description:
          'Inter-Faculty Debate Round 1 has been cancelled due to faculty examination conflicts.',
        timestamp: '3 days ago',
        read: true,
        type: 'error',
        icon: 'event_busy',
        user_id: null,
        link: '/my-registrations',
      },
    ],
    payments: [
      {
        id: 'tx-1',
        receipt_no: 'RCT-2026-9041',
        event_title: 'University Indoor Games Day 2026',
        club_name: 'University Sports Council',
        amount: 500,
        date: 'Nov 24, 2026',
        status: 'Pending',
        refund_id: null,
        user_id: '11111111-1111-4111-8111-000000000001',
        event_id: 'evt-1',
        reg_id: 'reg-88145',
      },
      {
        id: 'tx-2',
        receipt_no: 'RCT-2026-7721',
        event_title: 'IEEE Annual Student Branch Membership 2026',
        club_name: 'IEEE Student Branch',
        amount: 600,
        date: 'Oct 10, 2026',
        status: 'Successful',
        refund_id: null,
        user_id: '11111111-1111-4111-8111-000000000001',
        event_id: null,
        reg_id: null,
      },
      {
        id: 'tx-3',
        receipt_no: 'RCT-2026-3109',
        event_title: 'Robotics Bootcamp Materials Kit',
        club_name: 'Robotics Society',
        amount: 1500,
        date: 'Sep 15, 2026',
        status: 'Refund Completed',
        refund_id: 'RFD-2026-1182',
        user_id: '11111111-1111-4111-8111-000000000001',
        event_id: null,
        reg_id: null,
      },
    ],
    refund_requests: [
      {
        id: 'rfd-1',
        refund_code: 'RFD-2026-1182',
        tx_id: 'tx-3',
        receipt_no: 'RCT-2026-3109',
        event_title: 'Robotics Bootcamp Materials Kit',
        club_name: 'Robotics Society',
        user_id: '11111111-1111-4111-8111-000000000001',
        student_name: 'Nethmi Perera',
        student_id: 'UG/2024/CS/0142',
        amount: 1500,
        reason: 'Cancelled within 48-hour pre-event refund window.',
        status: 'Completed',
        requested_at: 'Nov 15, 2026',
        resolved_at: 'Nov 18, 2026',
        officer_note: 'Approved and settled to Visa Debit #90182.',
      },
    ],
    club_members: [
      {
        id: 'mem-1',
        student_id: 'UG/2023/CS/0012',
        name: 'Ishara De Silva',
        email: 'ishara.d@university.edu',
        faculty: 'Faculty of Computing',
        role: 'President',
        club_id: 'club-sports',
        user_id: null,
        status: 'Active',
        requested_date: '15 Jan 2024',
      },
      {
        id: 'mem-2',
        student_id: 'UG/2024/CS/0142',
        name: 'Nethmi Perera',
        email: 'nethmi.p@university.edu',
        faculty: 'Faculty of Computing',
        role: 'Secretary (Authorized Organizer)',
        club_id: 'club-sports',
        user_id: '11111111-1111-4111-8111-000000000001',
        status: 'Active',
        requested_date: '18 Feb 2024',
      },
      {
        id: 'mem-3',
        student_id: 'UG/2023/MG/0199',
        name: 'Chamod Perera',
        email: 'chamod.p@university.edu',
        faculty: 'Faculty of Management',
        role: 'Treasurer',
        club_id: 'club-sports',
        user_id: '11111111-1111-4111-8111-000000000003',
        status: 'Active',
        requested_date: '10 Feb 2024',
      },
      {
        id: 'mem-req-1',
        student_id: 'UG/2025/CS/0118',
        name: 'Ravindu Senanayake',
        email: 'ravindu.s@university.edu',
        faculty: 'Faculty of Computing',
        role: 'General Member',
        club_id: 'club-sports',
        user_id: null,
        status: 'Pending',
        requested_date: '08 Nov 2026',
      },
      {
        id: 'mem-req-2',
        student_id: 'UG/2025/EN/0302',
        name: 'Tharushi Gunawardena',
        email: 'tharushi.g@university.edu',
        faculty: 'Faculty of Engineering',
        role: 'General Member',
        club_id: 'club-sports',
        user_id: null,
        status: 'Pending',
        requested_date: '07 Nov 2026',
      },
      {
        id: 'mem-req-3',
        student_id: 'UG/2025/SC/0076',
        name: 'Malith Gunasekara',
        email: 'malith.g@university.edu',
        faculty: 'Faculty of Science',
        role: 'General Member',
        club_id: 'club-sports',
        user_id: null,
        status: 'Pending',
        requested_date: '06 Nov 2026',
      },
      {
        id: 'mem-req-4',
        student_id: 'UG/2024/MG/0211',
        name: 'Dinuka Peiris',
        email: 'dinuka.p@university.edu',
        faculty: 'Faculty of Management',
        role: 'General Member',
        club_id: 'club-sports',
        user_id: null,
        status: 'Pending',
        requested_date: '05 Nov 2026',
      },
    ],
    committee_actions: [
      {
        id: 'act-1091',
        code: 'PROP-1091',
        item_title: 'Badminton Coaching Clinic',
        club_name: 'Sports Club',
        assigned_role: 'Treasurer',
        assigned_role_action: 'Treasurer Budget Sign-off',
        signed_count: 4,
        total_seats: 5,
        my_status: 'Pending',
        budget: 18000,
        date: '22 Nov 2026',
        venue: 'Main Indoor Hall',
        submitted_by: 'Nethmi Perera (Authorized Organizer)',
        line_items: [
          { label: 'Feather Shuttlecocks (6 tubes)', amount: 12000 },
          { label: 'First-Aid & Safety Kit Refill', amount: 6000 },
        ],
        seats: [
          { seat_number: 1, role: 'President', name: 'Ishara De Silva', status: 'Signed', signed_at: '06 Nov 2026' },
          { seat_number: 2, role: 'Vice President', name: 'Dilani Perera', status: 'Signed', signed_at: '06 Nov 2026' },
          { seat_number: 3, role: 'Secretary', name: 'Nethmi Perera', status: 'Signed', signed_at: '05 Nov 2026' },
          { seat_number: 4, role: 'Treasurer', name: 'Chamod Perera', status: 'Pending' },
          { seat_number: 5, role: 'Asst. Treasurer', name: 'Roshan Silva', status: 'Signed', signed_at: '07 Nov 2026' },
        ],
      },
      {
        id: 'act-1098',
        code: 'PROP-1098',
        item_title: 'Table Tennis Open Tournament',
        club_name: 'Sports Club',
        assigned_role: 'Committee Decision-Maker',
        assigned_role_action: 'Proposal Endorsement Vote',
        signed_count: 3,
        total_seats: 5,
        my_status: 'Pending',
        budget: 24500,
        date: '08 Dec 2026',
        venue: 'Indoor Gymnasium · Main Hall',
        submitted_by: 'Ishara De Silva (President)',
        line_items: [
          { label: 'Table Tennis Balls & Net Replacements', amount: 14500 },
          { label: 'Certificates & Medals', amount: 10000 },
        ],
        seats: [
          { seat_number: 1, role: 'President', name: 'Ishara De Silva', status: 'Signed', signed_at: '08 Nov 2026' },
          { seat_number: 2, role: 'Vice President', name: 'Dilani Perera', status: 'Signed', signed_at: '08 Nov 2026' },
          { seat_number: 3, role: 'Secretary', name: 'Nethmi Perera', status: 'Signed', signed_at: '08 Nov 2026' },
          { seat_number: 4, role: 'Treasurer', name: 'Chamod Perera', status: 'Pending' },
          { seat_number: 5, role: 'Asst. Treasurer', name: 'Roshan Silva', status: 'Pending' },
        ],
      },
      {
        id: 'act-1084',
        code: 'PROP-1084',
        item_title: 'Annual Athletics Meet 2026',
        club_name: 'Sports Club',
        assigned_role: 'Treasurer',
        assigned_role_action: 'Treasurer Budget Sign-off',
        signed_count: 5,
        total_seats: 5,
        my_status: 'Signed',
        budget: 85000,
        date: '12 Dec 2026',
        venue: 'University Main Athletics Track',
        submitted_by: 'Kavinda Silva (Coordinator endorsed)',
        line_items: [
          { label: 'Track Reservation Fee & Timing Equipment', amount: 45000 },
          { label: 'Medical Standby & Hydration Unit', amount: 25000 },
          { label: 'Trophies and Participant Bibs', amount: 15000 },
        ],
        seats: [
          { seat_number: 1, role: 'President', name: 'Ishara De Silva', status: 'Signed', signed_at: '01 Nov 2026' },
          { seat_number: 2, role: 'Vice President', name: 'Dilani Perera', status: 'Signed', signed_at: '01 Nov 2026' },
          { seat_number: 3, role: 'Secretary', name: 'Nethmi Perera', status: 'Signed', signed_at: '01 Nov 2026' },
          { seat_number: 4, role: 'Treasurer', name: 'Chamod Perera', status: 'Signed', signed_at: '02 Nov 2026' },
          { seat_number: 5, role: 'Asst. Treasurer', name: 'Roshan Silva', status: 'Signed', signed_at: '01 Nov 2026' },
        ],
      },
    ],
    authority_decisions: [
      {
        id: 'dec-1',
        code: 'PROP-1062',
        event_title: 'University Indoor Games Day',
        club_name: 'Sports Club',
        date: '24 Oct 2026',
        outcome: 'Approved',
        remarks: 'Main Hall booking confirmed. Adequate first-aid responder coverage validated.',
        actor_email: 'maheshika.p@university.edu',
      },
      {
        id: 'dec-2',
        code: 'PROP-1055',
        event_title: 'Applied AI & Data Symposium',
        club_name: 'IEEE Student Branch',
        date: '19 Oct 2026',
        outcome: 'Approved',
        remarks:
          'Senate Auditorium approved. Security access list approved for external guest speakers.',
        actor_email: 'maheshika.p@university.edu',
      },
      {
        id: 'dec-3',
        code: 'PROP-1041',
        event_title: 'Off-Campus Photography Expedition',
        club_name: 'Photography Society',
        date: '11 Oct 2026',
        outcome: 'Returned',
        remarks:
          'Requested transport insurance letter and verified parent consent forms for excursion.',
        actor_email: 'maheshika.p@university.edu',
      },
    ],
    external_verifications: [
      {
        id: 'ver-1',
        proposal_id: 'prop-1084',
        proposal_code: 'PROP-1084',
        event_title: 'Annual Athletics Meet 2026',
        club_name: 'University Sports Council',
        issuer: 'Sri Lanka Athletics Medical & Stadium Board',
        reference_no: 'SLAM-2026-882',
        document_name: 'Stadium_Medical_Clearance_Letter.pdf',
        submitted_at: '03 Nov 2026',
        status: 'Pending Verification',
      },
      {
        id: 'ver-2',
        proposal_id: 'prop-1094',
        proposal_code: 'PROP-1094',
        event_title: 'Inter-University Robotics Hackathon',
        club_name: 'Robotics Society',
        issuer: 'LankaTech Hardware Sponsors Pvt Ltd',
        reference_no: 'MoU-TECH-409',
        document_name: 'External_Sponsor_Safety_MoU.pdf',
        submitted_at: '09 Nov 2026',
        status: 'Pending Verification',
      },
    ],
    official_clubs: [
      {
        id: 'rec-1',
        code: 'CLB-01',
        name: 'Sports Club',
        coordinator: 'Dr. Kavinda Silva',
        committee_status: '5/5 Verified',
        status: 'Active',
      },
      {
        id: 'rec-2',
        code: 'CLB-04',
        name: 'IEEE Student Branch',
        coordinator: 'Dr. Kavinda Silva',
        committee_status: '5/5 Verified',
        status: 'Active',
      },
      {
        id: 'rec-3',
        code: 'CLB-07',
        name: 'Robotics Society',
        coordinator: 'Dr. Kavinda Silva',
        committee_status: '5/5 Verified',
        status: 'Active',
      },
      {
        id: 'rec-4',
        code: 'CLB-18',
        name: 'Astronomy & Space Club',
        coordinator: 'Prof. Nalin Wickrama',
        committee_status: '3/5 Pending',
        status: 'Charter Pending',
      },
    ],
    role_assignments: [
      {
        id: 'role-1',
        name: 'Dr. Kavinda Silva',
        identifier: 'STAFF/FAC/ENG/0042',
        email: 'kavinda.s@university.edu',
        user_id: '11111111-1111-4111-8111-000000000004',
        role_definition_id: 'sys-coordinator',
        role: 'Lecturer Coordinator',
        scope: 'Sports, IEEE, Robotics',
        status: 'Active',
      },
      {
        id: 'role-2',
        name: 'Prof. Maheshika Perera',
        identifier: 'AUTH/DSA/001',
        email: 'maheshika.p@university.edu',
        user_id: '11111111-1111-4111-8111-000000000005',
        role_definition_id: 'sys-authority',
        role: 'Higher University Authority',
        scope: 'Dean of Student Affairs',
        status: 'Active',
      },
      {
        id: 'role-3',
        name: 'Rohan Jayawardena',
        identifier: 'STAFF/VER/0011',
        email: 'rohan.v@university.edu',
        user_id: '11111111-1111-4111-8111-000000000006',
        role_definition_id: 'sys-verification',
        role: 'External Verification Staff',
        scope: 'External Clearance',
        status: 'Active',
      },
      {
        id: 'role-4',
        name: 'Nethmi Perera',
        identifier: 'UG/2024/CS/0142',
        email: 'organizer@university.edu',
        user_id: '11111111-1111-4111-8111-000000000002',
        role_definition_id: 'sys-organizer',
        role: 'Authorized Club Organizer',
        scope: 'Sports Club (CLB-01)',
        status: 'Officer Permission',
      },
    ],
    payment_merchants: [
      {
        id: 'merch-1',
        name: 'PayHere University Gateway',
        description: 'Visa, Mastercard, and Campus Wallet · Auto-refund API enabled',
        status: 'Live',
        settlement: 'Settlement: Bank of Ceylon · T+1',
      },
      {
        id: 'merch-2',
        name: 'LankaQR Campus Account',
        description: 'Instant QR bank transfers for event & membership fees',
        status: 'Live',
        settlement: "Settlement: People's Bank · Instant",
      },
    ],
    qr_devices: [
      {
        id: 'dev-1',
        device_id: 'DEV-QR-014',
        hardware_officer: 'Galaxy Tab A9 · Nethmi Perera',
        assigned_event: 'University Indoor Games Day 2026',
        status: 'Authorized',
      },
      {
        id: 'dev-2',
        device_id: 'DEV-QR-011',
        hardware_officer: 'iPhone 14 · Ashan Perera',
        assigned_event: 'Applied AI & Data Symposium',
        status: 'Authorized',
      },
    ],
    audit_logs: [
      {
        id: 'AUD-9941',
        timestamp: '08 Nov 2026 · 14:22',
        actor: 'Amila Dissanayake',
        action: 'Assigned Organizer Permission',
        target: 'UG/2024/CS/0142',
      },
      {
        id: 'AUD-9938',
        timestamp: '08 Nov 2026 · 11:05',
        actor: 'Amila Dissanayake',
        action: 'Paired QR Scanner Device',
        target: 'DEV-QR-014',
      },
      {
        id: 'AUD-9935',
        timestamp: '07 Nov 2026 · 16:40',
        actor: 'Dr. Kavinda Silva',
        action: 'Routed Proposal to Dean',
        target: 'PROP-1084',
      },
      {
        id: 'AUD-9932',
        timestamp: '07 Nov 2026 · 09:15',
        actor: 'System Gateway',
        action: 'Processed Refund Batch (LKR 12,500)',
        target: 'MERCH-PH-001',
      },
    ],
    student_roster: [
      {
        id: 'ros-1',
        student_id: 'UG/2024/CS/0142',
        full_name: 'Nethmi Perera',
        email: 'nethmi.p@university.edu',
        faculty: 'Faculty of Computing',
        status: 'Verified',
      },
      {
        id: 'ros-2',
        student_id: 'UG/2023/MG/0088',
        full_name: 'Chamod Perera',
        email: 'chamod.p@university.edu',
        faculty: 'Faculty of Management',
        status: 'Verified',
      },
      {
        id: 'ros-3',
        student_id: 'UG/2024/CS/0215',
        full_name: 'Dilshan Fernando',
        email: 'dilshan.f@university.edu',
        faculty: 'Faculty of Computing',
        status: 'Verified',
      },
      {
        id: 'ros-4',
        student_id: 'UG/2025/MG/0044',
        full_name: 'Sajini Wickramasinghe',
        email: 'sajini.w@university.edu',
        faculty: 'Faculty of Management',
        status: 'Pending Review',
      },
    ],
    club_posts: [
      {
        id: 'post-1',
        club_id: 'club-sports',
        club_name: 'University Sports Council',
        title: 'Indoor Gymnasium Extended Hours',
        content:
          'Open until 10:00 PM daily for registered student athletes during championship prep.',
        audience: 'All Students',
        status: 'Published',
        created_at: '22 Nov 2026',
      },
      {
        id: 'post-2',
        club_id: 'club-ieee',
        club_name: 'IEEE Student Branch',
        title: 'Call for HackUCSC 2026 Volunteers',
        content:
          'Sign up at Lab 03 before Friday 4:00 PM to join the logistics crew.',
        audience: 'Members Only',
        status: 'Published',
        created_at: '23 Nov 2026',
      },
    ],
    attendance_logs: [
      {
        id: 'scan-1',
        event_id: 'evt-1',
        event_title: 'University Indoor Games Day 2026',
        reg_code: 'REG-88099',
        student_name: 'Hasitha Senarath',
        student_id: 'UG/2023/CS/0440',
        device_id: 'DEV-QR-014',
        scanned_at: '08:42 AM',
        outcome: 'Verified',
        message: 'Student identity confirmed. Attendance check-in recorded.',
      },
    ],
    support_requests: [
      {
        id: 'sup-1',
        user_email: 'nethmi.p@university.edu',
        category: 'Device Transfer',
        subject: 'Transfer attendance device binding from Pixel 7 to Pixel 8 Pro',
        status: 'Open',
        created_at: '24 Nov 2026',
        response: null,
      },
    ],
    qr_nonces: [],
    proposal_stage_decisions: [],
    coordinator_decisions: [],
  };
}

function loadStore(): Map<string, Row[]> {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, Row[]>;
        const map = new Map<string, Row[]>();
        for (const [k, v] of Object.entries(parsed)) {
          if (Array.isArray(v)) map.set(k, v);
        }
        const systemRoleDefs = buildSystemRoleDefinitions();
        const existingRoleDefs = map.get('role_definitions') ?? [];
        const existingIds = new Set(existingRoleDefs.map((r) => String(r.id)));
        const mergedRoleDefs = [
          ...systemRoleDefs.filter((r) => !existingIds.has(String(r.id))),
          ...existingRoleDefs,
        ];
        map.set('role_definitions', mergedRoleDefs);
        const existingProfiles = map.get('profiles');
        if (existingProfiles) {
          map.set(
            'profiles',
            existingProfiles.map((p) => ({
              ...p,
              custom_role_id: p.custom_role_id ?? null,
            }))
          );
        }
        return map;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  const seed = buildSeedTables();
  return new Map<string, Row[]>(Object.entries(seed));
}

function persistStore(tables: Map<string, Row[]>) {
  try {
    if (typeof localStorage !== 'undefined') {
      const obj: Record<string, Row[]> = {};
      tables.forEach((rows, key) => {
        obj[key] = rows;
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    }
  } catch {
    // Ignore quota / private browsing errors
  }
}

function cloneValue<T>(val: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(val);
  }
  return JSON.parse(JSON.stringify(val)) as T;
}

function makeAuthUserFromEmail(email: string) {
  const clean = email.trim().toLowerCase();
  const preset = defaultAccounts[clean];
  return {
    id: preset?.id || `local-${clean}`,
    email: clean,
    email_confirmed_at: new Date().toISOString(),
    user_metadata: {
      full_name: preset?.name || clean.split('@')[0],
      student_id: preset?.student_id,
      faculty: preset?.faculty,
      role: preset?.role || 'student',
    },
    aud: 'authenticated',
    created_at: new Date().toISOString(),
  };
}

export function createLocalSupabaseClient(): SupabaseClient {
  const tables = loadStore();
  const authListeners = new Set<(event: string, session: unknown) => void>();

  const getTable = (name: string): Row[] => {
    if (!tables.has(name)) {
      tables.set(name, []);
    }
    return tables.get(name)!;
  };

  const getSessionEmail = (): string | null => {
    try {
      const email =
        typeof localStorage !== 'undefined' ? localStorage.getItem(SESSION_KEY) : null;
      return email ? email.trim().toLowerCase() : null;
    } catch {
      return null;
    }
  };

  const getSessionProfile = (email: string | null): Row | null => {
    if (!email) return null;
    return getTable('profiles').find((p) => String(p.email ?? '').toLowerCase() === email) ?? null;
  };

  const resolveSessionRole = (email: string | null): string | null => {
    if (!email) return null;
    const profile = getSessionProfile(email);
    if (!profile) return 'anonymous';
    if (profile.custom_role_id !== null && profile.custom_role_id !== undefined) {
      const def = getTable('role_definitions').find((rd) => rd.id === profile.custom_role_id);
      if (!def || def.is_active === false || def.base_workspace === 'admin') {
        return 'inactive_custom_role';
      }
      return String(def.base_workspace);
    }
    return String(profile.role || 'student');
  };

  const makeError = (message: string, code = 'P0001', status = 400) => ({
    data: null,
    error: { code, message },
    count: null,
    status,
  });

  const validateRoleDefInsert = (item: Row, existingRows: Row[]) => {
    const name = String(item.name ?? '').trim();
    const description = String(item.description ?? '').trim();
    const baseWorkspace = String(item.base_workspace ?? '');
    const isSystem = Boolean(item.is_system);
    if (isSystem) {
      return { error: makeError('System roles cannot be created via client operations.') };
    }
    if (baseWorkspace === 'admin') {
      return { error: makeError('Custom roles cannot use admin as base_workspace.') };
    }
    if (!ALLOWED_CUSTOM_WORKSPACES.has(baseWorkspace)) {
      return { error: makeError('Invalid base_workspace for custom role.') };
    }
    if (!name) {
      return { error: makeError('Role name is required.') };
    }
    if (!description) {
      return { error: makeError('Role description is required.') };
    }
    if (existingRows.some((r) => String(r.name ?? '').trim().toLowerCase() === name.toLowerCase())) {
      return { error: makeError('Role name already exists.', '23505', 409) };
    }
    const now = new Date().toISOString();
    return {
      row: {
        ...cloneValue(item),
        name,
        description,
        base_workspace: baseWorkspace,
        is_system: false,
        is_active: item.is_active === undefined ? true : Boolean(item.is_active),
        created_at: item.created_at ?? now,
        updated_at: now,
      } as Row,
    };
  };

  const validateRoleDefUpdate = (oldRow: Row, patch: Row, existingRows: Row[]) => {
    if (oldRow.is_system === true) {
      return { error: makeError('System roles are locked and cannot be modified.') };
    }
    if ('id' in patch && patch.id !== oldRow.id) {
      return { error: makeError('Role id cannot be changed.') };
    }
    if ('is_system' in patch && Boolean(patch.is_system) !== Boolean(oldRow.is_system)) {
      return { error: makeError('System role flag cannot be changed.') };
    }
    if ('base_workspace' in patch && patch.base_workspace !== oldRow.base_workspace) {
      return { error: makeError('base_workspace cannot be changed after a role is created.') };
    }
    const nextPatch = cloneValue(patch);
    if ('name' in nextPatch) {
      const name = String(nextPatch.name ?? '').trim();
      if (!name) {
        return { error: makeError('Role name is required.') };
      }
      if (
        existingRows.some(
          (r) =>
            r.id !== oldRow.id &&
            String(r.name ?? '').trim().toLowerCase() === name.toLowerCase()
        )
      ) {
        return { error: makeError('Role name already exists.', '23505', 409) };
      }
      nextPatch.name = name;
    }
    if ('description' in nextPatch) {
      const description = String(nextPatch.description ?? '').trim();
      if (!description) {
        return { error: makeError('Role description is required.') };
      }
      nextPatch.description = description;
    }
    nextPatch.updated_at = new Date().toISOString();
    return { patch: nextPatch };
  };

  const validateProfileCustomRole = (nextRow: Row, checkActive: boolean) => {
    const customRoleId = nextRow.custom_role_id ?? null;
    if (customRoleId === null) return null;
    const def = getTable('role_definitions').find((rd) => rd.id === customRoleId);
    if (!def) {
      return makeError('Referenced custom role does not exist.');
    }
    if (def.is_system === true) {
      return makeError('profiles.custom_role_id cannot reference a system role.');
    }
    if (def.base_workspace === 'admin') {
      return makeError('Custom roles cannot grant the admin workspace.');
    }
    if (checkActive && def.is_active === false) {
      return makeError('Cannot assign an inactive custom role.');
    }
    if (nextRow.role !== def.base_workspace) {
      return makeError('profiles.role must match custom role base_workspace.');
    }
    return null;
  };

  const makeBuilder = (tableName: string) => {
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: Row | Row[] | null = null;
    let countMode = false;
    let headMode = false;
    const filters: Array<(row: Row) => boolean> = [];
    let orderBy: { col: string; ascending: boolean } | null = null;
    let limitCount: number | null = null;
    let singleMode = false;

    const matchOr = (expr: string) => (row: Row) => {
      const clauses = expr.split(',');
      return clauses.some((clause) => {
        const eqMatch = clause.trim().match(/^([^.]+)\.eq\.(.+)$/);
        if (eqMatch) return String(row[eqMatch[1]] ?? '') === eqMatch[2];
        const nullMatch = clause.trim().match(/^([^.]+)\.is\.null$/);
        if (nullMatch) return row[nullMatch[1]] === null || row[nullMatch[1]] === undefined;
        return false;
      });
    };

    const execute = async (): Promise<{
      data: unknown;
      error: { code?: string; message: string } | null;
      count: number | null;
      status: number;
    }> => {
      const sessionEmail = getSessionEmail();
      const sessionRole = resolveSessionRole(sessionEmail);
      const sessionProfile = getSessionProfile(sessionEmail);

      if (sessionRole === 'inactive_custom_role') {
        return makeError('Access blocked: assigned custom role is inactive.', '42501', 403);
      }

      const rows = getTable(tableName);

      if (op === 'insert') {
        const items = Array.isArray(payload) ? payload : payload ? [payload] : [];
        if (tableName === 'role_definitions') {
          if (sessionEmail !== null && sessionRole !== 'admin') {
            return makeError('Only Central Admin can manage role definitions.', '42501', 403);
          }
          const validated: Row[] = [];
          for (const item of items) {
            const check = validateRoleDefInsert(item, [...rows, ...validated]);
            if (check.error) return check.error;
            validated.push(check.row!);
          }
          rows.unshift(...validated);
          persistStore(tables);
          return {
            data: singleMode ? validated[0] ?? null : validated,
            error: null,
            count: validated.length,
            status: 201,
          };
        }
        if (tableName === 'role_assignments' && sessionEmail !== null && sessionRole !== 'admin') {
          return makeError('Only Central Admin can manage role assignments.', '42501', 403);
        }
        if (tableName === 'profiles') {
          const normalized: Row[] = [];
          for (const item of items) {
            const candidate: Row = {
              ...cloneValue(item),
              custom_role_id: item.custom_role_id ?? null,
            };
            if (sessionEmail !== null && sessionRole !== 'admin') {
              if (candidate.role !== 'student' || candidate.custom_role_id !== null) {
                return makeError('Only Central Admin can assign roles or custom roles.', '42501', 403);
              }
            }
            const refErr = validateProfileCustomRole(candidate, true);
            if (refErr) return refErr;
            normalized.push(candidate);
          }
          rows.unshift(...normalized);
          persistStore(tables);
          return {
            data: singleMode ? normalized[0] ?? null : normalized,
            error: null,
            count: normalized.length,
            status: 201,
          };
        }
        if (tableName === 'qr_nonces') {
          for (const item of items) {
            if (rows.some((r) => r.nonce === item.nonce)) {
              return {
                data: null,
                error: { code: '23505', message: 'duplicate key value violates unique constraint' },
                count: null,
                status: 409,
              };
            }
          }
        }
        const inserted = items.map((item) => cloneValue(item));
        rows.unshift(...inserted);
        persistStore(tables);
        return {
          data: singleMode ? inserted[0] ?? null : inserted,
          error: null,
          count: inserted.length,
          status: 201,
        };
      }

      if (op === 'upsert') {
        const items = Array.isArray(payload) ? payload : payload ? [payload] : [];
        if (tableName === 'role_definitions') {
          if (sessionEmail !== null && sessionRole !== 'admin') {
            return makeError('Only Central Admin can manage role definitions.', '42501', 403);
          }
          const working = rows.map((r) => cloneValue(r));
          const upserted: Row[] = [];
          for (const item of items) {
            const idx = working.findIndex((r) => r.id !== undefined && r.id === item.id);
            if (idx >= 0) {
              const check = validateRoleDefUpdate(working[idx], item, working);
              if (check.error) return check.error;
              working[idx] = { ...working[idx], ...check.patch! };
              upserted.push(working[idx]);
            } else {
              const check = validateRoleDefInsert(item, working);
              if (check.error) return check.error;
              working.unshift(check.row!);
              upserted.push(check.row!);
            }
          }
          tables.set(tableName, working);
          persistStore(tables);
          return {
            data: singleMode ? upserted[0] ?? null : upserted,
            error: null,
            count: upserted.length,
            status: 200,
          };
        }
        if (tableName === 'role_assignments' && sessionEmail !== null && sessionRole !== 'admin') {
          return makeError('Only Central Admin can manage role assignments.', '42501', 403);
        }
        if (tableName === 'profiles') {
          const working = rows.map((r) => cloneValue(r));
          const upserted: Row[] = [];
          for (const item of items) {
            const idx = working.findIndex((r) => r.id !== undefined && r.id === item.id);
            if (idx >= 0) {
              const existing = working[idx];
              const nextRow: Row = {
                ...existing,
                ...cloneValue(item),
                custom_role_id:
                  'custom_role_id' in item ? item.custom_role_id ?? null : existing.custom_role_id ?? null,
              };
              const roleChanged = nextRow.role !== existing.role;
              const customRoleChanged =
                (nextRow.custom_role_id ?? null) !== (existing.custom_role_id ?? null);
              if (sessionEmail !== null && sessionRole !== 'admin' && (roleChanged || customRoleChanged)) {
                return makeError(
                  'Only Central Admin can modify profiles.role or profiles.custom_role_id.',
                  '42501',
                  403
                );
              }
              const refErr = validateProfileCustomRole(nextRow, customRoleChanged);
              if (refErr) return refErr;
              working[idx] = nextRow;
              upserted.push(working[idx]);
            } else {
              const candidate: Row = {
                ...cloneValue(item),
                custom_role_id: item.custom_role_id ?? null,
              };
              if (sessionEmail !== null && sessionRole !== 'admin') {
                if (candidate.role !== 'student' || candidate.custom_role_id !== null) {
                  return makeError('Only Central Admin can assign roles or custom roles.', '42501', 403);
                }
              }
              const refErr = validateProfileCustomRole(candidate, true);
              if (refErr) return refErr;
              working.unshift(candidate);
              upserted.push(candidate);
            }
          }
          tables.set(tableName, working);
          persistStore(tables);
          return {
            data: singleMode ? upserted[0] ?? null : upserted,
            error: null,
            count: upserted.length,
            status: 200,
          };
        }
        const upserted: Row[] = [];
        for (const item of items) {
          const cloned = cloneValue(item);
          const idx = rows.findIndex((r) => r.id !== undefined && r.id === cloned.id);
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...cloned };
            upserted.push(rows[idx]);
          } else {
            rows.unshift(cloned);
            upserted.push(cloned);
          }
        }
        persistStore(tables);
        return {
          data: singleMode ? upserted[0] ?? null : upserted,
          error: null,
          count: upserted.length,
          status: 200,
        };
      }

      let matched = rows.filter((r) => filters.every((fn) => fn(r)));

      if (op === 'update') {
        const patch = (payload || {}) as Row;
        if (tableName === 'role_definitions') {
          if (sessionEmail !== null && sessionRole !== 'admin') {
            return makeError('Only Central Admin can manage role definitions.', '42501', 403);
          }
          const planned: Array<{ row: Row; patch: Row }> = [];
          const working = rows.map((r) => cloneValue(r));
          for (const row of matched) {
            const idx = working.findIndex((r) => r.id === row.id);
            const check = validateRoleDefUpdate(working[idx], patch, working);
            if (check.error) return check.error;
            working[idx] = { ...working[idx], ...check.patch! };
            planned.push({ row, patch: check.patch! });
          }
          for (const item of planned) {
            Object.assign(item.row, item.patch);
          }
          persistStore(tables);
          return {
            data: singleMode ? matched[0] ?? null : matched.map((m) => cloneValue(m)),
            error: null,
            count: matched.length,
            status: 200,
          };
        }
        if (tableName === 'role_assignments' && sessionEmail !== null && sessionRole !== 'admin') {
          return makeError('Only Central Admin can manage role assignments.', '42501', 403);
        }
        if (tableName === 'profiles') {
          const planned: Array<{ row: Row; nextPatch: Row }> = [];
          for (const row of matched) {
            const nextPatch = cloneValue(patch);
            const roleChanged = 'role' in nextPatch && nextPatch.role !== row.role;
            const customRoleChanged =
              'custom_role_id' in nextPatch &&
              (nextPatch.custom_role_id ?? null) !== (row.custom_role_id ?? null);
            if (sessionEmail !== null && sessionRole !== 'admin' && (roleChanged || customRoleChanged)) {
              return makeError(
                'Only Central Admin can modify profiles.role or profiles.custom_role_id.',
                '42501',
                403
              );
            }
            const nextRow: Row = {
              ...row,
              ...nextPatch,
              custom_role_id:
                'custom_role_id' in nextPatch ? nextPatch.custom_role_id ?? null : row.custom_role_id ?? null,
            };
            const refErr = validateProfileCustomRole(nextRow, customRoleChanged);
            if (refErr) return refErr;
            planned.push({ row, nextPatch });
          }
          for (const item of planned) {
            Object.assign(item.row, item.nextPatch);
          }
          persistStore(tables);
          return {
            data: singleMode ? matched[0] ?? null : matched.map((m) => cloneValue(m)),
            error: null,
            count: matched.length,
            status: 200,
          };
        }
        for (const row of matched) {
          Object.assign(row, cloneValue(patch));
        }
        persistStore(tables);
        return {
          data: singleMode ? matched[0] ?? null : matched.map((m) => cloneValue(m)),
          error: null,
          count: matched.length,
          status: 200,
        };
      }

      if (op === 'delete') {
        if (tableName === 'role_definitions') {
          if (sessionEmail !== null && sessionRole !== 'admin') {
            return makeError('Only Central Admin can manage role definitions.', '42501', 403);
          }
          const profiles = getTable('profiles');
          const assignments = getTable('role_assignments');
          for (const row of matched) {
            if (row.is_system === true) {
              return makeError('System roles are locked and cannot be deleted.');
            }
            if (profiles.some((p) => p.custom_role_id === row.id)) {
              return makeError('Cannot delete a custom role assigned to existing profiles.');
            }
            if (assignments.some((a) => a.role_definition_id === row.id)) {
              return makeError('Cannot delete a custom role referenced by role assignments.');
            }
          }
        }
        if (tableName === 'role_assignments' && sessionEmail !== null && sessionRole !== 'admin') {
          return makeError('Only Central Admin can manage role assignments.', '42501', 403);
        }
        if (tableName === 'profiles' && sessionEmail !== null && sessionRole !== 'admin') {
          return makeError('Only Central Admin can delete profiles.', '42501', 403);
        }
        const remaining = rows.filter((r) => !filters.every((fn) => fn(r)));
        tables.set(tableName, remaining);
        persistStore(tables);
        return {
          data: matched.map((m) => cloneValue(m)),
          error: null,
          count: matched.length,
          status: 200,
        };
      }

      if (tableName === 'role_assignments' && sessionEmail !== null && sessionRole !== 'admin') {
        matched = matched.filter(
          (row) =>
            (sessionProfile?.id !== undefined && row.user_id === sessionProfile.id) ||
            String(row.email ?? '').toLowerCase() === sessionEmail
        );
      }

      // SELECT
      const total = matched.length;
      if (headMode) {
        return {
          data: null,
          error: null,
          count: countMode ? total : null,
          status: 200,
        };
      }

      let result = matched.map((r) => cloneValue(r));
      if (orderBy) {
        const { col, ascending } = orderBy;
        result.sort((a, b) => {
          const av = a[col];
          const bv = b[col];
          if (av === bv) return 0;
          if (av === null || av === undefined) return 1;
          if (bv === null || bv === undefined) return -1;
          const cmp = String(av).localeCompare(String(bv));
          return ascending ? cmp : -cmp;
        });
      }
      if (limitCount !== null) {
        result = result.slice(0, limitCount);
      }
      return {
        data: singleMode ? result[0] ?? null : result,
        error: null,
        count: countMode ? total : null,
        status: 200,
      };
    };

    const builder = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.count) countMode = true;
        if (opts?.head) headMode = true;
        return builder;
      },
      insert(rowsIn: Row | Row[]) {
        op = 'insert';
        payload = rowsIn;
        return builder;
      },
      update(patch: Row) {
        op = 'update';
        payload = patch;
        return builder;
      },
      upsert(rowsIn: Row | Row[]) {
        op = 'upsert';
        payload = rowsIn;
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((row) => row[col] === val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        const set = new Set(vals);
        filters.push((row) => set.has(row[col]));
        return builder;
      },
      contains(col: string, val: unknown) {
        filters.push((row) => {
          const target = row[col];
          if (Array.isArray(target) && Array.isArray(val)) {
            return val.every((v) => target.includes(v));
          }
          return false;
        });
        return builder;
      },
      or(expr: string) {
        filters.push(matchOr(expr));
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderBy = { col, ascending: opts?.ascending !== false };
        return builder;
      },
      limit(n: number) {
        limitCount = n;
        return builder;
      },
      abortSignal(_signal: AbortSignal) {
        return builder;
      },
      maybeSingle() {
        singleMode = true;
        return execute();
      },
      then(
        onFulfilled?: (v: {
          data: unknown;
          error: { code?: string; message: string } | null;
          count: number | null;
          status: number;
        }) => unknown,
        onRejected?: (e: unknown) => unknown
      ) {
        return execute().then(onFulfilled, onRejected);
      },
    };

    return builder;
  };

  const client = {
    from: (tableName: string) => makeBuilder(tableName),
    rpc: async (fnName: string, params: Record<string, unknown> = {}) => {
      if (fnName === 'register_student_for_event') {
        if (resolveSessionRole(getSessionEmail()) === 'inactive_custom_role') {
          return {
            data: { success: false, error: 'Access blocked: account role is inactive or unauthorized.' },
            error: null,
          };
        }
        const events = getTable('events');
        const regs = getTable('registrations');
        const eventId = String(params.p_event_id ?? '');
        const ev = events.find((e) => e.id === eventId);
        if (!ev) return { data: { success: false, error: 'Event not found.' }, error: null };
        const regId = `reg-${Date.now()}`;
        const regCode = `REG-2026-${Math.floor(1000 + Math.random() * 9000)}`;
        const fee = Number(ev.fee ?? 0);
        const manual = Boolean(ev.manual_approval);
        const status = manual ? 'pending' : fee > 0 ? 'payment_pending' : 'confirmed';
        const reg: Row = {
          id: regId,
          reg_code: regCode,
          event_id: ev.id,
          event_title: ev.title,
          club_name: ev.club_name,
          user_id: params.p_user_id ?? null,
          user_name: params.p_user_name ?? 'Student',
          student_id: params.p_student_id ?? 'UG/2024/CS/0000',
          user_email: params.p_user_email ?? '',
          activity: params.p_activity ?? 'General',
          date: ev.start_date,
          time: ev.time,
          venue: ev.venue,
          status,
          fee,
          rejection_reason: null,
          image_url: ev.image_url,
          check_in_status: 'not_checked_in',
          checked_in_time: null,
          hold_expires_at:
            status === 'payment_pending' ? new Date(Date.now() + 10 * 60 * 1000).toISOString() : null,
        };
        regs.unshift(reg);
        ev.registered = Number(ev.registered ?? 0) + 1;
        persistStore(tables);
        return { data: { success: true, reg_id: regId, registration: reg }, error: null };
      }

      if (fnName === 'verify_payment_and_confirm') {
        const payments = getTable('payments');
        const regs = getTable('registrations');
        const txId = String(params.p_tx_id ?? '');
        const regId = String(params.p_reg_id ?? '');
        const tx = payments.find((p) => p.id === txId);
        if (tx) tx.status = 'Successful';
        const reg = regs.find((r) => r.id === regId);
        if (reg) {
          reg.status = 'confirmed';
          reg.hold_expires_at = null;
        }
        persistStore(tables);
        return { data: { success: true, status: 'Successful' }, error: null };
      }

      if (fnName === 'governance_authority_decide') {
        const sessionEmail = getSessionEmail();
        const sessionRole = resolveSessionRole(sessionEmail);
        const sessionProfile = getSessionProfile(sessionEmail);

        if (!sessionEmail || !sessionProfile || sessionRole === 'anonymous' || sessionRole === 'inactive_custom_role') {
          return {
            data: { success: false, error: 'Access blocked: account role is inactive or unauthorized.' },
            error: null,
          };
        }
        if (sessionRole === 'admin') {
          return {
            data: { success: false, error: 'Central Admin cannot decide Higher Authority seats.' },
            error: null,
          };
        }
        if (sessionRole !== 'authority' && sessionRole !== 'verification') {
          return {
            data: { success: false, error: 'Only Higher Authority or Verification Staff may decide this seat.' },
            error: null,
          };
        }

        const seatRaw = String(params.p_seat ?? '').trim();
        const seatNorm = seatRaw.toLowerCase();
        const externalSeatNorm = 'external-approval verification staff';
        if (!seatNorm) {
          return {
            data: { success: false, error: 'Authority seat identity is required.' },
            error: null,
          };
        }

        if (sessionRole === 'verification') {
          if (seatNorm !== externalSeatNorm) {
            return {
              data: {
                success: false,
                error: 'Verification staff may only decide the External-Approval Verification Staff seat.',
              },
              error: null,
            };
          }
        } else {
          if (seatNorm === externalSeatNorm) {
            return {
              data: {
                success: false,
                error: 'Higher Authority users cannot decide the External-Approval Verification Staff seat.',
              },
              error: null,
            };
          }
          const ownSeats = new Set<string>();
          const dept = String(sessionProfile.department ?? '').trim().toLowerCase();
          if (dept) ownSeats.add(dept);
          for (const ra of getTable('role_assignments')) {
            const belongs =
              ra.user_id === sessionProfile.id ||
              String(ra.email ?? '').toLowerCase() === sessionEmail;
            if (!belongs || ra.status !== 'Active') continue;
            for (const part of String(ra.scope ?? '').split(',')) {
              const token = part.trim().toLowerCase();
              if (token) ownSeats.add(token);
            }
          }
          if (!ownSeats.has(seatNorm)) {
            return {
              data: {
                success: false,
                error: `Seat "${seatRaw}" is not assigned to this authority user.`,
              },
              error: null,
            };
          }
        }

        const proposalId = String(params.p_proposal_id ?? '');
        const decision = String(params.p_decision ?? '');
        const remarks = String(params.p_remarks ?? '');
        const proposals = getTable('proposals');
        const prop = proposals.find((p) => p.id === proposalId);
        if (!prop) {
          return { data: { success: false, error: 'Proposal not found.' }, error: null };
        }
        if (prop.status !== 'Higher Authority') {
          return {
            data: {
              success: false,
              error: `Decision requires status "Higher Authority" (current: ${String(prop.status)}).`,
            },
            error: null,
          };
        }

        const primarySeats = Array.isArray(prop.authority_assignments)
          ? (prop.authority_assignments as unknown[]).map((s) => String(s).trim()).filter(Boolean)
          : [];
        const fallbackSeats = Array.isArray(prop.authorities)
          ? (prop.authorities as unknown[]).map((s) => String(s).trim()).filter(Boolean)
          : [];
        const seats = primarySeats.length > 0 ? primarySeats : fallbackSeats;
        const rev = Number(prop.current_revision ?? 1);

        if (!seats.some((s) => s.toLowerCase() === seatNorm)) {
          return {
            data: {
              success: false,
              error: `Seat "${seatRaw}" is not assigned to ${String(prop.code ?? proposalId)} rev #${rev}.`,
            },
            error: null,
          };
        }
        if (decision !== 'Approved' && decision !== 'Rejected' && decision !== 'Returned') {
          return { data: { success: false, error: 'Unknown decision.' }, error: null };
        }

        const existingDecisions = Array.isArray(prop.authority_decisions)
          ? (prop.authority_decisions as Row[])
          : [];
        const filteredDecisions = existingDecisions.filter(
          (d) =>
            !(
              String(d.authority ?? '').trim().toLowerCase() === seatNorm &&
              Number(d.revision_number) === rev
            )
        );
        const decidedAt = new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        const nextDecisions: Row[] = [
          ...filteredDecisions,
          {
            id: `adec-${Date.now()}`,
            proposal_id: proposalId,
            revision_number: rev,
            authority: seatRaw,
            decision: decision === 'Returned' ? 'Rejected' : decision,
            remarks,
            decided_by: String(sessionProfile.full_name || sessionRole),
            decided_at: decidedAt,
          },
        ];

        if (decision === 'Approved') {
          const seatSet = new Set(seats.map((s) => s.toLowerCase()));
          const approvedCount = nextDecisions.filter(
            (d) =>
              Number(d.revision_number) === rev &&
              d.decision === 'Approved' &&
              seatSet.has(String(d.authority ?? '').trim().toLowerCase())
          ).length;
          prop.authority_decisions = nextDecisions;
          if (approvedCount >= seats.length) {
            prop.status = 'Approved';
            prop.stage = 4;
            prop.stage_label = `Approved · unanimous ${approvedCount}/${seats.length} · Ready for Officer Publication`;
            prop.comment = remarks;
            persistStore(tables);
            return {
              data: { success: true, complete: true, approved: approvedCount, required: seats.length },
              error: null,
            };
          }
          prop.stage_label = `Stage 3: awaiting ${seats.length - approvedCount} more (${approvedCount}/${seats.length})`;
          persistStore(tables);
          return {
            data: { success: true, complete: false, approved: approvedCount, required: seats.length },
            error: null,
          };
        }

        if (decision === 'Returned') {
          prop.status = 'Revision Requested';
          prop.stage = 2;
          prop.stage_label = 'Revision Requested by Authority';
          prop.authority_decisions = nextDecisions;
          prop.comment = remarks;
          persistStore(tables);
          return { data: { success: true, returned: true }, error: null };
        }

        prop.status = 'Rejected';
        prop.authority_decisions = nextDecisions;
        prop.comment = remarks;
        persistStore(tables);
        return { data: { success: true, rejected: true }, error: null };
      }

      // Let governanceService use its standard table-level fallback path
      return {
        data: null,
        error: { code: 'PGRST202', message: `Could not find the function ${fnName}` },
      };
    },
    auth: {
      getUser: async () => {
        try {
          const email =
            typeof localStorage !== 'undefined' ? localStorage.getItem(SESSION_KEY) : null;
          if (!email) return { data: { user: null }, error: null };
          return { data: { user: makeAuthUserFromEmail(email) }, error: null };
        } catch {
          return { data: { user: null }, error: null };
        }
      },
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        const clean = email.trim().toLowerCase();
        if (!clean || password.length < 4) {
          return {
            data: { user: null, session: null },
            error: { message: 'Invalid campus email or password.' },
          };
        }
        const preset = defaultAccounts[clean];
        const profile = getTable('profiles').find((p) => String(p.email).toLowerCase() === clean);
        if (!preset && !profile) {
          return {
            data: { user: null, session: null },
            error: {
              message:
                'Account not found in local preview mode. Use a quick demo account or create a new student account.',
            },
          };
        }
        try {
          localStorage.setItem(SESSION_KEY, clean);
        } catch {
          // ignore
        }
        const user = makeAuthUserFromEmail(clean);
        const session = { user };
        authListeners.forEach((cb) => cb('SIGNED_IN', session));
        return { data: { user, session }, error: null };
      },
      signUp: async ({
        email,
        options,
      }: {
        email: string;
        password: string;
        options?: { data?: Record<string, unknown> };
      }) => {
        const clean = email.trim().toLowerCase();
        const meta = options?.data ?? {};
        const fullName = String(meta.full_name || clean.split('@')[0]);
        const initials = fullName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2);
        const id = `local-${Date.now()}`;
        const profiles = getTable('profiles');
        if (!profiles.some((p) => String(p.email).toLowerCase() === clean)) {
          profiles.unshift({
            id,
            email: clean,
            full_name: fullName,
            role: 'student',
            custom_role_id: null,
            student_id: String(meta.student_id || ''),
            faculty: String(meta.faculty || ''),
            avatar_initials: initials || 'ST',
            email_verified: true,
          });
          persistStore(tables);
        }
        try {
          localStorage.setItem(SESSION_KEY, clean);
        } catch {
          // ignore
        }
        const user = { ...makeAuthUserFromEmail(clean), id, user_metadata: meta };
        const session = { user };
        authListeners.forEach((cb) => cb('SIGNED_IN', session));
        return { data: { user, session }, error: null };
      },
      signOut: async () => {
        try {
          localStorage.removeItem(SESSION_KEY);
        } catch {
          // ignore
        }
        authListeners.forEach((cb) => cb('SIGNED_OUT', null));
        return { error: null };
      },
      resetPasswordForEmail: async () => ({ data: {}, error: null }),
      updateUser: async () => ({ data: { user: null }, error: null }),
      resend: async () => ({ data: {}, error: null }),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        authListeners.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                authListeners.delete(cb);
              },
            },
          },
        };
      },
    },
    storage: {
      from: () => ({
        upload: async (path: string) => ({ data: { path }, error: null }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: path } }),
      }),
    },
    channel: () => {
      const ch = {
        on: () => ch,
        subscribe: () => ch,
        unsubscribe: () => Promise.resolve('ok'),
      };
      return ch;
    },
    removeChannel: () => Promise.resolve('ok'),
  };

  return client as unknown as SupabaseClient;
}
