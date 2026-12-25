import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

/**
 * Shared Firebase Admin initializer for Vercel Serverless Functions (`api/*.ts`).
 * Uses modular `firebase-admin/*` ESM imports for full compatibility with `"type": "module"`
 * and `firebase-admin@13.x`.
 * Reads FIREBASE_SERVICE_ACCOUNT_JSON strictly from Vercel Secret Environment Variables.
 */
function ensureAdminApp() {
  if (!getApps().length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) {
      throw new Error(
        'Missing FIREBASE_SERVICE_ACCOUNT_JSON in Vercel Environment Variables. Download it from Firebase Console → Project Settings → Service accounts → Generate new private key, then add it as a Secret in Vercel and Redeploy.'
      );
    }
    let serviceAccount: Record<string, string>;
    try {
      serviceAccount = JSON.parse(raw) as Record<string, string>;
    } catch {
      throw new Error(
        'FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON. Make sure you pasted the complete contents of the downloaded service account .json file.'
      );
    }
    initializeApp({
      credential: cert(serviceAccount as Parameters<typeof cert>[0]),
    });
  }
}

export function getAdminDb() {
  ensureAdminApp();
  return getFirestore();
}

export function getAdminFieldValue() {
  return FieldValue;
}

export interface VerifiedCaller {
  uid: string;
  username: string;
  displayName: string;
  role: string;
  teamId: string;
  email: string;
  emailVerified: boolean;
}

export async function verifyCaller(
  authHeader: string | string[] | undefined
): Promise<VerifiedCaller> {
  const header = String(authHeader || '');
  const idToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!idToken) throw new Error('Missing authentication token.');

  ensureAdminApp();
  const decoded = await getAuth().verifyIdToken(idToken);
  const snap = await getFirestore().collection('users').doc(decoded.uid).get();
  if (!snap.exists) throw new Error('Authenticated user profile not found.');

  const data = snap.data()!;
  return {
    uid: decoded.uid,
    username: String(data.username || ''),
    displayName: String(data.displayName || data.username || 'Member'),
    role: String(data.role || 'TEAM_MEMBER'),
    teamId: String(data.teamId || 'iitm-hackathon-2026'),
    email: String(data.email || ''),
    emailVerified: data.emailVerified === true,
  };
}

