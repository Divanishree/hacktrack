import React from 'react';
import { CheckCircle2, Database, ShieldCheck, WifiOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDateTime } from '../utils/dateUtils';
import { RoleBadge, UserAvatar } from '../components/Badges';
import { EmailVerificationCard } from '../components/EmailVerificationCard';

export const SettingsProfilePage: React.FC = () => {
  const { currentUser, isFirebaseConnected, tasks, reflections } = useApp();
  if (!currentUser) return null;

  const myTasks = tasks.filter((t) => t.assignedTo === currentUser.uid);
  const myRefl = reflections.filter((r) => r.userId === currentUser.uid);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">
          {currentUser.role === 'ADMIN' ? 'Settings & Workspace Profile' : 'My Profile'}
        </h1>
        <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
          Account metadata, security status, and Firebase backend connection readiness.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="gradient-border-card p-6 lg:col-span-6">
          <div className="flex items-center gap-4">
            <UserAvatar user={currentUser} size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-bold text-[#241b35]">
                  {currentUser.displayName}
                </h2>
                <RoleBadge role={currentUser.role} />
              </div>
              <p className="text-sm text-[#4a3f5e]/90">
                {currentUser.role === 'ADMIN' ? 'Admin' : 'Team Member'}
              </p>
              <p className="mt-0.5 text-xs text-violet-700">@{currentUser.username}</p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
            <div className="glass-subtle p-3">
              <p className="text-[#6d5f80]">Team ID</p>
              <p className="mt-1 font-mono font-semibold text-[#241b35]">{currentUser.teamId}</p>
            </div>
            <div className="glass-subtle p-3">
              <p className="text-[#6d5f80]">Account Status</p>
              <p className="mt-1 font-semibold text-emerald-700">Active</p>
            </div>
            <div className="glass-subtle p-3">
              <p className="text-[#6d5f80]">Last Login</p>
              <p className="mt-1 text-[#3f3354]">{formatDateTime(currentUser.lastLoginAt)}</p>
            </div>
            <div className="glass-subtle p-3">
              <p className="text-[#6d5f80]">Last Task Activity</p>
              <p className="mt-1 text-amber-900">{formatDateTime(currentUser.lastActiveAt)}</p>
            </div>
            <div className="glass-subtle p-3">
              <p className="text-[#6d5f80]">Assigned Tasks</p>
              <p className="mt-1 font-display text-lg font-bold text-[#241b35]">{myTasks.length}</p>
            </div>
            <div className="glass-subtle p-3">
              <p className="text-[#6d5f80]">Daily Reflections</p>
              <p className="mt-1 font-display text-lg font-bold text-violet-700">{myRefl.length}</p>
            </div>
          </div>
        </div>

        <div className="glass-panel space-y-4 p-6 lg:col-span-6">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-violet-600" />
            <h2 className="text-base font-bold text-[#241b35]">Firebase Backend Connection Status</h2>
          </div>

          <div
            className={`flex items-start gap-3 rounded-xl border p-4 text-xs ${
              isFirebaseConnected
                ? 'border-emerald-400/35 bg-emerald-50 text-emerald-800'
                : 'border-amber-400/35 bg-amber-50 text-violet-700'
            }`}
          >
            {isFirebaseConnected ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              <p className="font-semibold">
                {isFirebaseConnected
                  ? 'Connected to Firebase Auth, Firestore, Storage & Cloud Functions'
                  : 'Not Connected Yet — Running in Local UI Preview Mode'}
              </p>
              <p className="mt-1 opacity-90">
                {isFirebaseConnected
                  ? 'All writes, real-time listeners, and security rules are active against your configured project.'
                  : 'Add your Firebase web config keys to `.env` (copied from `.env.example`) and deploy `firestore.rules`, `storage.rules`, and `functions/`. See `FIREBASE_SETUP.md` for step-by-step instructions.'}
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs text-[#4a3f5e]">
            <p className="flex items-center gap-2 font-semibold text-[#241b35]">
              <ShieldCheck className="h-4 w-4 text-violet-400" />
              Security Architecture Checklist
            </p>
            <ul className="space-y-1.5 pl-6 text-[#4a3f5e] list-disc">
              <li>Passwords managed strictly by Firebase Authentication (never in Firestore).</li>
              <li>Predefined usernames claimed atomically once via Cloud Functions transaction.</li>
              <li>Roles (<code className="text-violet-700">ADMIN</code> / <code className="text-violet-700">TEAM_MEMBER</code>) enforced server-side & in Security Rules.</li>
              <li>Activity logs are append-only and immutable from the client.</li>
              <li>Storage uploads capped at 10 MB with MIME type enforcement.</li>
            </ul>
          </div>
        </div>

        {/* Email Address Registration & OTP Verification */}
        <EmailVerificationCard />
      </div>
    </div>
  );
};
