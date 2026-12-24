import * as admin from 'firebase-admin';
import * as crypto from 'crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import {
  emailjsPrivateKeySecret,
  sendEmailViaEmailJS,
  sendMeetingNotificationToTeam,
} from './emailService';

const REGION = 'asia-south1';
const DEFAULT_TEAM_ID = 'iitm-hackathon-2026';
const DEFAULT_JITSI_DOMAIN = process.env.JITSI_DOMAIN || 'meet.jit.si';
const DEFAULT_ROOM_ID = process.env.MEETING_ROOM_ID || 'hacktrack-iitm-permanent-room';
const DEFAULT_JAAS_APP_ID = process.env.JAAS_APP_ID || '';

const jaasPrivateKeySecret = defineSecret('JAAS_PRIVATE_KEY');

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_REQUESTS_PER_HOUR = 5;
const ABSENT_GRACE_MS = 5 * 60 * 1000; // 5 minutes after actual start

function getPermanentMeetingUrl(): string {
  return DEFAULT_JAAS_APP_ID
    ? `https://${DEFAULT_JITSI_DOMAIN}/${DEFAULT_JAAS_APP_ID}/${DEFAULT_ROOM_ID}`
    : `https://${DEFAULT_JITSI_DOMAIN}/${DEFAULT_ROOM_ID}`;
}

function hashOtp(otp: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

/**
 * Convert Asia/Kolkata YYYY-MM-DD + HH:mm into a UTC ISO string safely.
 */
function istToUtcIso(dateStr: string, timeStr: string): string {
  const isoWithOffset = `${dateStr}T${timeStr}:00+05:30`;
  const parsed = new Date(isoWithOffset);
  if (isNaN(parsed.getTime())) {
    throw new HttpsError('invalid-argument', 'Invalid date or time format.');
  }
  return parsed.toISOString();
}

async function requireAuthenticatedMember(authContext: { uid: string } | undefined) {
  if (!authContext?.uid) {
    throw new HttpsError('unauthenticated', 'Please sign in to perform this action.');
  }
  const snap = await admin.firestore().collection('users').doc(authContext.uid).get();
  if (!snap.exists) {
    throw new HttpsError('permission-denied', 'Authenticated user profile not found.');
  }
  const data = snap.data()!;
  return {
    uid: authContext.uid,
    username: String(data.username || ''),
    displayName: String(data.displayName || data.username || 'Member'),
    role: String(data.role || 'TEAM_MEMBER'),
    teamId: String(data.teamId || DEFAULT_TEAM_ID),
    email: String(data.email || ''),
    emailVerified: data.emailVerified === true,
  };
}

// ── MODULE 1: SECURE EMAIL REGISTRATION & OTP VERIFICATION ───────────────────

export const requestEmailVerificationOtp = onCall(
  { region: REGION, secrets: [emailjsPrivateKeySecret] },
  async (request) => {
    const member = await requireAuthenticatedMember(request.auth);
    const rawEmail = String(request.data?.email || '').trim().toLowerCase();

    if (!isValidEmail(rawEmail)) {
      throw new HttpsError('invalid-argument', 'Please enter a valid email address.');
    }

    const db = admin.firestore();
    const verRef = db.collection('emailVerification').doc(member.uid);
    const existingSnap = await verRef.get();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    let requestCountWindow = 1;
    let windowStartMs = nowMs;

    if (existingSnap.exists) {
      const prev = existingSnap.data()!;
      const lastSentMs = prev.lastSentAt ? Date.parse(prev.lastSentAt) : 0;

      if (nowMs - lastSentMs < OTP_RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (nowMs - lastSentMs)) / 1000);
        throw new HttpsError(
          'resource-exhausted',
          `Please wait ${waitSec}s before requesting another verification code.`
        );
      }

      const prevWindowMs = prev.windowStartAt ? Date.parse(prev.windowStartAt) : 0;
      if (nowMs - prevWindowMs < 60 * 60 * 1000) {
        requestCountWindow = Number(prev.requestsInWindow || 0) + 1;
        windowStartMs = prevWindowMs;
        if (requestCountWindow > OTP_MAX_REQUESTS_PER_HOUR) {
          throw new HttpsError(
            'resource-exhausted',
            'Hourly verification request limit reached. Please try again later.'
          );
        }
      }
    }

    // Cryptographically secure 6-digit OTP + random salt (NEVER store plaintext OTP)
    const otp = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtp(otp, salt);
    const expiresAt = new Date(nowMs + OTP_EXPIRY_MS).toISOString();

    // Send OTP via EmailJS BEFORE claiming SENT
    const sendResult = await sendEmailViaEmailJS({
      dedupeKey: `otp_${member.uid}_${nowMs}`,
      recipientUid: member.uid,
      recipientEmail: rawEmail,
      recipientName: member.displayName,
      notificationType: 'EMAIL_VERIFICATION_OTP',
      templateKind: 'otp',
      allowUnverified: true,
      templateParams: {
        recipient_email: rawEmail,
        recipient_name: member.displayName,
        subject: 'HACKTRACK – Your Email Verification Code',
        verification_code: otp,
        notification_message: `Use this 6-digit code to verify your email address for HACKTRACK. It expires in 10 minutes.`,
      },
    });

    if (sendResult.status !== 'SENT') {
      throw new HttpsError(
        'failed-precondition',
        sendResult.errorMessage ||
          'Failed to send verification email via EmailJS. Check backend EmailJS configuration.'
      );
    }

    await verRef.set({
      uid: member.uid,
      email: rawEmail,
      otpHash,
      salt,
      expiresAt,
      attempts: 0,
      verifiedAt: null,
      lastSentAt: nowIso,
      windowStartAt: new Date(windowStartMs).toISOString(),
      requestsInWindow: requestCountWindow,
    });

    return {
      success: true,
      email: rawEmail,
      expiresAt,
      cooldownSeconds: 60,
    };
  }
);

