import {
  ActivityLog,
  AppNotification,
  DailyReflection,
  ReflectionAttachment,
  ReflectionComment,
  ReflectionReviewHistory,
  TaskAttachmentMeta,
  TaskItem,
  UserProfile,
} from '../types';
import { TEAM_ID } from '../utils/constants';

/**
 * Clean, blank initial workspace for Local Preview Mode.
 * ZERO pre-filled tasks, ZERO fake percentages, ZERO fake reflections,
 * ZERO fake notifications, and ZERO job titles — only Admin & Team Member roles.
 * Stats and percentages increase ONLY when the user manually creates and completes items.
 */
const createdAt = new Date().toISOString();

export const PREVIEW_USERS: UserProfile[] = [
  {
    uid: 'uid-hyprpranav',
    username: 'Hyprpranav',
    normalizedUsername: 'hyprpranav',
    displayName: 'Hyprpranav',
    role: 'ADMIN',
    teamId: TEAM_ID,
    avatarColor: 'from-sky-400 to-indigo-500',
    initials: 'HP',
    createdAt,
    isActive: true,
    lastLoginAt: null,
    lastActiveAt: null,
  },
  {
    uid: 'uid-divanishree',
    username: 'Divanishree',
    normalizedUsername: 'divanishree',
    displayName: 'Divanishree',
    role: 'TEAM_MEMBER',
    teamId: TEAM_ID,
    avatarColor: 'from-violet-400 to-fuchsia-500',
    initials: 'DS',
    createdAt,
    isActive: true,
    lastLoginAt: null,
    lastActiveAt: null,
  },
  {
    uid: 'uid-sivasankari',
    username: 'Sivasankari',
    normalizedUsername: 'sivasankari',
    displayName: 'Sivasankari',
    role: 'TEAM_MEMBER',
    teamId: TEAM_ID,
    avatarColor: 'from-cyan-400 to-blue-500',
    initials: 'SS',
    createdAt,
    isActive: true,
    lastLoginAt: null,
    lastActiveAt: null,
  },
  {
    uid: 'uid-sujin',
    username: 'Sujin',
    normalizedUsername: 'sujin',
    displayName: 'Sujin',
    role: 'TEAM_MEMBER',
    teamId: TEAM_ID,
    avatarColor: 'from-emerald-400 to-cyan-500',
    initials: 'SJ',
    createdAt,
    isActive: true,
    lastLoginAt: null,
    lastActiveAt: null,
  },
];

export const PREVIEW_TASKS: TaskItem[] = [];
export const PREVIEW_REFLECTIONS: DailyReflection[] = [];
export const PREVIEW_REFLECTION_ATTACHMENTS: ReflectionAttachment[] = [];
export const PREVIEW_REFLECTION_COMMENTS: ReflectionComment[] = [];
export const PREVIEW_REFLECTION_HISTORY: ReflectionReviewHistory[] = [];
export const PREVIEW_ACTIVITIES: ActivityLog[] = [];
export const PREVIEW_NOTIFICATIONS: AppNotification[] = [];
export const PREVIEW_ATTACHMENTS: TaskAttachmentMeta[] = [];
