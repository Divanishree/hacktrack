import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { callRequestEmailOtp, callVerifyEmailOtp } from '../services/meetingService';
import { formatDateTime } from '../utils/dateUtils';

export const EmailVerificationCard: React.FC = () => {
  const { currentUser, isFirebaseConnected, isPreviewMode } = useApp();
  const { showToast } = useToast();

  const [email, setEmail] = useState(currentUser?.email || '');
  const [otp, setOtp] = useState('');
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser?.email && !email) setEmail(currentUser.email);
  }, [currentUser?.email, email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  if (!currentUser) return null;

  const isVerified = currentUser.emailVerified === true && Boolean(currentUser.email);
  const isPending = !isVerified && Boolean(pendingEmail);

  const handleSendOtp = async () => {
    setError(null);
    setInfo(null);
    const trimmed = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      setError('Please enter a valid personal email address.');
      return;
    }

    setSending(true);
    try {
      const res = await callRequestEmailOtp(trimmed);
      setPendingEmail(res.email);
      setCooldown(res.cooldownSeconds || 60);
      setInfo(`Verification code sent to ${res.email}. Valid for 10 minutes.`);
      showToast('Verification code sent', 'success', res.email);
    } catch (err) {
      setError((err as Error).message);
      showToast('Could not send OTP', 'error', (err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    setInfo(null);
    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Enter the 6-digit numeric verification code from your email.');
      return;
    }

    setVerifying(true);
    try {
      const res = await callVerifyEmailOtp(cleanOtp);
      setPendingEmail(null);
      setOtp('');
      setInfo(`Email verified successfully (${res.email})! Refreshing profile...`);
      showToast('Email Verified!', 'success', res.email);
      // Reload profile cleanly via auth state / page refresh if needed
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setError((err as Error).message);
      showToast('Verification failed', 'error', (err as Error).message);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="gradient-border-card space-y-4 p-6 lg:col-span-12">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-200/65 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
            <Mail className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#241b35]">
              Email Address & Verification
            </h2>
            <p className="text-xs text-[#6d5f80]">
              Used strictly for EmailJS meeting invitations, reminders, and absent-member alerts. Your username/password login stays unchanged.
            </p>
          </div>
        </div>

        {/* Status Badge */}
        {isVerified ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Email Verified
          </span>
        ) : isPending ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
            <Clock className="h-4 w-4" />
            Verification Pending
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
            <AlertCircle className="h-4 w-4" />
            Email Not Added
          </span>
        )}
      </div>

      {(!isFirebaseConnected || isPreviewMode) && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            OTP verification runs securely on Firebase Cloud Functions with <strong>@emailjs/nodejs</strong> and Secret Manager. It cannot run in Local Preview Mode.
          </span>
        </div>
      )}

      {isVerified && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            <span>
              Verified email: <strong>{currentUser.email}</strong>
            </span>
          </div>
          {currentUser.emailVerifiedAt && (
            <span className="text-[11px] text-emerald-700">
              Verified on {formatDateTime(currentUser.emailVerifiedAt)}
            </span>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {info && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{info}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Email Input & Send Code */}
        <div className="space-y-2.5">
          <label className="block text-xs font-semibold text-[#3f3354]">
            {isVerified ? 'Update Verified Email Address' : 'Add Email Address'}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@gmail.com"
              className="glass-input flex-1"
            />
            <button
              type="button"
              disabled={sending || cooldown > 0}
              onClick={handleSendOtp}
              className="btn-primary shrink-0 text-xs"
            >
              {sending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending...
                </>
              ) : cooldown > 0 ? (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Resend ({cooldown}s)
                </>
              ) : isPending ? (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Resend Code
                </>
              ) : (
                'Send Verification Code'
              )}
            </button>
          </div>
        </div>

        {/* OTP Code Input & Verify */}
        <div className="space-y-2.5">
          <label className="block text-xs font-semibold text-[#3f3354]">
            6-Digit Verification Code (OTP)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder="Enter 6-digit OTP"
              className="glass-input flex-1 font-mono tracking-widest"
            />
            <button
              type="button"
              disabled={verifying || otp.length !== 6}
              onClick={handleVerifyOtp}
              className="btn-secondary shrink-0 text-xs"
            >
              {verifying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  Verify Email
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <p className="text-[11px] text-[#6d5f80]">
        Security: OTPs are generated server-side with a cryptographic random generator, stored only as a salted SHA-256 hash, expire in 10 minutes, and allow at most 5 attempts. Only the backend can set <code className="font-mono text-violet-700">emailVerified = true</code>.
      </p>
    </div>
  );
};