export const verifyEmailOtp = onCall({ region: REGION }, async (request) => {
  const member = await requireAuthenticatedMember(request.auth);
  const inputOtp = String(request.data?.otp || '').trim();

  if (!/^\d{6}$/.test(inputOtp)) {
    throw new HttpsError('invalid-argument', 'Please enter the 6-digit numeric verification code.');
  }

  const db = admin.firestore();
  const verRef = db.collection('emailVerification').doc(member.uid);
  const snap = await verRef.get();

  if (!snap.exists) {
    throw new HttpsError('not-found', 'No active verification code found. Please request a new one.');
  }

  const record = snap.data()!;
  if (record.verifiedAt) {
    throw new HttpsError('failed-precondition', 'This verification code has already been used.');
  }

  const expiresMs = Date.parse(record.expiresAt || '');
  if (isNaN(expiresMs) || Date.now() > expiresMs) {
    await verRef.delete().catch(() => {});
    throw new HttpsError('deadline-exceeded', 'Verification code has expired. Please request a new code.');
  }

  const attempts = Number(record.attempts || 0);
  if (attempts >= OTP_MAX_ATTEMPTS) {
    await verRef.delete().catch(() => {});
    throw new HttpsError(
      'resource-exhausted',
      'Too many incorrect attempts. Please request a new verification code.'
    );
  }

  const candidateHash = hashOtp(inputOtp, String(record.salt || ''));
  const storedBuf = Buffer.from(String(record.otpHash || ''), 'hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');
  const isMatch =
    storedBuf.length === candidateBuf.length && crypto.timingSafeEqual(storedBuf, candidateBuf);

  if (!isMatch) {
    const nextAttempts = attempts + 1;
    await verRef.update({ attempts: nextAttempts });
    throw new HttpsError(
      'permission-denied',
      `Incorrect verification code. ${Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts)} attempt(s) remaining.`
    );
  }

  const nowIso = new Date().toISOString();
  const verifiedEmail = String(record.email);
  const batch = db.batch();

  batch.update(db.collection('users').doc(member.uid), {
    email: verifiedEmail,
    emailVerified: true,
    emailVerifiedAt: nowIso,
    updatedAt: nowIso,
  });

  // Delete OTP record immediately after successful verification (prevents reuse)
  batch.delete(verRef);

  batch.set(db.collection('activityLogs').doc(), {
    userId: member.uid,
    username: member.username,
    displayName: member.displayName,
    teamId: member.teamId,
    action: 'EMAIL_VERIFIED',
    taskId: null,
    timestamp: nowIso,
    details: `${member.displayName} verified their email address.`,
  });

  await batch.commit();

  return {
    success: true,
    email: verifiedEmail,
    emailVerified: true,
    emailVerifiedAt: nowIso,
  };
});

