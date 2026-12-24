import { TeamMemberSlot } from '../types';

export const TEAM_ID = import.meta.env.VITE_TEAM_ID || 'iitm-hackathon-2026';
export const USERNAME_EMAIL_DOMAIN =
  import.meta.env.VITE_USERNAME_EMAIL_DOMAIN || 'hacktrack.internal';

/**
 * Fixed predefined accounts for the four-member IIT Madras Hackathon team.
 * NO passwords are stored here. Passwords are created by each user via
 * Firebase Authentication during first-time account claiming (self-service).
 */
export const PREDEFINED_ACCOUNTS: TeamMemberSlot[] = [
  {
    username: 'Hyprpranav',
    normalizedUsername: 'hyprpranav',
    displayName: 'Hyprpranav',
    role: 'ADMIN',
    title: 'Admin',
    accentFrom: '#38bdf8',
    accentTo: '#6366f1',
    initials: 'HP',
  },
  {
    username: 'Divanishree',
    normalizedUsername: 'divanishree',
    displayName: 'Divanishree',
    role: 'TEAM_MEMBER',
    title: 'Team Member',
    accentFrom: '#a78bfa',
    accentTo: '#ec4899',
    initials: 'DS',
  },
  {
    username: 'Sivasankari',
    normalizedUsername: 'sivasankari',
    displayName: 'Sivasankari',
    role: 'TEAM_MEMBER',
    title: 'Team Member',
    accentFrom: '#22d3ee',
    accentTo: '#3b82f6',
    initials: 'SS',
  },
  {
    username: 'Sujin',
    normalizedUsername: 'sujin',
    displayName: 'Sujin',
    role: 'TEAM_MEMBER',
    title: 'Team Member',
    accentFrom: '#34d399',
    accentTo: '#06b6d4',
    initials: 'SJ',
  },
];

export const TASK_CATEGORIES = [
  'Frontend',
  'Backend',
  'AI / ML',
  'Database',
  'Design',
  'Testing',
  'Documentation',
  'Pitch & Demo',
  'DevOps',
] as const;

export const ALLOWED_ATTACHMENT_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
];

export const ALLOWED_REFLECTION_EXTENSIONS = [
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'txt', 'md', 'csv', 'json', 'doc', 'docx', 'pptx', 'zip',
];

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

// Permanent Shared Meeting Room (ONE fixed URL reused across all meetings)
export const MEETING_TIMEZONE = 'Asia/Kolkata';
export const JITSI_DOMAIN = import.meta.env.VITE_JITSI_DOMAIN || 'meet.jit.si';
export const JITSI_APP_ID = import.meta.env.VITE_JAAS_APP_ID || '';
export const PERMANENT_MEETING_ROOM_ID =
  import.meta.env.VITE_MEETING_ROOM_ID || 'hacktrack-iitm-permanent-room';
export const PERMANENT_MEETING_URL = JITSI_APP_ID
  ? `https://${JITSI_DOMAIN}/${JITSI_APP_ID}/${PERMANENT_MEETING_ROOM_ID}`
  : `https://${JITSI_DOMAIN}/${PERMANENT_MEETING_ROOM_ID}`;
export const ABSENT_GRACE_MINUTES = 5;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function findPredefinedAccount(rawUsername: string): TeamMemberSlot | undefined {
  const norm = normalizeUsername(rawUsername);
  return PREDEFINED_ACCOUNTS.find((a) => a.normalizedUsername === norm);
}

/**
 * Consistent internal username -> email mapping for Firebase Email/Password Auth.
 */
export function usernameToAuthEmail(username: string): string {
  const clean = normalizeUsername(username).replace(/[^a-z0-9._-]/g, '');
  return `${clean}@${USERNAME_EMAIL_DOMAIN}`;
}

export function evaluatePasswordStrength(password: string): {
  score: number;
  label: 'Too weak' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  color: string;
  checks: { label: string; ok: boolean }[];
} {
  const checks = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'Lowercase letter', ok: /[a-z]/.test(password) },
    { label: 'Number', ok: /\d/.test(password) },
    { label: 'Special character', ok: /[^A-Za-z0-9]/.test(password) },
  ];
  const score = checks.filter((c) => c.ok).length;
  if (score <= 1) return { score, label: 'Too weak', color: 'bg-rose-500', checks };
  if (score === 2) return { score, label: 'Weak', color: 'bg-orange-500', checks };
  if (score === 3) return { score, label: 'Fair', color: 'bg-amber-400', checks };
  if (score === 4) return { score, label: 'Strong', color: 'bg-sky-400', checks };
  return { score, label: 'Very strong', color: 'bg-emerald-400', checks };
}
