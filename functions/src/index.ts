import * as admin from 'firebase-admin';
import * as crypto from 'crypto';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';

admin.initializeApp();

const db = admin.firestore();
const auth = admin.auth();

const REGION = 'asia-south1'; // IIT Madras / Mumbai region
const DEFAULT_TEAM_ID = 'iitm-hackathon-2026';
const USERNAME_DOMAIN = process.env.USERNAME_EMAIL_DOMAIN || 'hacktrack.internal';

interface PredefinedSlot {
  username: string;
  displayName: string;
  role: 'ADMIN' | 'TEAM_MEMBER';
  title: string;
}

/**
 * Fixed predefined usernames eligible for self-service first-time password creation.
 * NO activation codes or invitation codes are required — usernames are claimed atomically once.
 * IMPORTANT SECURITY NOTE: See FIREBASE_SETUP.md regarding the trade-off of excluding
 * activation codes (first claimant for an unused predefined username wins that slot).
 */
const PREDEFINED_REGISTRY: Record<string, PredefinedSlot> = {
  hyprpranav: {
    username: 'Hyprpranav',
    displayName: 'Hyprpranav',
    role: 'ADMIN',
    title: 'Admin',
  },
  divanishree: {
    username: 'Divanishree',
    displayName: 'Divanishree',
    role: 'TEAM_MEMBER',
    title: 'Team Member',
  },
  sivasankari: {
    username: 'Sivasankari',
    displayName: 'Sivasankari',
    role: 'TEAM_MEMBER',
    title: 'Team Member',
  },
  sujin: {
    username: 'Sujin',
    displayName: 'Sujin',
    role: 'TEAM_MEMBER',
    title: 'Team Member',
  },
};

