import {
  collection,
  limit,
  onSnapshot,
  query,
  Unsubscribe,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions, isFirebaseConfigured } from '../firebase/config';
import {
  EmailNotificationRecord,
  MeetingAttendanceRecord,
  MeetingRecord,
  UserProfile,
} from '../types';
import { TEAM_ID } from '../utils/constants';

const USE_CLOUD_FN = import.meta.env.VITE_USE_CLOUD_FUNCTIONS === 'true';

async function postVercelApi<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const fbUser = auth?.currentUser;
  if (!fbUser) {
    throw new Error('Please sign in first to perform this action.');
  }
  const idToken = await fbUser.getIdToken();
  const resp = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });
  const text = await resp.text().catch(() => '');
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text);
  } catch {
    // non-JSON response
  }
  if (!resp.ok) {
    throw new Error(String(data.error || `Request failed (${resp.status})`));
  }
  return data as T;
}

// ── Email OTP Verification (100% Free Vercel Serverless OR Cloud Functions) ──

export async function callRequestEmailOtp(email: string): Promise<{
  success: boolean;
  email: string;
  expiresAt: string;
  cooldownSeconds: number;
}> {
  if (USE_CLOUD_FN && functions) {
    const fn = httpsCallable<{ email: string }, { success: boolean; email: string; expiresAt: string; cooldownSeconds: number }>(
      functions,
      'requestEmailVerificationOtp'
    );
    return (await fn({ email })).data;
  }
  return postVercelApi('/api/email-otp', { action: 'send', email });
}

export async function callVerifyEmailOtp(otp: string): Promise<{
  success: boolean;
  email: string;
  emailVerified: boolean;
  emailVerifiedAt: string;
}> {
  if (USE_CLOUD_FN && functions) {
    const fn = httpsCallable<{ otp: string }, { success: boolean; email: string; emailVerified: boolean; emailVerifiedAt: string }>(
      functions,
      'verifyEmailOtp'
    );
    return (await fn({ otp })).data;
  }
  return postVercelApi('/api/email-otp', { action: 'verify', otp });
}

// ── Meeting Management (Equal Permissions for All 4 Users) ───────────────────

export async function callCreateMeeting(payload: {
  title: string;
  description: string;
  scheduledDate: string;
  scheduledTime: string;
  duration: number;
}): Promise<{ success: boolean; meeting: MeetingRecord; emailSummary: { sent: number; failed: number; skipped: number } }> {
  if (USE_CLOUD_FN && functions) {
    const fn = httpsCallable<typeof payload, { success: boolean; meeting: MeetingRecord; emailSummary: { sent: number; failed: number; skipped: number } }>(
      functions,
      'createMeeting'
    );
    return (await fn(payload)).data;
  }
  return postVercelApi('/api/meetings-action', { action: 'create', ...payload });
}

export async function callUpdateMeeting(payload: {
  meetingId: string;
  action: 'update' | 'cancel';
  title?: string;
  description?: string;
  scheduledDate?: string;
  scheduledTime?: string;
  duration?: number;
}): Promise<{ success: boolean }> {
  if (USE_CLOUD_FN && functions) {
    const fn = httpsCallable<typeof payload, { success: boolean }>(functions, 'updateMeeting');
    return (await fn(payload)).data;
  }
  return postVercelApi('/api/meetings-action', { ...payload });
}

export async function callStartMeeting(meetingId: string): Promise<{ success: boolean; startedAt: string }> {
  if (USE_CLOUD_FN && functions) {
    const fn = httpsCallable<{ meetingId: string }, { success: boolean; startedAt: string }>(
      functions,
      'startMeeting'
    );
    return (await fn({ meetingId })).data;
  }
  return postVercelApi('/api/meetings-action', { action: 'start', meetingId });
}

export async function callEndMeetingForEveryone(meetingId: string): Promise<{
  success: boolean;
  endedAt: string;
  attendanceSummary: string;
}> {
  if (USE_CLOUD_FN && functions) {
    const fn = httpsCallable<
      { meetingId: string },
      { success: boolean; endedAt: string; attendanceSummary: string }
    >(functions, 'endMeetingForEveryone');
    return (await fn({ meetingId })).data;
  }
  return postVercelApi('/api/meetings-action', { action: 'end', meetingId });
}

export async function callRecordAttendance(
  meetingId: string,
  event: 'join' | 'leave'
): Promise<void> {
  try {
    if (USE_CLOUD_FN && functions) {
      const fn = httpsCallable<{ meetingId: string; event: 'join' | 'leave' }, { success: boolean }>(
        functions,
        'recordMeetingAttendance'
      );
      await fn({ meetingId, event });
      return;
    }
    await postVercelApi('/api/meetings-action', { action: 'attendance', meetingId, event });
  } catch (err) {
    console.warn('Attendance event sync error:', err);
  }
}

export async function callGetJitsiToken(): Promise<{
  configured: boolean;
  token: string | null;
  roomName?: string;
  message?: string;
}> {
  if (USE_CLOUD_FN && functions) {
    try {
      const fn = httpsCallable<
        Record<string, never>,
        { configured: boolean; token: string | null; roomName?: string; message?: string }
      >(functions, 'getJitsiMeetingToken');
      return (await fn({})).data;
    } catch {
      // fall through
    }
  }
  return {
    configured: false,
    token: null,
    message: 'Using configured Jitsi domain without JaaS moderator JWT.',
  };
}

// ── Real-Time Firestore Subscriptions ────────────────────────────────────────

export function subscribeMeetings(
  teamId: string,
  callback: (items: MeetingRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, 'meetings'), where('teamId', '==', teamId || TEAM_ID));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as MeetingRecord), meetingId: d.id }));
      list.sort((a, b) => (b.scheduledStartIso || '').localeCompare(a.scheduledStartIso || ''));
      callback(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeMeetingAttendance(
  callback: (items: MeetingAttendanceRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) return () => {};
  const q = query(collection(db, 'meetingAttendance'), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ ...(d.data() as MeetingAttendanceRecord), recordId: d.id })));
    },
    (err) => onError?.(err)
  );
}

export function subscribeEmailNotifications(
  user: UserProfile,
  callback: (items: EmailNotificationRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !db) return () => {};
  const q =
    user.role === 'ADMIN'
      ? query(collection(db, 'emailNotifications'), limit(150))
      : query(
          collection(db, 'emailNotifications'),
          where('recipientUid', '==', user.uid),
          limit(60)
        );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as EmailNotificationRecord),
        notificationId: d.id,
      }));
      list.sort((a, b) => (b.sentAt || '').localeCompare(a.sentAt || ''));
      callback(list);
    },
    (err) => onError?.(err)
  );
}

export function formatDurationSeconds(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '0s';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}
