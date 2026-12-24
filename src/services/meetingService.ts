import {
  collection,
  limit,
  onSnapshot,
  query,
  Unsubscribe,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions, isFirebaseConfigured } from '../firebase/config';
import {
  EmailNotificationRecord,
  MeetingAttendanceRecord,
  MeetingRecord,
  UserProfile,
} from '../types';
import { TEAM_ID } from '../utils/constants';

function requireFunctions() {
  if (!isFirebaseConfigured || !functions) {
    throw new Error(
      'Firebase Cloud Functions are not connected yet. Deploy `functions/` and configure EmailJS secrets (see EMAILJS_MEETINGS_SETUP.md).'
    );
  }
  return functions;
}

function humanizeFnError(err: unknown): Error {
  const raw = err as { code?: string; message?: string };
  if (raw?.code === 'functions/not-found' || raw?.code === 'functions/unavailable') {
    return new Error(
      'Backend Cloud Functions are not deployed yet. See EMAILJS_MEETINGS_SETUP.md to deploy Firebase Functions & EmailJS secrets.'
    );
  }
  return new Error(raw?.message || 'Operation failed.');
}

// ── Email OTP Verification (Strictly Backend-Verified) ───────────────────────

export async function callRequestEmailOtp(email: string): Promise<{
  success: boolean;
  email: string;
  expiresAt: string;
  cooldownSeconds: number;
}> {
  const fns = requireFunctions();
  try {
    const fn = httpsCallable<{ email: string }, { success: boolean; email: string; expiresAt: string; cooldownSeconds: number }>(
      fns,
      'requestEmailVerificationOtp'
    );
    const res = await fn({ email });
    return res.data;
  } catch (err) {
    throw humanizeFnError(err);
  }
}

export async function callVerifyEmailOtp(otp: string): Promise<{
  success: boolean;
  email: string;
  emailVerified: boolean;
  emailVerifiedAt: string;
}> {
  const fns = requireFunctions();
  try {
    const fn = httpsCallable<{ otp: string }, { success: boolean; email: string; emailVerified: boolean; emailVerifiedAt: string }>(
      fns,
      'verifyEmailOtp'
    );
    const res = await fn({ otp });
    return res.data;
  } catch (err) {
    throw humanizeFnError(err);
  }
}

// ── Meeting Management Cloud Functions (Equal Permissions for All 4 Users) ───

export async function callCreateMeeting(payload: {
  title: string;
  description: string;
  scheduledDate: string;
  scheduledTime: string;
  duration: number;
}): Promise<{ success: boolean; meeting: MeetingRecord; emailSummary: { sent: number; failed: number; skipped: number } }> {
  const fns = requireFunctions();
  try {
    const fn = httpsCallable<typeof payload, { success: boolean; meeting: MeetingRecord; emailSummary: { sent: number; failed: number; skipped: number } }>(
      fns,
      'createMeeting'
    );
    const res = await fn(payload);
    return res.data;
  } catch (err) {
    throw humanizeFnError(err);
  }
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
  const fns = requireFunctions();
  try {
    const fn = httpsCallable<typeof payload, { success: boolean }>(fns, 'updateMeeting');
    const res = await fn(payload);
    return res.data;
  } catch (err) {
    throw humanizeFnError(err);
  }
}

export async function callStartMeeting(meetingId: string): Promise<{ success: boolean; startedAt: string }> {
  const fns = requireFunctions();
  try {
    const fn = httpsCallable<{ meetingId: string }, { success: boolean; startedAt: string }>(
      fns,
      'startMeeting'
    );
    const res = await fn({ meetingId });
    return res.data;
  } catch (err) {
    throw humanizeFnError(err);
  }
}

export async function callEndMeetingForEveryone(meetingId: string): Promise<{
  success: boolean;
  endedAt: string;
  attendanceSummary: string;
}> {
  const fns = requireFunctions();
  try {
    const fn = httpsCallable<
      { meetingId: string },
      { success: boolean; endedAt: string; attendanceSummary: string }
    >(fns, 'endMeetingForEveryone');
    const res = await fn({ meetingId });
    return res.data;
  } catch (err) {
    throw humanizeFnError(err);
  }
}

export async function callRecordAttendance(
  meetingId: string,
  event: 'join' | 'leave'
): Promise<void> {
  const fns = requireFunctions();
  try {
    const fn = httpsCallable<{ meetingId: string; event: 'join' | 'leave' }, { success: boolean }>(
      fns,
      'recordMeetingAttendance'
    );
    await fn({ meetingId, event });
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
  const fns = requireFunctions();
  try {
    const fn = httpsCallable<
      Record<string, never>,
      { configured: boolean; token: string | null; roomName?: string; message?: string }
    >(fns, 'getJitsiMeetingToken');
    const res = await fn({});
    return res.data;
  } catch {
    return {
      configured: false,
      token: null,
      message: 'JaaS moderator token endpoint unavailable.',
    };
  }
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
