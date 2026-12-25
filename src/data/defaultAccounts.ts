export type UserRole =
  | 'student'
  | 'organizer'
  | 'committee'
  | 'coordinator'
  | 'authority'
  | 'verification'
  | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  available_roles: UserRole[];
  student_id?: string;
  staff_id?: string;
  faculty?: string;
  department?: string;
  avatar_initials: string;
  club_id?: string;
  club_name?: string;
  email_verified?: boolean;
  is_demo_session?: boolean;
  registered_device_name?: string;
  registered_device_date?: string;
  pref_registration?: boolean;
  pref_reminders?: boolean;
  pref_announcements?: boolean;
  custom_role_id?: string | null;
  custom_role_name?: string | null;
  custom_role_active?: boolean;
}

export const defaultAccounts: Record<string, UserProfile> = {
  'nethmi.p@university.edu': {
    id: '11111111-1111-4111-8111-000000000001',
    email: 'nethmi.p@university.edu',
    name: 'Nethmi Perera',
    role: 'student',
    available_roles: ['student'],
    student_id: 'UG/2024/CS/0142',
    faculty: 'Faculty of Computing',
    avatar_initials: 'NP',
    email_verified: true,
    registered_device_name: 'Google Pixel 8 Pro',
    registered_device_date: '12 Jan 2026',
    pref_registration: true,
    pref_reminders: true,
    pref_announcements: true,
  },
  'organizer@university.edu': {
    id: '11111111-1111-4111-8111-000000000002',
    email: 'organizer@university.edu',
    name: 'Nethmi Perera',
    role: 'organizer',
    available_roles: ['organizer', 'student'],
    student_id: 'UG/2024/CS/0142',
    faculty: 'Faculty of Computing',
    club_id: 'club-sports',
    club_name: 'University Sports Council',
    avatar_initials: 'NP',
    email_verified: true,
  },
  'chamod.p@university.edu': {
    id: '11111111-1111-4111-8111-000000000003',
    email: 'chamod.p@university.edu',
    name: 'Chamod Perera',
    role: 'committee',
    available_roles: ['committee', 'student'],
    student_id: 'UG/2023/MG/0088',
    faculty: 'Faculty of Management',
    club_id: 'club-sports',
    club_name: 'University Sports Council',
    avatar_initials: 'CP',
    email_verified: true,
  },
  'kavinda.s@university.edu': {
    id: '11111111-1111-4111-8111-000000000004',
    email: 'kavinda.s@university.edu',
    name: 'Dr. Kavinda Silva',
    role: 'coordinator',
    available_roles: ['coordinator'],
    staff_id: 'STAFF/ENG/0042',
    department: 'Faculty of Engineering',
    avatar_initials: 'KS',
    email_verified: true,
  },
  'maheshika.p@university.edu': {
    id: '11111111-1111-4111-8111-000000000005',
    email: 'maheshika.p@university.edu',
    name: 'Prof. Maheshika Perera',
    role: 'authority',
    available_roles: ['authority'],
    staff_id: 'AUTH/DSA/001',
    department: 'Dean of Student Affairs',
    avatar_initials: 'MP',
    email_verified: true,
  },
  'rohan.v@university.edu': {
    id: '11111111-1111-4111-8111-000000000006',
    email: 'rohan.v@university.edu',
    name: 'Rohan Jayawardena',
    role: 'verification',
    available_roles: ['verification'],
    staff_id: 'STAFF/VER/0011',
    department: 'External Verification Unit',
    avatar_initials: 'RJ',
    email_verified: true,
  },
  'amila.d@university.edu': {
    id: '11111111-1111-4111-8111-000000000007',
    email: 'amila.d@university.edu',
    name: 'Amila Dissanayake',
    role: 'admin',
    available_roles: ['admin'],
    staff_id: 'ADM/SYS/0089',
    department: 'Central Administration',
    avatar_initials: 'AD',
    email_verified: true,
  },
};
