export type UserRole = 'ADMIN' | 'TEAM_MEMBER';

export type TaskPriority = 'High' | 'Medium' | 'Low';
export type TaskStatus = 'To Do' | 'In Progress' | 'Completed';

export type TaskCategory =
  | 'Frontend'
  | 'Backend'
  | 'AI / ML'
  | 'Database'
  | 'Design'
  | 'Testing'
  | 'Documentation'
  | 'Pitch & Demo'
  | 'DevOps';

export interface TeamMemberSlot {
  username: 'Hyprpranav' | 'Divanishree' | 'Sivasankari' | 'Sujin';
  normalizedUsername: string;
  displayName: string;
  role: UserRole;
  title: string;
  accentFrom: string;
  accentTo: string;
  initials: string;
}

export interface UserProfile {
  uid: string;
  username: string;
  normalizedUsername?: string;
  displayName: string;
  role: UserRole;
  teamId: string;
  title?: string;
  email?: string | null;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  avatarColor?: string;
  initials?: string;
  createdAt: string; // ISO string
  updatedAt?: string;
  isActive: boolean;
  lastLoginAt: string | null;
  lastActiveAt: string | null;
}

export interface TaskAttachmentMeta {
  attachmentId: string;
  taskId: string;
  uploadedBy: string;
  uploadedByName: string;
  fileName: string;
  storagePath: string;
  downloadUrl?: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
}

export interface TaskHistoryEntry {
  id: string;
  by: string;
  byName: string;
  action: string;
  timestamp: string;
  note?: string;
}

export interface TaskItem {
  taskId: string;
  title: string;
  description: string;
  createdBy: string;
  assignedTo: string;
  teamId: string;
  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;
  createdAt: string;
  startDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  completedAt: string | null;
  updatedAt: string;
  isPersonal?: boolean;
  attachments?: TaskAttachmentMeta[];
  history?: TaskHistoryEntry[];
}

export type ReflectionStatus = 'Pending Review' | 'Verified' | 'Changes Requested';

export interface DailyReflection {
  reflectionId: string;
  userId: string;
  username: string;
  displayName: string;
  teamId: string;
  reflectionDate: string; // YYYY-MM-DD
  title: string;
  description: string;
  status: ReflectionStatus;
  attachmentIds: string[];
  createdAt: string;
  updatedAt: string;
  submittedAt: string;
  verifiedBy: string | null;
  verifiedByName?: string | null;
  verifiedAt: string | null;
}

export interface ReflectionAttachment {
  attachmentId: string;
  reflectionId: string;
  userId: string;
  cloudinaryPublicId: string;
  secureUrl: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  resourceType: 'image' | 'raw' | 'video' | 'auto';
  uploadedAt: string;
}

export interface ReflectionComment {
  commentId: string;
  reflectionId: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  commentText: string;
  createdAt: string;
}

export interface ReflectionReviewHistory {
  historyId: string;
  reflectionId: string;
  reviewerUid: string;
  reviewerName: string;
  previousStatus: ReflectionStatus | null;
  newStatus: ReflectionStatus;
  comment: string | null;
  createdAt: string;
  resubmittedAt?: string | null;
}

export type ActivityAction =
  | 'LOGIN'
  | 'LOGOUT'
  | 'ACCOUNT_CREATED'
  | 'EMAIL_VERIFIED'
  | 'TASK_CREATED'
  | 'TASK_ASSIGNED'
  | 'TASK_UPDATED'
  | 'TASK_COMPLETED'
  | 'TASK_REOPENED'
  | 'TASK_DELETED'
  | 'REFLECTION_SUBMITTED'
  | 'REFLECTION_UPDATED'
  | 'REFLECTION_VERIFIED'
  | 'REFLECTION_CHANGES_REQUESTED'
  | 'REFLECTION_COMMENTED'
  | 'MEETING_CREATED'
  | 'MEETING_UPDATED'
  | 'MEETING_CANCELLED'
  | 'MEETING_STARTED'
  | 'MEETING_ENDED'
  | 'FILE_UPLOADED'
  | 'MEMBER_UPDATED'
  | 'ANNOUNCEMENT_SENT'
  | 'REPORT_EXPORTED';

export type MeetingStatus = 'Scheduled' | 'Live' | 'Ended' | 'Cancelled';

export type AttendanceStatus = 'Not Joined' | 'Joined' | 'Left' | 'Attended' | 'Absent';

export interface MeetingRecord {
  meetingId: string;
  teamId: string;
  title: string;
  description: string;
  scheduledDate: string; // YYYY-MM-DD (Asia/Kolkata)
  scheduledTime: string; // HH:mm (24h, Asia/Kolkata)
  scheduledStartIso: string; // UTC ISO computed from Asia/Kolkata
  scheduledEndIso: string; // UTC ISO
  duration: number; // minutes
  roomId: string;
  permanentMeetingUrl: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  endedAt: string | null;
  endedBy?: string | null;
  endedByName?: string | null;
  status: MeetingStatus;
  reminder10mSent?: boolean;
  absentReminderSent?: boolean;
  activeParticipantUids?: string[];
  joinedParticipantUids?: string[];
}

export interface MeetingAttendanceRecord {
  recordId: string;
  meetingId: string;
  uid: string;
  username: string;
  displayName: string;
  participantIdentity: string;
  joinedAt: string | null;
  leftAt: string | null;
  totalDuration: number; // seconds
  attendanceStatus: AttendanceStatus;
  updatedAt: string;
}

export type EmailNotificationType =
  | 'EMAIL_VERIFICATION_OTP'
  | 'MEETING_CREATED'
  | 'MEETING_SCHEDULED'
  | 'MEETING_RESCHEDULED'
  | 'MEETING_CANCELLED'
  | 'MEETING_STARTING_SOON'
  | 'MEETING_STARTED'
  | 'ABSENT_REMINDER'
  | 'MEETING_ENDED';

export interface EmailNotificationRecord {
  notificationId: string;
  meetingId?: string | null;
  recipientUid: string;
  recipientEmail: string;
  recipientName?: string;
  notificationType: EmailNotificationType;
  subject: string;
  deliveryStatus: 'SENT' | 'FAILED' | 'SKIPPED_UNVERIFIED' | 'NOT_CONFIGURED';
  sentAt: string;
  errorMessage?: string | null;
  attempts?: number;
}

export interface ActivityLog {
  activityId: string;
  userId: string;
  username: string;
  displayName: string;
  teamId: string;
  action: ActivityAction;
  taskId?: string | null;
  taskTitle?: string | null;
  timestamp: string;
  details: string;
}

export type NotificationType =
  | 'TASK_ASSIGNED'
  | 'TASK_UPDATED'
  | 'DEADLINE_SOON'
  | 'OVERDUE'
  | 'REFLECTION_REMINDER'
  | 'ANNOUNCEMENT'
  | 'ACHIEVEMENT';

export interface AppNotification {
  notificationId: string;
  recipientId: string; // uid or 'ALL'
  teamId: string;
  title: string;
  message: string;
  type: NotificationType;
  relatedTaskId?: string | null;
  dedupeKey?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface MemberStats {
  user: UserProfile;
  assigned: number;
  completed: number;
  pending: number;
  inProgress: number;
  overdue: number;
  completionRate: number;
  onTimeRate: number;
  reflectionsCount: number;
  uploadsCount: number;
  tasksCompletedThisWeek: number;
  score: number;
}

export interface DateRangeFilter {
  preset: '7d' | '14d' | '30d' | 'all';
  label: string;
}
