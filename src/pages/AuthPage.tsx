import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  evaluatePasswordStrength,
  findPredefinedAccount,
  PREDEFINED_ACCOUNTS,
} from '../utils/constants';
import { BrandLogo } from '../components/BrandLogo';
import { AmbientBackdrop } from '../components/AmbientBackdrop';

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthPage: React.FC = () => {
  const {
    isFirebaseConnected,
    login,
    registerFirstTime,
    forgotPassword,
    enterPreviewAs,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showPreviewPanel, setShowPreviewPanel] = useState(!isFirebaseConnected);

  const matchedSlot = findPredefinedAccount(username);
  const strength = evaluatePasswordStrength(password);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!username.trim()) {
      setError('Please enter your assigned HACKTRACK username.');
      return;
    }

    if (mode === 'register') {
      if (!matchedSlot) {
        setError(
          'Only the four predefined usernames (Hyprpranav, Divanishree, Sivasankari, Sujin) can register.'
        );
        return;
      }
      if (strength.score < 3) {
        setError('Please choose a stronger password (8+ chars with upper, lower, and number).');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    if (mode === 'login' && !password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await login(username.trim(), password, rememberMe);
      } else if (mode === 'register') {
        await registerFirstTime(matchedSlot!.username, password, confirmPassword);
      } else {
        await forgotPassword(username.trim());
        setSuccessMsg(
          'If this username is registered in Firebase Authentication, a password reset link has been sent.'
        );
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setError('Invalid username or password. First-time users can select "Create Account".');
      } else if (code === 'auth/email-already-in-use') {
        setError('This username has already been registered. Please switch to the "Login" tab instead.');
      } else if (code === 'auth/operation-not-allowed') {
        setError('Email/Password sign-in is not enabled yet in Firebase Console → Authentication.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many attempts. Please wait a moment and try again.');
      } else {
        setError((err as Error).message || 'Authentication failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden">
      {/* Persistent Full-Viewport Artwork with Live Ambient Animations */}
      <AmbientBackdrop variant="auth" />

      {/* Top Status Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 py-3 sm:px-8 sm:py-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-violet-200/80 bg-[#fffdf9]/90 px-3 py-1.5 backdrop-blur-xl">
          <BrandLogo size="sm" />
          <span className="hidden border-l border-violet-200/80 pl-2 text-[11px] font-medium text-violet-700 sm:inline">
            IIT Madras Hackathon
          </span>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-xl ${
            isFirebaseConnected
              ? 'border-emerald-300/45 bg-emerald-50/95 text-emerald-800'
              : 'border-amber-300/45 bg-amber-50/95 text-amber-900'
          }`}
        >
          {isFirebaseConnected ? (
            <>
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              Firebase Connected
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Firebase Not Connected · Local Preview Ready</span>
              <span className="sm:hidden">Local Preview</span>
            </>
          )}
        </div>
      </div>

      {/* Main Content positioned cleanly BELOW the artwork logo on both desktop & mobile */}
      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-64px)] max-w-5xl flex-col items-center justify-end px-4 pb-8 pt-[42vh] sm:pt-[44vh] md:justify-end md:pb-12 md:pt-[27vh]">
        <div className="grid w-full grid-cols-1 items-end gap-5 lg:grid-cols-12">
          {/* Primary Glassmorphic Auth Card */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="gradient-border-card w-full p-5 sm:p-7 lg:col-span-7"
          >
            {/* Mode Switcher */}
            <div className="mb-5 flex rounded-xl border border-violet-200/75 bg-violet-100/75 p-1">
              {[
                { id: 'login', label: 'Login', icon: Lock },
                { id: 'register', label: 'Create Account', icon: UserPlus },
                { id: 'forgot', label: 'Reset', icon: KeyRound },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchMode(tab.id as AuthMode)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all sm:text-sm ${
                      active
                        ? 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 text-white shadow-md'
                        : 'text-[#4a3f5e] hover:text-[#241b35]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="mb-4">
              <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">
                {mode === 'login' && 'Welcome back to HACKTRACK'}
                {mode === 'register' && 'First-Time Account Setup'}
                {mode === 'forgot' && 'Reset Your Password'}
              </h1>
              <p className="mt-1 text-xs text-[#4a3f5e] sm:text-sm">
                {mode === 'login' && 'Sign in with your assigned team username and password.'}
                {mode === 'register' &&
                  'Enter your predefined team username and choose your own password. No activation code required.'}
                {mode === 'forgot' &&
                  'Enter your assigned username to initiate a Firebase Authentication password reset.'}
              </p>
            </div>

            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-50 p-3 text-xs text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                  <span>{error}</span>
                </motion.div>
              )}
              {successMsg && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-50 p-3 text-xs text-emerald-800"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{successMsg}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Username Input */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#3f3354]">
                  Team Username
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-700/70" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g., Hyprpranav, Divanishree, Sivasankari, Sujin"
                    autoComplete="username"
                    className="glass-input pl-10"
                    required
                  />
                </div>

                {/* Live predefined username eligibility hint on Create Account */}
                {mode === 'register' && username.trim().length > 0 && (
                  <div className="mt-2">
                    {matchedSlot ? (
                      <div className="flex items-center justify-between rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-800">
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Predefined username verified: <strong>{matchedSlot.username}</strong>
                        </span>
                        <span className="rounded-full border border-violet-200/75 bg-violet-100/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#241b35]">
                          Role: {matchedSlot.role === 'ADMIN' ? 'ADMIN' : 'MEMBER'} (Fixed)
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-rose-700">
                        Not an eligible predefined username. Choose one of: Hyprpranav, Divanishree, Sivasankari, Sujin.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Password Field */}
              {mode !== 'forgot' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#3f3354]">
                    {mode === 'register' ? 'Create Password' : 'Password'}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-700/70" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'Create a strong password' : 'Enter your password'}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      className="glass-input pl-10 pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6d5f80] hover:text-[#241b35]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {/* Strength Indicator on Registration */}
                  {mode === 'register' && password.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((lvl) => (
                          <div
                            key={lvl}
                            className={`h-1.5 flex-1 rounded-full transition-colors ${
                              lvl <= strength.score ? strength.color : 'bg-violet-100/70'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#4a3f5e]">
                          Strength: <strong className="text-[#241b35]">{strength.label}</strong>
                        </span>
                        <span className="text-[#6d5f80]">8+ chars, A-Z, a-z, 0-9</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Confirm Password */}
              {mode === 'register' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#3f3354]">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-violet-700/70" />
                    <input
                      type={showConfirm ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      className="glass-input pl-10 pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6d5f80] hover:text-[#241b35]"
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              {/* Remember me & Forgot */}
              {mode === 'login' && (
                <div className="flex items-center justify-between text-xs">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[#4a3f5e]">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-violet-300 bg-white text-violet-600 focus:ring-violet-400/40"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="font-medium text-violet-700 transition hover:text-amber-900"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full py-3 text-sm"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {mode === 'login' ? 'Signing in...' : mode === 'register' ? 'Activating account...' : 'Sending reset...'}
                  </>
                ) : (
                  <>
                    {mode === 'login' && 'Sign In to HACKTRACK'}
                    {mode === 'register' && 'Create My Account'}
                    {mode === 'forgot' && 'Send Password Reset'}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            {mode === 'register' && (
              <p className="mt-3 text-[11px] leading-relaxed text-[#6d5f80]">
                Security note: Passwords are managed solely by Firebase Authentication and never stored in Firestore.
                Each predefined username can be claimed once; roles are assigned server-side by Cloud Functions.
              </p>
            )}
          </motion.div>

          {/* Local UI Preview Panel (ONLY shown when Firebase is NOT yet configured) */}
          {!isFirebaseConnected && (
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 }}
              className="gradient-border-card w-full p-5 lg:col-span-5"
            >
              <button
                type="button"
                onClick={() => setShowPreviewPanel((s) => !s)}
                className="flex w-full items-center justify-between text-left"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-700">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#241b35]">Explore UI Preview</h2>
                    <p className="text-[11px] text-amber-800">Local Sandbox · No Firebase keys yet</p>
                  </div>
                </div>
                <span className="text-xs font-medium text-violet-700">
                  {showPreviewPanel ? 'Hide' : 'Open'}
                </span>
              </button>

              {showPreviewPanel && (
                <div className="mt-4 space-y-3">
                  <p className="text-xs leading-relaxed text-[#4a3f5e]">
                    Real Firebase authentication activates once you add your project keys to{' '}
                    <code className="rounded bg-violet-100/70 px-1.5 py-0.5 font-mono text-[11px] text-amber-900">
                      .env
                    </code>
                    . Preview any role below right now in-memory:
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                    {PREDEFINED_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.username}
                        type="button"
                        onClick={() => enterPreviewAs(acc.username)}
                        className="group flex items-center justify-between rounded-xl border border-amber-200/65 bg-white/70 px-3 py-2.5 text-left transition hover:border-sky-400/45 hover:bg-white/95"
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            style={{
                              backgroundImage: `linear-gradient(135deg, ${acc.accentFrom}, ${acc.accentTo})`,
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white shadow-sm"
                          >
                            {acc.initials}
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-[#241b35]">{acc.username}</p>
                            <p className="text-[10px] text-[#4a3f5e]">
                              {acc.role === 'ADMIN' ? 'Admin' : 'Team Member'}
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 text-[#6d5f80] transition group-hover:translate-x-0.5 group-hover:text-violet-700" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};