function normalizeUsername(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

function toAuthEmail(normalized: string): string {
  return `${normalized}@${USERNAME_DOMAIN}`;
}

function validatePassword(password: string): void {
  if (typeof password !== 'string' || password.length < 8) {
    throw new HttpsError('invalid-argument', 'Password must be at least 8 characters long.');
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    throw new HttpsError(
      'invalid-argument',
      'Password must include uppercase, lowercase letters, and a number.'
    );
  }
}

/**
 * Check whether a predefined username is valid and still unclaimed.
 * Does NOT leak emails, UIDs, or any sensitive account metadata.
 */
export const checkUsernameStatus = onCall({ region: REGION }, async (request) => {
  const normalized = normalizeUsername(request.data?.username);
  const slot = PREDEFINED_REGISTRY[normalized];

  if (!slot) {
    return { eligible: false, claimed: false, reason: 'NOT_PREDEFINED' };
  }

  const claimSnap = await db.collection('usernames').doc(normalized).get();
  return {
    eligible: true,
    claimed: claimSnap.exists,
    username: slot.username,
    displayName: slot.displayName,
    role: slot.role,
  };
});

/**
 * Atomic First-Time Self-Service Account Creation (No Activation Code).
 * 1. Verifies username is one of the four predefined slots.
 * 2. Validates password strength server-side.
 * 3. Runs a Firestore transaction to atomically claim `usernames/{normalized}`.
 * 4. Creates the Firebase Auth user with mapped internal email + custom role claim.
 * 5. Writes `users/{uid}` and logs `ACCOUNT_CREATED` activity.
 * 6. Rolls back the username claim if Auth creation fails.
 */
export const claimAccount = onCall({ region: REGION }, async (request) => {
  const normalized = normalizeUsername(request.data?.username);
  const password = request.data?.password;
  const confirmPassword = request.data?.confirmPassword;

  const slot = PREDEFINED_REGISTRY[normalized];
  if (!slot) {
    throw new HttpsError(
      'permission-denied',
      'Only the four predefined HACKTRACK team usernames are eligible for registration.'
    );
  }

  validatePassword(password);
  if (password !== confirmPassword) {
    throw new HttpsError('invalid-argument', 'Passwords do not match.');
  }

  const usernameRef = db.collection('usernames').doc(normalized);
  const email = toAuthEmail(normalized);

  // Step 1: Atomic reservation inside a Firestore transaction
  await db.runTransaction(async (tx) => {
    const existing = await tx.get(usernameRef);
    if (existing.exists) {
      throw new HttpsError(
        'already-exists',
        `The username "${slot.username}" has already been registered. Please use Login instead.`
      );
    }
    tx.set(usernameRef, {
      username: slot.username,
      normalizedUsername: normalized,
      role: slot.role,
      status: 'RESERVING',
      reservedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  });

  // Step 2: Create Firebase Auth account & assign role custom claim server-side
  let userRecord: admin.auth.UserRecord;
  try {
    userRecord = await auth.createUser({
      email,
      password,
      displayName: slot.displayName,
      disabled: false,
    });
    await auth.setCustomUserClaims(userRecord.uid, {
      role: slot.role,
      username: slot.username,
      teamId: DEFAULT_TEAM_ID,
    });
  } catch (err: unknown) {
    // Roll back reservation if Auth creation failed
    await usernameRef.delete().catch(() => {});
    const code = (err as { code?: string })?.code;
    if (code === 'auth/email-already-exists') {
      throw new HttpsError(
        'already-exists',
        `The username "${slot.username}" is already registered. Please log in.`
      );
    }
    throw new HttpsError('internal', 'Failed to create authentication account. Please try again.');
  }

  // Step 3: Finalize claim + user profile + immutable audit log
  const nowIso = new Date().toISOString();
  const batch = db.batch();

  batch.set(usernameRef, {
    username: slot.username,
    normalizedUsername: normalized,
    uid: userRecord.uid,
    role: slot.role,
    status: 'CLAIMED',
    claimedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  batch.set(db.collection('users').doc(userRecord.uid), {
    uid: userRecord.uid,
    username: slot.username,
    normalizedUsername: normalized,
    displayName: slot.displayName,
    role: slot.role,
    title: slot.title,
    teamId: DEFAULT_TEAM_ID,
    createdAt: nowIso,
    isActive: true,
    lastLoginAt: nowIso,
    lastActiveAt: nowIso,
  });

  batch.set(db.collection('activityLogs').doc(), {
    userId: userRecord.uid,
    username: slot.username,
    displayName: slot.displayName,
    teamId: DEFAULT_TEAM_ID,
    action: 'ACCOUNT_CREATED',
    taskId: null,
    timestamp: nowIso,
    details: `${slot.username} activated their ${slot.role} account via self-service registration.`,
  });

  await batch.commit();

  // Issue a custom token so the client can immediately sign in smoothly
  const customToken = await auth.createCustomToken(userRecord.uid, {
    role: slot.role,
    username: slot.username,
    teamId: DEFAULT_TEAM_ID,
  });

  return {
    success: true,
    uid: userRecord.uid,
    username: slot.username,
    role: slot.role,
    customToken,
  };
});

/**
 * Admin-only callable to create additional team member accounts securely.
 */
export const createTeamMember = onCall({ region: REGION }, async (request) => {
  if (!request.auth || request.auth.token.role !== 'ADMIN') {
    throw new HttpsError('permission-denied', 'Only administrators can create team accounts.');
  }

  const rawUsername = String(request.data?.username || '').trim();
  const normalized = normalizeUsername(rawUsername);
  const displayName = String(request.data?.displayName || rawUsername).trim();
  const title = String(request.data?.title || 'Hackathon Team Member').trim();
  const password = String(request.data?.password || '');

  if (!/^[a-z0-9._-]{3,32}$/.test(normalized)) {
    throw new HttpsError('invalid-argument', 'Invalid username format.');
  }
  validatePassword(password);

  const usernameRef = db.collection('usernames').doc(normalized);
  const email = toAuthEmail(normalized);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(usernameRef);
    if (snap.exists) {
      throw new HttpsError('already-exists', `Username "${rawUsername}" is already taken.`);
    }
    tx.set(usernameRef, {
      username: rawUsername,
      normalizedUsername: normalized,
      role: 'TEAM_MEMBER',
      status: 'RESERVING',
      reservedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  });

  let userRecord: admin.auth.UserRecord;
  try {
    userRecord = await auth.createUser({
      email,
      password,
      displayName,
    });
    await auth.setCustomUserClaims(userRecord.uid, {
      role: 'TEAM_MEMBER',
      username: rawUsername,
      teamId: DEFAULT_TEAM_ID,
    });
  } catch (err) {
    await usernameRef.delete().catch(() => {});
    throw new HttpsError('internal', 'Failed to create team member account.');
  }

  const nowIso = new Date().toISOString();
  await db.collection('users').doc(userRecord.uid).set({
    uid: userRecord.uid,
    username: rawUsername,
    normalizedUsername: normalized,
    displayName,
    title,
    role: 'TEAM_MEMBER',
    teamId: DEFAULT_TEAM_ID,
    createdAt: nowIso,
    isActive: true,
    lastLoginAt: null,
    lastActiveAt: null,
  });

  await usernameRef.set({
    username: rawUsername,
    normalizedUsername: normalized,
    uid: userRecord.uid,
    role: 'TEAM_MEMBER',
    status: 'CLAIMED',
    claimedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { success: true, uid: userRecord.uid, username: rawUsername };
});

/**
 * Real-time Firestore trigger: notifies assigned member when a task is assigned or updated.
 */
export const onTaskWritten = onDocumentWritten(
  { document: 'tasks/{taskId}', region: REGION },
  async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!after) return;

    const taskId = event.params.taskId;
    const nowIso = new Date().toISOString();

    // New task assigned to someone else
    if (!before && after.assignedTo && after.assignedTo !== after.createdBy) {
      await db.collection('notifications').add({
        recipientId: after.assignedTo,
        teamId: after.teamId || DEFAULT_TEAM_ID,
        title: 'New Task Assigned',
        message: `You were assigned "${after.title}" (Due: ${after.dueDate}).`,
        type: 'TASK_ASSIGNED',
        relatedTaskId: taskId,
        isRead: false,
        createdAt: nowIso,
      });
    }

    // Reassigned to a different member
    if (before && before.assignedTo !== after.assignedTo && after.assignedTo) {
      await db.collection('notifications').add({
        recipientId: after.assignedTo,
        teamId: after.teamId || DEFAULT_TEAM_ID,
        title: 'Task Reassigned to You',
        message: `"${after.title}" has been assigned to you (Due: ${after.dueDate}).`,
        type: 'TASK_ASSIGNED',
        relatedTaskId: taskId,
        isRead: false,
        createdAt: nowIso,
      });
    }
  }
);

/**
 * Daily scheduled job (09:00 IST) to detect overdue tasks and create deduplicated notifications.
 */
export const dailyOverdueCheck = onSchedule(
  { schedule: '0 9 * * *', timeZone: 'Asia/Kolkata', region: REGION },
  async () => {
    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
    const snapshot = await db
      .collection('tasks')
      .where('status', 'in', ['To Do', 'In Progress'])
      .get();

    const overdueByUser: Record<string, string[]> = {};
    snapshot.forEach((doc) => {
      const data = doc.data();
      if (data.dueDate && data.dueDate < todayStr && data.assignedTo) {
        overdueByUser[data.assignedTo] = overdueByUser[data.assignedTo] || [];
        overdueByUser[data.assignedTo].push(data.title);
      }
    });

    const batch = db.batch();
    const nowIso = new Date().toISOString();

    for (const [uid, titles] of Object.entries(overdueByUser)) {
      const dedupeId = `overdue-${uid}-${todayStr}`;
      const notifRef = db.collection('notifications').doc(dedupeId);
      batch.set(
        notifRef,
        {
          recipientId: uid,
          teamId: DEFAULT_TEAM_ID,
          title: 'Overdue Tasks Attention Needed',
          message: `You have ${titles.length} incomplete task${titles.length > 1 ? 's' : ''} from previous days. Complete them to stay on track.`,
          type: 'OVERDUE',
          dedupeKey: dedupeId,
          isRead: false,
          createdAt: nowIso,
        },
        { merge: true }
      );
    }

    await batch.commit();
  }
);

/**
 * Admin-only announcement broadcaster.
 */
export const sendAnnouncement = onCall({ region: REGION }, async (request) => {
  if (!request.auth || request.auth.token.role !== 'ADMIN') {
    throw new HttpsError('permission-denied', 'Only admins can broadcast announcements.');
  }

  const title = String(request.data?.title || '').trim();
  const message = String(request.data?.message || '').trim();
  if (!title || !message) {
    throw new HttpsError('invalid-argument', 'Title and message are required.');
  }

  const nowIso = new Date().toISOString();
  await db.collection('notifications').add({
    recipientId: 'ALL',
    teamId: DEFAULT_TEAM_ID,
    title,
    message,
    type: 'ANNOUNCEMENT',
    isRead: false,
    createdAt: nowIso,
  });

  await db.collection('activityLogs').add({
    userId: request.auth.uid,
    username: request.auth.token.username || 'Hyprpranav',
    displayName: request.auth.token.username || 'Hyprpranav',
    teamId: DEFAULT_TEAM_ID,
    action: 'ANNOUNCEMENT_SENT',
    timestamp: nowIso,
    details: `Broadcast announcement: "${title}"`,
  });

  return { success: true };
});

/**
 * Generates a short-lived signed Cloudinary upload payload (for Blaze plan users).
 * Requires backend secrets: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.
 */
export const getCloudinaryUploadSignature = onCall({ region: REGION }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required to upload files.');
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new HttpsError(
      'failed-precondition',
      'Cloudinary backend secrets are not configured on Cloud Functions.'
    );
  }

  const reflectionId = String(request.data?.reflectionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const fileName = String(request.data?.fileName || '').trim();
  const fileSize = Number(request.data?.fileSize || 0);
  const mimeType = String(request.data?.mimeType || '');

  const allowedExt = new Set([
    'jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf', 'txt', 'md', 'csv', 'json', 'doc', 'docx', 'pptx', 'zip',
  ]);
  const ext = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
  if (!reflectionId || !fileName || !allowedExt.has(ext)) {
    throw new HttpsError('invalid-argument', 'Invalid reflection ID or unsupported file type.');
  }
  if (fileSize <= 0 || fileSize > 10 * 1024 * 1024) {
    throw new HttpsError('invalid-argument', 'File must be between 1 byte and 10 MB.');
  }

  const isImage = mimeType.startsWith('image/') && ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);
  const resourceType: 'image' | 'raw' = isImage ? 'image' : 'raw';
  const safeBase = fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  const folder = `hacktrack/reflections/${request.auth.uid}/${reflectionId}`;
  const publicId = `${Date.now()}_${safeBase}`;
  const timestamp = Math.floor(Date.now() / 1000);

  const paramsToSign = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}`;
  const signature = crypto
    .createHash('sha1')
    .update(`${paramsToSign}${apiSecret}`)
    .digest('hex');

  return { cloudName, apiKey, signature, timestamp, folder, publicId, resourceType };
});

// Export Email Verification + EmailJS + Meeting Management Cloud Functions
export {
  requestEmailVerificationOtp,
  verifyEmailOtp,
  createMeeting,
  updateMeeting,
  startMeeting,
  endMeetingForEveryone,
  recordMeetingAttendance,
  checkScheduledMeetingReminders,
  getJitsiMeetingToken,
} from './meetingFunctions';