export async function sendEmailViaEmailJsRest(opts: {
  dedupeKey: string;
  meetingId?: string | null;
  recipientUid: string;
  recipientEmail: string;
  recipientName: string;
  notificationType: string;
  templateKind: 'otp' | 'meeting';
  templateParams: Record<string, string>;
  allowUnverified?: boolean;
  isEmailVerified?: boolean;
}): Promise<{
  status: 'SENT' | 'FAILED' | 'SKIPPED_UNVERIFIED' | 'NOT_CONFIGURED' | 'DUPLICATE';
  errorMessage?: string;
}> {
  const db = getAdminDb();
  const logRef = db.collection('emailNotifications').doc(opts.dedupeKey);

  const existing = await logRef.get();
  if (existing.exists && existing.data()?.deliveryStatus === 'SENT') {
    return { status: 'DUPLICATE' };
  }

  if (!opts.allowUnverified && !opts.isEmailVerified) {
    await logRef.set(
      {
        notificationId: opts.dedupeKey,
        meetingId: opts.meetingId || null,
        recipientUid: opts.recipientUid,
        recipientEmail: opts.recipientEmail || '',
        recipientName: opts.recipientName,
        notificationType: opts.notificationType,
        subject: opts.templateParams.subject || '',
        deliveryStatus: 'SKIPPED_UNVERIFIED',
        sentAt: new Date().toISOString(),
        errorMessage: 'Recipient email is not verified yet.',
        attempts: 0,
      },
      { merge: true }
    );
    return { status: 'SKIPPED_UNVERIFIED' };
  }

  const serviceId = process.env.EMAILJS_SERVICE_ID || '';
  const publicKey = process.env.EMAILJS_PUBLIC_KEY || '';
  const privateKey = process.env.EMAILJS_PRIVATE_KEY || '';
  const templateId =
    opts.templateKind === 'otp'
      ? process.env.EMAILJS_TEMPLATE_OTP || ''
      : process.env.EMAILJS_TEMPLATE_MEETING || '';

  if (!serviceId || !publicKey || !privateKey || !templateId) {
    const missing = [
      !serviceId && 'EMAILJS_SERVICE_ID',
      !publicKey && 'EMAILJS_PUBLIC_KEY',
      !privateKey && 'EMAILJS_PRIVATE_KEY',
      !templateId && (opts.templateKind === 'otp' ? 'EMAILJS_TEMPLATE_OTP' : 'EMAILJS_TEMPLATE_MEETING'),
    ].filter(Boolean);
    const msg = `Missing Vercel Environment Variable(s): ${missing.join(', ')}.`;
    await logRef.set(
      {
        notificationId: opts.dedupeKey,
        meetingId: opts.meetingId || null,
        recipientUid: opts.recipientUid,
        recipientEmail: opts.recipientEmail,
        recipientName: opts.recipientName,
        notificationType: opts.notificationType,
        subject: opts.templateParams.subject || '',
        deliveryStatus: 'NOT_CONFIGURED',
        sentAt: new Date().toISOString(),
        errorMessage: msg,
        attempts: 0,
      },
      { merge: true }
    );
    return { status: 'NOT_CONFIGURED', errorMessage: msg };
  }

  let lastError = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const resp = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: serviceId,
          template_id: templateId,
          user_id: publicKey,
          accessToken: privateKey,
          template_params: opts.templateParams,
        }),
      });

      if (!resp.ok) {
        const bodyText = await resp.text().catch(() => '');
        throw new Error(`EmailJS HTTP ${resp.status}: ${bodyText || 'Request rejected'}`);
      }

      await logRef.set({
        notificationId: opts.dedupeKey,
        meetingId: opts.meetingId || null,
        recipientUid: opts.recipientUid,
        recipientEmail: opts.recipientEmail,
        recipientName: opts.recipientName,
        notificationType: opts.notificationType,
        subject: opts.templateParams.subject || '',
        deliveryStatus: 'SENT',
        sentAt: new Date().toISOString(),
        errorMessage: null,
        attempts: attempt,
      });
      return { status: 'SENT' };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'EmailJS send failed';
      if (attempt < 3) await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }

  await logRef.set({
    notificationId: opts.dedupeKey,
    meetingId: opts.meetingId || null,
    recipientUid: opts.recipientUid,
    recipientEmail: opts.recipientEmail,
    recipientName: opts.recipientName,
    notificationType: opts.notificationType,
    subject: opts.templateParams.subject || '',
    deliveryStatus: 'FAILED',
    sentAt: new Date().toISOString(),
    errorMessage: lastError,
    attempts: 3,
  });
  return { status: 'FAILED', errorMessage: lastError };
}

export async function broadcastMeetingEmail(params: {
  teamId: string;
  meetingId: string;
  notificationType: string;
  dedupeSuffix: string;
  subject: string;
  meetingTitle: string;
  meetingDescription: string;
  scheduledDate: string;
  scheduledTime: string;
  meetingUrl: string;
  creatorName: string;
  meetingStatus: string;
  message: string;
  attendanceSummary?: string;
  onlyUids?: string[];
}) {
  const db = getAdminDb();
  const snap = await db.collection('users').where('teamId', '==', params.teamId).get();
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const docSnap of snap.docs) {
    const u = docSnap.data();
    const uid = docSnap.id;
    if (params.onlyUids && !params.onlyUids.includes(uid)) continue;

    const email = String(u.email || '').trim();
    const isVerified = u.emailVerified === true && email.length > 0;
    const dedupeKey = `${params.meetingId}_${params.notificationType}_${params.dedupeSuffix}_${uid}`;

    const res = await sendEmailViaEmailJsRest({
      dedupeKey,
      meetingId: params.meetingId,
      recipientUid: uid,
      recipientEmail: email,
      recipientName: String(u.displayName || u.username || 'Team Member'),
      notificationType: params.notificationType,
      templateKind: 'meeting',
      isEmailVerified: isVerified,
      templateParams: {
        recipient_email: email,
        recipient_name: String(u.displayName || u.username || 'Team Member'),
        subject: params.subject,
        meeting_title: params.meetingTitle,
        meeting_description: params.meetingDescription || 'No description provided.',
        scheduled_date: params.scheduledDate,
        scheduled_time: `${params.scheduledTime} IST`,
        meeting_url: params.meetingUrl,
        creator_name: params.creatorName,
        meeting_status: params.meetingStatus,
        notification_message: params.message,
        attendance_summary: params.attendanceSummary || '',
      },
    });
    if (res.status === 'SENT') sent++;
    else if (res.status === 'FAILED' || res.status === 'NOT_CONFIGURED') failed++;
    else skipped++;
  }
  return { sent, failed, skipped };
}
