import * as admin from 'firebase-admin';
import emailjs from '@emailjs/nodejs';
import { defineSecret } from 'firebase-functions/params';

export const emailjsPrivateKeySecret = defineSecret('EMAILJS_PRIVATE_KEY');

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

export interface EmailTemplatePayload {
  recipient_email: string;
  recipient_name: string;
  subject: string;
  meeting_title?: string;
  meeting_description?: string;
  scheduled_date?: string;
  scheduled_time?: string;
  meeting_url?: string;
  creator_name?: string;
  meeting_status?: string;
  verification_code?: string;
  notification_message: string;
  attendance_summary?: string;
}

export interface SendEmailOptions {
  dedupeKey: string;
  meetingId?: string | null;
  recipientUid: string;
  recipientEmail: string;
  recipientName: string;
  notificationType: EmailNotificationType;
  templateKind: 'otp' | 'meeting';
  templateParams: EmailTemplatePayload;
  allowUnverified?: boolean; // TRUE strictly for EMAIL_VERIFICATION_OTP
  isEmailVerified?: boolean;
}

function getEmailJsConfig() {
  const serviceId = process.env.EMAILJS_SERVICE_ID || '';
  const publicKey = process.env.EMAILJS_PUBLIC_KEY || '';
  const privateKey = emailjsPrivateKeySecret.value() || process.env.EMAILJS_PRIVATE_KEY || '';
  const otpTemplateId = process.env.EMAILJS_TEMPLATE_OTP || '';
  const meetingTemplateId = process.env.EMAILJS_TEMPLATE_MEETING || '';

  const isPlaceholder = (v: string) => !v || v.startsWith('YOUR_');
  const configured =
    !isPlaceholder(serviceId) &&
    !isPlaceholder(publicKey) &&
    !isPlaceholder(privateKey);

  return {
    configured,
    serviceId,
    publicKey,
    privateKey,
    otpTemplateId,
    meetingTemplateId,
  };
}

/**
 * Reusable, idempotent EmailJS backend sender with retry backoff and Firestore delivery logging.
 * NEVER exposes private keys, NEVER logs OTP codes, and NEVER fakes successful delivery.
 */
export async function sendEmailViaEmailJS(opts: SendEmailOptions): Promise<{
  status: 'SENT' | 'FAILED' | 'SKIPPED_UNVERIFIED' | 'NOT_CONFIGURED' | 'DUPLICATE';
  errorMessage?: string;
}> {
  const db = admin.firestore();
  const logRef = db.collection('emailNotifications').doc(opts.dedupeKey);

  // Duplicate prevention check (idempotent delivery log)
  const existing = await logRef.get();
  if (existing.exists && existing.data()?.deliveryStatus === 'SENT') {
    return { status: 'DUPLICATE' };
  }

  // Strictly block meeting notifications to unverified email addresses
  if (!opts.allowUnverified && !opts.isEmailVerified) {
    await logRef.set(
      {
        notificationId: opts.dedupeKey,
        meetingId: opts.meetingId || null,
        recipientUid: opts.recipientUid,
        recipientEmail: opts.recipientEmail || '',
        recipientName: opts.recipientName,
        notificationType: opts.notificationType,
        subject: opts.templateParams.subject,
        deliveryStatus: 'SKIPPED_UNVERIFIED',
        sentAt: new Date().toISOString(),
        errorMessage: 'Recipient email is not verified yet.',
        attempts: 0,
      },
      { merge: true }
    );
    return { status: 'SKIPPED_UNVERIFIED' };
  }

  const cfg = getEmailJsConfig();
  const templateId = opts.templateKind === 'otp' ? cfg.otpTemplateId : cfg.meetingTemplateId;

  if (!cfg.configured || !templateId || templateId.startsWith('YOUR_')) {
    const errMsg =
      'EmailJS credentials are not fully configured in Firebase Cloud Functions / Secret Manager.';
    await logRef.set(
      {
        notificationId: opts.dedupeKey,
        meetingId: opts.meetingId || null,
        recipientUid: opts.recipientUid,
        recipientEmail: opts.recipientEmail,
        recipientName: opts.recipientName,
        notificationType: opts.notificationType,
        subject: opts.templateParams.subject,
        deliveryStatus: 'NOT_CONFIGURED',
        sentAt: new Date().toISOString(),
        errorMessage: errMsg,
        attempts: 0,
      },
      { merge: true }
    );
    return { status: 'NOT_CONFIGURED', errorMessage: errMsg };
  }

  // Controlled retry loop (up to 3 total attempts with exponential backoff)
  const maxAttempts = 3;
  let lastError = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await emailjs.send(cfg.serviceId, templateId, opts.templateParams as unknown as Record<string, unknown>, {
        publicKey: cfg.publicKey,
        privateKey: cfg.privateKey,
      });

      await logRef.set({
        notificationId: opts.dedupeKey,
        meetingId: opts.meetingId || null,
        recipientUid: opts.recipientUid,
        recipientEmail: opts.recipientEmail,
        recipientName: opts.recipientName,
        notificationType: opts.notificationType,
        subject: opts.templateParams.subject,
        deliveryStatus: 'SENT',
        sentAt: new Date().toISOString(),
        errorMessage: null,
        attempts: attempt,
      });

      return { status: 'SENT' };
    } catch (err: unknown) {
      lastError =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'text' in err
            ? String((err as { text?: string }).text)
            : 'EmailJS request failed.';
      if (attempt < maxAttempts) {
        await new Promise((res) => setTimeout(res, 600 * attempt));
      }
    }
  }

  await logRef.set({
    notificationId: opts.dedupeKey,
    meetingId: opts.meetingId || null,
    recipientUid: opts.recipientUid,
    recipientEmail: opts.recipientEmail,
    recipientName: opts.recipientName,
    notificationType: opts.notificationType,
    subject: opts.templateParams.subject,
    deliveryStatus: 'FAILED',
    sentAt: new Date().toISOString(),
    errorMessage: lastError,
    attempts: maxAttempts,
  });

  return { status: 'FAILED', errorMessage: lastError };
}

/**
 * Helper: Broadcast a meeting email strictly to all verified users in the team.
 */
export async function sendMeetingNotificationToTeam(params: {
  teamId: string;
  meetingId: string;
  notificationType: Exclude<EmailNotificationType, 'EMAIL_VERIFICATION_OTP'>;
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
}): Promise<{ sent: number; failed: number; skipped: number }> {
  const db = admin.firestore();
  const snap = await db.collection('users').where('teamId', '==', params.teamId).get();

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const docSnap of snap.docs) {
    const user = docSnap.data();
    const uid = docSnap.id;

    if (params.onlyUids && !params.onlyUids.includes(uid)) continue;

    const email = String(user.email || '').trim();
    const isVerified = user.emailVerified === true && email.length > 0;
    const dedupeKey = `${params.meetingId}_${params.notificationType}_${params.dedupeSuffix}_${uid}`;

    const result = await sendEmailViaEmailJS({
      dedupeKey,
      meetingId: params.meetingId,
      recipientUid: uid,
      recipientEmail: email,
      recipientName: String(user.displayName || user.username || 'Team Member'),
      notificationType: params.notificationType,
      templateKind: 'meeting',
      isEmailVerified: isVerified,
      templateParams: {
        recipient_email: email,
        recipient_name: String(user.displayName || user.username || 'Team Member'),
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

    if (result.status === 'SENT') sent++;
    else if (result.status === 'FAILED' || result.status === 'NOT_CONFIGURED') failed++;
    else skipped++;
  }

  return { sent, failed, skipped };
}