// ── MODULE 3: MEETING MANAGEMENT SYSTEM (EQUAL PERMISSIONS FOR ALL 4 USERS) ──

async function checkRoomConflict(
  teamId: string,
  startIso: string,
  endIso: string,
  excludeMeetingId?: string
): Promise<boolean> {
  const db = admin.firestore();
  const snap = await db
    .collection('meetings')
    .where('teamId', '==', teamId)
    .where('status', 'in', ['Scheduled', 'Live'])
    .get();

  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);

  for (const docSnap of snap.docs) {
    if (excludeMeetingId && docSnap.id === excludeMeetingId) continue;
    const m = docSnap.data();
    const otherStart = Date.parse(m.scheduledStartIso);
    const otherEnd = Date.parse(m.scheduledEndIso);
    if (startMs < otherEnd && endMs > otherStart) {
      return true;
    }
  }
  return false;
}

export const createMeeting = onCall(
  { region: REGION, secrets: [emailjsPrivateKeySecret] },
  async (request) => {
    const member = await requireAuthenticatedMember(request.auth);
    const title = String(request.data?.title || '').trim();
    const description = String(request.data?.description || '').trim();
    const scheduledDate = String(request.data?.scheduledDate || '').trim();
    const scheduledTime = String(request.data?.scheduledTime || '').trim();
    const duration = Math.max(5, Math.min(480, Number(request.data?.duration || 30)));

    if (!title || !scheduledDate || !scheduledTime) {
      throw new HttpsError('invalid-argument', 'Title, date, and start time are required.');
    }

    const startIso = istToUtcIso(scheduledDate, scheduledTime);
    const endIso = new Date(Date.parse(startIso) + duration * 60 * 1000).toISOString();

    const hasConflict = await checkRoomConflict(member.teamId, startIso, endIso);
    if (hasConflict) {
      throw new HttpsError(
        'already-exists',
        'Another meeting is already scheduled in the shared room during that time.'
      );
    }

    const db = admin.firestore();
    const permanentMeetingUrl = getPermanentMeetingUrl();
    const nowIso = new Date().toISOString();
    const meetingRef = db.collection('meetings').doc();

    const meetingDoc = {
      meetingId: meetingRef.id,
      teamId: member.teamId,
      title,
      description,
      scheduledDate,
      scheduledTime,
      scheduledStartIso: startIso,
      scheduledEndIso: endIso,
      duration,
      roomId: DEFAULT_ROOM_ID,
      permanentMeetingUrl,
      createdBy: member.uid,
      createdByName: member.displayName,
      createdAt: nowIso,
      updatedAt: nowIso,
      startedAt: null,
      endedAt: null,
      status: 'Scheduled',
      reminder10mSent: false,
      absentReminderSent: false,
      activeParticipantUids: [],
      joinedParticipantUids: [],
    };

    await meetingRef.set(meetingDoc);

    // Store permanent shared room record for reference
    await db.collection('config').doc('meetingRoom').set(
      {
        roomId: DEFAULT_ROOM_ID,
        permanentMeetingUrl,
        domain: DEFAULT_JITSI_DOMAIN,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    const emailSummary = await sendMeetingNotificationToTeam({
      teamId: member.teamId,
      meetingId: meetingRef.id,
      notificationType: 'MEETING_CREATED',
      dedupeSuffix: 'init',
      subject: `HACKTRACK Meeting Scheduled: ${title}`,
      meetingTitle: title,
      meetingDescription: description,
      scheduledDate,
      scheduledTime,
      meetingUrl: permanentMeetingUrl,
      creatorName: member.displayName,
      meetingStatus: 'Scheduled',
      message: `${member.displayName} scheduled a new team meeting.`,
    });

    await db.collection('activityLogs').add({
      userId: member.uid,
      username: member.username,
      displayName: member.displayName,
      teamId: member.teamId,
      action: 'MEETING_CREATED',
      timestamp: nowIso,
      details: `Scheduled meeting "${title}" (${scheduledDate} ${scheduledTime} IST).`,
    });

    return { success: true, meeting: meetingDoc, emailSummary };
  }
);

export const updateMeeting = onCall(
  { region: REGION, secrets: [emailjsPrivateKeySecret] },
  async (request) => {
    const member = await requireAuthenticatedMember(request.auth);
    const meetingId = String(request.data?.meetingId || '').trim();
    const actionType = String(request.data?.action || 'update'); // 'update' | 'cancel'

    if (!meetingId) throw new HttpsError('invalid-argument', 'meetingId is required.');

    const db = admin.firestore();
    const ref = db.collection('meetings').doc(meetingId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError('not-found', 'Meeting not found.');

    const existing = snap.data()!;
    const nowIso = new Date().toISOString();

    if (actionType === 'cancel') {
      await ref.update({ status: 'Cancelled', updatedAt: nowIso });
      const emailSummary = await sendMeetingNotificationToTeam({
        teamId: existing.teamId,
        meetingId,
        notificationType: 'MEETING_CANCELLED',
        dedupeSuffix: 'cancel',
        subject: `HACKTRACK Meeting Cancelled: ${existing.title}`,
        meetingTitle: existing.title,
        meetingDescription: existing.description,
        scheduledDate: existing.scheduledDate,
        scheduledTime: existing.scheduledTime,
        meetingUrl: existing.permanentMeetingUrl,
        creatorName: member.displayName,
        meetingStatus: 'Cancelled',
        message: `${member.displayName} cancelled the meeting.`,
      });
      await db.collection('activityLogs').add({
        userId: member.uid,
        username: member.username,
        displayName: member.displayName,
        teamId: member.teamId,
        action: 'MEETING_CANCELLED',
        timestamp: nowIso,
        details: `Cancelled meeting "${existing.title}".`,
      });
      return { success: true, emailSummary };
    }

    const title = String(request.data?.title || existing.title).trim();
    const description = String(request.data?.description ?? existing.description).trim();
    const scheduledDate = String(request.data?.scheduledDate || existing.scheduledDate).trim();
    const scheduledTime = String(request.data?.scheduledTime || existing.scheduledTime).trim();
    const duration = Math.max(5, Math.min(480, Number(request.data?.duration || existing.duration)));

    const startIso = istToUtcIso(scheduledDate, scheduledTime);
    const endIso = new Date(Date.parse(startIso) + duration * 60 * 1000).toISOString();

    const hasConflict = await checkRoomConflict(existing.teamId, startIso, endIso, meetingId);
    if (hasConflict) {
      throw new HttpsError(
        'already-exists',
        'Another meeting overlaps with the newly selected time slot.'
      );
    }

    const rescheduled =
      scheduledDate !== existing.scheduledDate || scheduledTime !== existing.scheduledTime;

    await ref.update({
      title,
      description,
      scheduledDate,
      scheduledTime,
      scheduledStartIso: startIso,
      scheduledEndIso: endIso,
      duration,
      reminder10mSent: rescheduled ? false : existing.reminder10mSent,
      updatedAt: nowIso,
    });

    const emailSummary = await sendMeetingNotificationToTeam({
      teamId: existing.teamId,
      meetingId,
      notificationType: 'MEETING_RESCHEDULED',
      dedupeSuffix: String(Date.now()),
      subject: `HACKTRACK Meeting Updated: ${title}`,
      meetingTitle: title,
      meetingDescription: description,
      scheduledDate,
      scheduledTime,
      meetingUrl: existing.permanentMeetingUrl,
      creatorName: member.displayName,
      meetingStatus: existing.status,
      message: `${member.displayName} updated/rescheduled the meeting details.`,
    });

    return { success: true, emailSummary };
  }
);

export const startMeeting = onCall(
  { region: REGION, secrets: [emailjsPrivateKeySecret] },
  async (request) => {
    const member = await requireAuthenticatedMember(request.auth);
    const meetingId = String(request.data?.meetingId || '').trim();
    if (!meetingId) throw new HttpsError('invalid-argument', 'meetingId is required.');

    const db = admin.firestore();
    const activeSnap = await db
      .collection('meetings')
      .where('teamId', '==', member.teamId)
      .where('status', '==', 'Live')
      .get();

    const otherLive = activeSnap.docs.find((d) => d.id !== meetingId);
    if (otherLive) {
      throw new HttpsError(
        'failed-precondition',
        `Meeting "${otherLive.data().title}" is currently live. End it before starting another.`
      );
    }

    const ref = db.collection('meetings').doc(meetingId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError('not-found', 'Meeting not found.');
    const meeting = snap.data()!;
    const nowIso = new Date().toISOString();

    if (meeting.status === 'Ended' || meeting.status === 'Cancelled') {
      throw new HttpsError('failed-precondition', 'Cannot start an ended or cancelled meeting.');
    }

    await ref.update({
      status: 'Live',
      startedAt: meeting.startedAt || nowIso,
      absentReminderSent: false,
      updatedAt: nowIso,
    });

    // Seed initial Not Joined attendance docs for all team members
    const teamSnap = await db.collection('users').where('teamId', '==', member.teamId).get();
    const batch = db.batch();
    for (const uDoc of teamSnap.docs) {
      const u = uDoc.data();
      const attRef = db.collection('meetingAttendance').doc(`${meetingId}_${uDoc.id}`);
      const existingAtt = await attRef.get();
      if (!existingAtt.exists) {
        batch.set(attRef, {
          recordId: attRef.id,
          meetingId,
          uid: uDoc.id,
          username: u.username,
          displayName: u.displayName || u.username,
          participantIdentity: `${u.username} (${uDoc.id})`,
          joinedAt: null,
          leftAt: null,
          totalDuration: 0,
          attendanceStatus: 'Not Joined',
          updatedAt: nowIso,
        });
      }
    }
    await batch.commit();

    const emailSummary = await sendMeetingNotificationToTeam({
      teamId: member.teamId,
      meetingId,
      notificationType: 'MEETING_STARTED',
      dedupeSuffix: 'live',
      subject: `HACKTRACK Meeting LIVE Now: ${meeting.title}`,
      meetingTitle: meeting.title,
      meetingDescription: meeting.description,
      scheduledDate: meeting.scheduledDate,
      scheduledTime: meeting.scheduledTime,
      meetingUrl: meeting.permanentMeetingUrl,
      creatorName: member.displayName,
      meetingStatus: 'Live',
      message: `${member.displayName} started the meeting! Join now using the permanent link.`,
    });

    await db.collection('activityLogs').add({
      userId: member.uid,
      username: member.username,
      displayName: member.displayName,
      teamId: member.teamId,
      action: 'MEETING_STARTED',
      timestamp: nowIso,
      details: `Started meeting "${meeting.title}".`,
    });

    return { success: true, startedAt: meeting.startedAt || nowIso, emailSummary };
  }
);

export const endMeetingForEveryone = onCall(
  { region: REGION, secrets: [emailjsPrivateKeySecret] },
  async (request) => {
    const member = await requireAuthenticatedMember(request.auth);
    const meetingId = String(request.data?.meetingId || '').trim();
    if (!meetingId) throw new HttpsError('invalid-argument', 'meetingId is required.');

    const db = admin.firestore();
    const ref = db.collection('meetings').doc(meetingId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError('not-found', 'Meeting not found.');
    const meeting = snap.data()!;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();

    await ref.update({
      status: 'Ended',
      endedAt: nowIso,
      endedBy: member.uid,
      endedByName: member.displayName,
      activeParticipantUids: [],
      updatedAt: nowIso,
    });

    // Finalize attendance records cleanly
    const attSnap = await db.collection('meetingAttendance').where('meetingId', '==', meetingId).get();
    const batch = db.batch();
    const summaryLines: string[] = [];

    for (const d of attSnap.docs) {
      const a = d.data();
      let totalDuration = Number(a.totalDuration || 0);
      if (a.attendanceStatus === 'Joined' && a.joinedAt) {
        totalDuration += Math.max(0, Math.round((nowMs - Date.parse(a.joinedAt)) / 1000));
      }
      const finalStatus = a.joinedAt ? 'Attended' : 'Absent';
      batch.update(d.ref, {
        attendanceStatus: finalStatus,
        leftAt: a.joinedAt ? a.leftAt || nowIso : null,
        totalDuration,
        updatedAt: nowIso,
      });
      summaryLines.push(`${a.displayName}: ${finalStatus}`);
    }
    await batch.commit();

    const attendanceSummary = summaryLines.join(' | ');

    const emailSummary = await sendMeetingNotificationToTeam({
      teamId: meeting.teamId,
      meetingId,
      notificationType: 'MEETING_ENDED',
      dedupeSuffix: 'ended',
      subject: `HACKTRACK Meeting Ended: ${meeting.title}`,
      meetingTitle: meeting.title,
      meetingDescription: meeting.description,
      scheduledDate: meeting.scheduledDate,
      scheduledTime: meeting.scheduledTime,
      meetingUrl: meeting.permanentMeetingUrl,
      creatorName: member.displayName,
      meetingStatus: 'Ended',
      message: `${member.displayName} ended the meeting. Attendance summary attached.`,
      attendanceSummary,
    });

    await db.collection('activityLogs').add({
      userId: member.uid,
      username: member.username,
      displayName: member.displayName,
      teamId: member.teamId,
      action: 'MEETING_ENDED',
      timestamp: nowIso,
      details: `Ended meeting "${meeting.title}". ${attendanceSummary}`,
    });

    return { success: true, endedAt: nowIso, attendanceSummary, emailSummary };
  }
);

/**
 * Records REAL Jitsi join/leave participant events using the authenticated user's UID.
 */
export const recordMeetingAttendance = onCall({ region: REGION }, async (request) => {
  const member = await requireAuthenticatedMember(request.auth);
  const meetingId = String(request.data?.meetingId || '').trim();
  const event = String(request.data?.event || ''); // 'join' | 'leave'

  if (!meetingId || !['join', 'leave'].includes(event)) {
    throw new HttpsError('invalid-argument', 'meetingId and event (join|leave) are required.');
  }

  const db = admin.firestore();
  const attRef = db.collection('meetingAttendance').doc(`${meetingId}_${member.uid}`);
  const meetingRef = db.collection('meetings').doc(meetingId);
  const nowIso = new Date().toISOString();

  await db.runTransaction(async (tx) => {
    const [attSnap, meetingSnap] = await Promise.all([tx.get(attRef), tx.get(meetingRef)]);
    if (!meetingSnap.exists) throw new HttpsError('not-found', 'Meeting not found.');

    const prev = attSnap.exists ? attSnap.data()! : null;
    if (event === 'join') {
      tx.set(
        attRef,
        {
          recordId: attRef.id,
          meetingId,
          uid: member.uid,
          username: member.username,
          displayName: member.displayName,
          participantIdentity: `${member.username} (${member.uid})`,
          joinedAt: prev?.joinedAt || nowIso,
          leftAt: null,
          totalDuration: Number(prev?.totalDuration || 0),
          attendanceStatus: 'Joined',
          updatedAt: nowIso,
        },
        { merge: true }
      );
      tx.update(meetingRef, {
        activeParticipantUids: admin.firestore.FieldValue.arrayUnion(member.uid),
        joinedParticipantUids: admin.firestore.FieldValue.arrayUnion(member.uid),
        updatedAt: nowIso,
      });
    } else {
      const joinedAtMs = prev?.joinedAt ? Date.parse(prev.joinedAt) : Date.now();
      const addedSec = Math.max(0, Math.round((Date.now() - joinedAtMs) / 1000));
      tx.set(
        attRef,
        {
          leftAt: nowIso,
          totalDuration: Number(prev?.totalDuration || 0) + addedSec,
          attendanceStatus: prev?.joinedAt ? 'Left' : 'Not Joined',
          updatedAt: nowIso,
        },
        { merge: true }
      );
      tx.update(meetingRef, {
        activeParticipantUids: admin.firestore.FieldValue.arrayRemove(member.uid),
        updatedAt: nowIso,
      });
    }
  });

  return { success: true };
});

/**
 * Scheduled automation (runs every minute, Asia/Kolkata):
 * 1. Sends 10-minute reminder emails before scheduled start time.
 * 2. After 5-minute grace period from actual meeting start, sends absent-member reminder
 *    ONLY to team members who have NOT joined the meeting yet (never duplicates!).
 */
export const checkScheduledMeetingReminders = onSchedule(
  {
    schedule: 'every 1 minutes',
    timeZone: 'Asia/Kolkata',
    region: REGION,
    secrets: [emailjsPrivateKeySecret],
  },
  async () => {
    const db = admin.firestore();
    const nowMs = Date.now();

    // 1. 10-minute upcoming reminders
    const scheduledSnap = await db.collection('meetings').where('status', '==', 'Scheduled').get();
    for (const docSnap of scheduledSnap.docs) {
      const m = docSnap.data();
      if (m.reminder10mSent) continue;
      const startMs = Date.parse(m.scheduledStartIso);
      const diffMs = startMs - nowMs;
      if (diffMs <= 10 * 60 * 1000 && diffMs > 0) {
        await docSnap.ref.update({ reminder10mSent: true });
        await sendMeetingNotificationToTeam({
          teamId: m.teamId,
          meetingId: docSnap.id,
          notificationType: 'MEETING_STARTING_SOON',
          dedupeSuffix: '10m',
          subject: `Reminder: "${m.title}" starts in 10 minutes`,
          meetingTitle: m.title,
          meetingDescription: m.description,
          scheduledDate: m.scheduledDate,
          scheduledTime: m.scheduledTime,
          meetingUrl: m.permanentMeetingUrl,
          creatorName: m.createdByName,
          meetingStatus: 'Starting Soon',
          message: `Your HACKTRACK team meeting starts in about 10 minutes. Get ready to join!`,
        });
      }
    }

    // 2. 5-minute absent-member reminders for Live meetings
    const liveSnap = await db.collection('meetings').where('status', '==', 'Live').get();
    for (const docSnap of liveSnap.docs) {
      const m = docSnap.data();
      if (m.absentReminderSent || !m.startedAt) continue;
      const elapsed = nowMs - Date.parse(m.startedAt);
      if (elapsed >= ABSENT_GRACE_MS) {
        await docSnap.ref.update({ absentReminderSent: true });

        const attSnap = await db
          .collection('meetingAttendance')
          .where('meetingId', '==', docSnap.id)
          .get();
        const neverJoinedUids: string[] = [];
        attSnap.forEach((a) => {
          const data = a.data();
          if (!data.joinedAt && data.uid) {
            neverJoinedUids.push(data.uid);
          }
        });

        if (neverJoinedUids.length > 0) {
          await sendMeetingNotificationToTeam({
            teamId: m.teamId,
            meetingId: docSnap.id,
            notificationType: 'ABSENT_REMINDER',
            dedupeSuffix: '5m_absent',
            subject: 'HACKTRACK Meeting Started – Please Join',
            meetingTitle: m.title,
            meetingDescription: m.description,
            scheduledDate: m.scheduledDate,
            scheduledTime: m.scheduledTime,
            meetingUrl: m.permanentMeetingUrl,
            creatorName: m.createdByName,
            meetingStatus: 'Live',
            message:
              'Your HACKTRACK team meeting has already started. You have not joined the meeting yet. Please join now using the permanent meeting link.',
            onlyUids: neverJoinedUids,
          });
        }
      }
    }
  }
);

/**
 * Optional Jitsi as a Service (JaaS / 8x8.vc) moderator JWT generator.
 * Enables true moderator-enforced global `endConference` termination for all 4 members.
 * Requires secrets: JAAS_APP_ID, JAAS_KEY_ID, JAAS_PRIVATE_KEY.
 */
export const getJitsiMeetingToken = onCall(
  { region: REGION, secrets: [jaasPrivateKeySecret] },
  async (request) => {
    const member = await requireAuthenticatedMember(request.auth);
    const appId = process.env.JAAS_APP_ID || '';
    const keyId = process.env.JAAS_KEY_ID || '';
    const privateKeyPem = jaasPrivateKeySecret.value() || process.env.JAAS_PRIVATE_KEY || '';

    if (!appId || !keyId || !privateKeyPem) {
      return {
        configured: false,
        token: null,
        message:
          'JaaS moderator JWT is not configured. Using configured Jitsi domain without server-signed moderator token.',
      };
    }

    const header = Buffer.from(
      JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: `${appId}/${keyId}` })
    ).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const payload = Buffer.from(
      JSON.stringify({
        aud: 'jitsi',
        iss: 'chat',
        sub: appId,
        room: DEFAULT_ROOM_ID,
        iat: now,
        nbf: now - 10,
        exp: now + 3 * 60 * 60,
        context: {
          user: {
            id: member.uid,
            name: member.displayName,
            email: member.email || `${member.username}@hacktrack.internal`,
            moderator: 'true', // Equal moderator privileges for all 4 team members
          },
          features: {
            livestreaming: 'false',
            recording: 'false',
            'screen-sharing': 'true',
          },
        },
      })
    ).toString('base64url');

    const sign = crypto.createSign('RSA-SHA256');
    sign.update(`${header}.${payload}`);
    const signature = sign.sign(privateKeyPem.replace(/\\n/g, '\n')).toString('base64url');

    return {
      configured: true,
      token: `${header}.${payload}.${signature}`,
      roomName: `${appId}/${DEFAULT_ROOM_ID}`,
    };
  }
);
