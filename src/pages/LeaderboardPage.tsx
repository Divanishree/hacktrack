import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Award, BookOpen, CheckCircle2, Info, Paperclip, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { computeMemberStats } from '../utils/dateUtils';
import { RoleBadge, UserAvatar } from '../components/Badges';

export const LeaderboardPage: React.FC = () => {
  const { users, tasks, reflections, attachments } = useApp();
  const [timeframe, setTimeframe] = useState<'overall' | 'weekly'>('overall');

  const ranked = useMemo(() => {
    const stats = computeMemberStats(
      users,
      tasks,
      reflections,
      attachments,
      timeframe === 'weekly'
    );
    return stats.sort((a, b) => b.score - a.score || b.onTimeRate - a.onTimeRate);
  }, [users, tasks, reflections, attachments, timeframe]);

  const medalStyles = [
    'from-amber-400/25 via-yellow-500/15 to-transparent border-amber-400/40 text-amber-700',
    'from-slate-300/20 via-slate-400/10 to-transparent border-slate-300/35 text-[#3f3354]',
    'from-orange-400/20 via-amber-600/10 to-transparent border-orange-400/35 text-orange-700',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">Team Leaderboard</h1>
          <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
            Balanced consistency ranking across completion rate, on-time delivery, reflections, and contributions.
          </p>
        </div>

        <div className="flex rounded-xl border border-violet-200/80 bg-violet-100/75 p-1">
          {(['weekly', 'overall'] as const).map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                timeframe === tf
                  ? 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 text-white'
                  : 'text-[#4a3f5e] hover:text-[#241b35]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Scoring Transparency Note */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-sky-400/25 bg-sky-500/[0.08] p-3.5 text-xs text-[#4a3f5e]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />
        <span>
          <strong>Fair Ranking Methodology:</strong> Task complexity varies across engineering roles, so rankings do <em>not</em> rely solely on raw task count. Composite score = 45% completion rate + 35% on-time rate + 12% reflection consistency + 8% file/artifact sharing.
        </span>
      </div>

      {/* Rankings List */}
      <div className="space-y-3.5">
        {ranked.map((item, idx) => {
          const isTop3 = idx < 3;
          return (
            <motion.div
              key={item.user.uid}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.06 }}
              className={`relative overflow-hidden rounded-2xl border bg-gradient-to-r p-4 backdrop-blur-xl sm:p-5 transition-all hover:-translate-y-0.5 ${
                isTop3
                  ? medalStyles[idx]
                  : 'border-violet-200/80 bg-[#fffdf9]/90 text-[#241b35]'
              }`}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100/70 font-display text-lg font-extrabold text-[#241b35]">
                    {idx === 0 ? <Trophy className="h-5 w-5 text-amber-700" /> : `#${idx + 1}`}
                  </div>
                  <UserAvatar user={item.user} size="md" />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-[#241b35] sm:text-base">
                        {item.user.displayName}
                      </h2>
                      <RoleBadge role={item.user.role} />
                    </div>
                    <p className="text-xs text-[#3f3354]">
                      {item.user.role === 'ADMIN' ? 'Admin' : 'Team Member'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-center sm:flex sm:items-center sm:gap-5">
                  <div>
                    <p className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#6d5f80]">
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" /> Done
                    </p>
                    <p className="font-display text-base font-bold text-[#241b35]">
                      {item.completed}/{item.assigned}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#6d5f80]">Completion</p>
                    <p className="font-display text-base font-bold text-violet-700">
                      {item.completionRate}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#6d5f80]">On-Time</p>
                    <p className="font-display text-base font-bold text-emerald-700">
                      {item.onTimeRate}%
                    </p>
                  </div>
                  <div className="hidden md:block">
                    <p className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#6d5f80]">
                      <BookOpen className="h-3 w-3 text-violet-400" /> Refl / <Paperclip className="h-3 w-3 text-violet-600" /> Files
                    </p>
                    <p className="font-display text-base font-bold text-[#3f3354]">
                      {item.reflectionsCount} / {item.uploadsCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-violet-200/75 bg-violet-100/70 px-3.5 py-1.5">
                    <p className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-amber-900">
                      <Award className="h-3 w-3" /> Score
                    </p>
                    <p className="font-display text-lg font-extrabold text-[#241b35]">{item.score}</p>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};
