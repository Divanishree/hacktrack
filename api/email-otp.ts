import crypto from 'crypto';
import { getAdminDb, sendEmailViaEmailJsRest, verifyCaller } from './_shared.js';

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_HOUR = 5;

function hashOtp(otp: string, salt: string) {
  return crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex');
}

interface Req {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: { action?: 'send' | 'verify'; email?: string; otp?: string };
}
interface Res {
  status: (code: number) => Res;
  json: (data: unknown) => void;
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const caller = await verifyCaller(req.headers.authorization);
    const db = getAdminDb();
    const action = req.body?.action;
    const verRef = db.collection('emailVerification').doc(caller.uid);

    if (action === 'send') {
      const email = String(req.body?.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }

      const prevSnap = await verRef.get();
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      let requestsInWindow = 1;
      let windowStartMs = nowMs;

      if (prevSnap.exists) {
        const prev = prevSnap.data()!;
        const lastSentMs = prev.lastSentAt ? Date.parse(prev.lastSentAt) : 0;
        if (nowMs - lastSentMs < OTP_COOLDOWN_MS) {
          const waitSec = Math.ceil((OTP_COOLDOWN_MS - (nowMs - lastSentMs)) / 1000);
          return res.status(429).json({ error: `Please wait ${waitSec}s before resending.` });
        }
        const prevWinMs = prev.windowStartAt ? Date.parse(prev.windowStartAt) : 0;
        if (nowMs - prevWinMs < 60 * 60 * 1000) {
          requestsInWindow = Number(prev.requestsInWindow || 0) + 1;
          windowStartMs = prevWinMs;
          if (requestsInWindow > OTP_MAX_PER_HOUR) {
            return res.status(429).json({ error: 'Hourly verification request limit reached.' });
          }
        }
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      const salt = crypto.randomBytes(16).toString('hex');
      const otpHash = hashOtp(otp, salt);
      const expiresAt = new Date(nowMs + OTP_EXPIRY_MS).toISOString();

      const result = await sendEmailViaEmailJsRest({
        dedupeKey: `otp_${caller.uid}_${nowMs}`,
        recipientUid: caller.uid,
        recipientEmail: email,
        recipientName: caller.displayName,
        notificationType: 'EMAIL_VERIFICATION_OTP',
        templateKind: 'otp',
        allowUnverified: true,
        templateParams: {
          recipient_email: email,
          recipient_name: caller.displayName,
          subject: 'HACKTRACK – Your Email Verification Code',
          verification_code: otp,
          notification_message: 'Use this 6-digit code to verify your email address for HACKTRACK. It expires in 10 minutes.',
        },
      });

      if (result.status !== 'SENT') {
        return res.status(502).json({ error: result.errorMessage || 'Failed to send verification email.' });
      }

      await verRef.set({
        uid: caller.uid,
        email,
        otpHash,
        salt,
        expiresAt,
        attempts: 0,
        verifiedAt: null,
        lastSentAt: nowIso,
        windowStartAt: new Date(windowStartMs).toISOString(),
        requestsInWindow,
      });

      return res.status(200).json({ success: true, email, expiresAt, cooldownSeconds: 60 });
    }

    if (action === 'verify') {
      const otp = String(req.body?.otp || '').trim();
      if (!/^\d{6}$/.test(otp)) {
        return res.status(400).json({ error: 'Enter the 6-digit numeric OTP code.' });
      }

      const snap = await verRef.get();
      if (!snap.exists) {
        return res.status(404).json({ error: 'No active verification code found. Request a new one.' });
      }
      const rec = snap.data()!;
      if (rec.verifiedAt) return res.status(400).json({ error: 'Verification code already used.' });
      if (Date.now() > Date.parse(rec.expiresAt || '')) {
        await verRef.delete().catch(() => {});
        return res.status(410).json({ error: 'Verification code expired. Request a new one.' });
      }

      const attempts = Number(rec.attempts || 0);
      if (attempts >= OTP_MAX_ATTEMPTS) {
        await verRef.delete().catch(() => {});
        return res.status(429).json({ error: 'Too many incorrect attempts. Request a new OTP.' });
      }

      const expected = Buffer.from(String(rec.otpHash || ''), 'hex');
      const actual = Buffer.from(hashOtp(otp, String(rec.salt || '')), 'hex');
      const ok = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

      if (!ok) {
        await verRef.update({ attempts: attempts + 1 });
        return res.status(403).json({
          error: `Incorrect code. ${Math.max(0, OTP_MAX_ATTEMPTS - (attempts + 1))} attempt(s) remaining.`,
        });
      }

      const nowIso = new Date().toISOString();
      const verifiedEmail = String(rec.email);
      const batch = db.batch();
      batch.update(db.collection('users').doc(caller.uid), {
        email: verifiedEmail,
        emailVerified: true,
        emailVerifiedAt: nowIso,
        updatedAt: nowIso,
      });
      batch.delete(verRef);
      batch.set(db.collection('activityLogs').doc(), {
        userId: caller.uid,
        username: caller.username,
        displayName: caller.displayName,
        teamId: caller.teamId,
        action: 'EMAIL_VERIFIED',
        taskId: null,
        timestamp: nowIso,
        details: `${caller.displayName} verified their email address.`,
      });
      await batch.commit();

      return res.status(200).json({
        success: true,
        email: verifiedEmail,
        emailVerified: true,
        emailVerifiedAt: nowIso,
      });
    }

    return res.status(400).json({ error: 'Invalid action.' });
  } catch (err) {
    return res.status(401).json({ error: err instanceof Error ? err.message : 'Request failed' });
  }
}
