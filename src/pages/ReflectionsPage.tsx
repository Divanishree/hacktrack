import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, Calendar, Save, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatShortDate, todayKey } from '../utils/dateUtils';
import { UserAvatar } from '../components/Badges';

export const ReflectionsPage: React.FC = () => {
  const { currentUser, users, reflections, saveReflection } = useApp();
  const isAdmin = currentUser?.role === 'ADMIN';

  const [date, setDate] = useState(todayKey());
  const [accomplishments, setAccomplishments] = useState('');
  const [learnings, setLearnings] = useState('');
  const [challenges, setChallenges] = useState('');
  const [tomorrowPlan, setTomorrowPlan] = useState('');
  const [notes, setNotes] = useState('');
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [saving, setSaving] = useState(false);

  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [historyMemberFilter, setHistoryMemberFilter] = useState('ALL');

  const userMap = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);

  const visibleReflections = useMemo(() => {
    const base = isAdmin
      ? reflections
      : reflections.filter((r) => r.userId === currentUser?.uid);
    return base
      .filter((r) => (historyDateFilter ? r.date === historyDateFilter : true))
      .filter((r) => (historyMemberFilter === 'ALL' ? true : r.userId === historyMemberFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [reflections, isAdmin, currentUser, historyDateFilter, historyMemberFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accomplishments.trim() || !tomorrowPlan.trim()) return;
    setSaving(true);
    try {
      await saveReflection({
        date,
        accomplishments: accomplishments.trim(),
        learnings: learnings.trim(),
        challenges: challenges.trim(),
        tomorrowPlan: tomorrowPlan.trim(),
        rating,
        notes: notes.trim(),
      });
      setAccomplishments('');
      setLearnings('');
      setChallenges('');
      setTomorrowPlan('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">Daily Reflection</h1>
        <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
          Log structured daily progress, learnings, blockers, and tomorrow's focus for your hackathon journal.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Structured Reflection Form */}
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleSubmit}
          className="gradient-border-card space-y-4 p-5 sm:p-6 xl:col-span-5"
        >
          <div className="flex items-center gap-2.5 border-b border-amber-200/65 pb-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/20 text-violet-700">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#241b35]">Submit Reflection</h2>
              <p className="text-[11px] text-[#6d5f80]">Saved per user & date in Firestore</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="glass-input"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
                Overall Day Rating
              </label>
              <div className="flex h-[42px] items-center gap-1.5 rounded-xl border border-violet-200/75 bg-white/90 px-3">
                {([1, 2, 3, 4, 5] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRating(r)}
                    className="p-0.5 transition hover:scale-110"
                    aria-label={`Rate ${r} out of 5`}
                  >
                    <Star
                      className={`h-5 w-5 ${
                        r <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-auto text-xs font-semibold text-violet-700">{rating}/5</span>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
              What did I accomplish today? <span className="text-rose-400">*</span>
            </label>
            <textarea
              value={accomplishments}
              onChange={(e) => setAccomplishments(e.target.value)}
              rows={2}
              placeholder="Key deliverables completed, PRs merged, features shipped..."
              className="glass-input resize-none"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
              What did I learn today?
            </label>
            <textarea
              value={learnings}
              onChange={(e) => setLearnings(e.target.value)}
              rows={2}
              placeholder="New concepts, debugging insights, or tool discoveries..."
              className="glass-input resize-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
              What challenges did I face?
            </label>
            <textarea
              value={challenges}
              onChange={(e) => setChallenges(e.target.value)}
              rows={2}
              placeholder="Blockers, technical trade-offs, or questions for the team..."
              className="glass-input resize-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
              What will I work on tomorrow? <span className="text-rose-400">*</span>
            </label>
            <textarea
              value={tomorrowPlan}
              onChange={(e) => setTomorrowPlan(e.target.value)}
              rows={2}
              placeholder="Next priority tasks and milestones..."
              className="glass-input resize-none"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
              Optional Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Short team note or reminder..."
              className="glass-input"
            />
          </div>

          <button type="submit" disabled={saving} className="btn-primary w-full">
            <Save className="h-4 w-4" />
            {saving ? 'Saving Reflection...' : 'Save Daily Reflection'}
          </button>
        </motion.form>

        {/* Past Reflections Timeline */}
        <div className="space-y-4 xl:col-span-7">
          <div className="glass-panel flex flex-wrap items-center justify-between gap-3 p-4">
            <h2 className="text-sm font-bold text-[#241b35]">
              {isAdmin ? 'Team Reflection History' : 'My Reflection History'} ({visibleReflections.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#6d5f80]" />
                <input
                  type="date"
                  value={historyDateFilter}
                  onChange={(e) => setHistoryDateFilter(e.target.value)}
                  className="glass-select !py-1.5 text-xs"
                />
              </div>
              {historyDateFilter && (
                <button
                  onClick={() => setHistoryDateFilter('')}
                  className="text-xs text-violet-700 hover:underline"
                >
                  Clear
                </button>
              )}
              {isAdmin && (
                <select
                  value={historyMemberFilter}
                  onChange={(e) => setHistoryMemberFilter(e.target.value)}
                  className="glass-select !py-1.5 text-xs"
                >
                  <option value="ALL" className="bg-white">All Members</option>
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid} className="bg-white">
                      {u.displayName}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {visibleReflections.length === 0 ? (
            <div className="glass-panel py-12 text-center text-sm text-[#6d5f80]">
              No reflections recorded for the selected filter yet.
            </div>
          ) : (
            <div className="space-y-3.5">
              {visibleReflections.map((r) => (
                <div key={r.reflectionId} className="glass-panel p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/60 pb-2.5">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar user={userMap.get(r.userId)} size="sm" />
                      <div>
                        <p className="text-sm font-semibold text-[#241b35]">{r.displayName}</p>
                        <p className="text-[11px] text-violet-700">{formatShortDate(r.date)}</p>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-violet-700">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {r.rating}/5
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div className="glass-subtle p-3">
                      <p className="font-semibold text-emerald-700">Accomplished</p>
                      <p className="mt-1 leading-relaxed text-[#3f3354]">{r.accomplishments}</p>
                    </div>
                    <div className="glass-subtle p-3">
                      <p className="font-semibold text-violet-700">Tomorrow's Plan</p>
                      <p className="mt-1 leading-relaxed text-[#3f3354]">{r.tomorrowPlan}</p>
                    </div>
                    {r.learnings && (
                      <div className="glass-subtle p-3">
                        <p className="font-semibold text-violet-700">Learned</p>
                        <p className="mt-1 leading-relaxed text-[#3f3354]">{r.learnings}</p>
                      </div>
                    )}
                    {r.challenges && (
                      <div className="glass-subtle p-3">
                        <p className="font-semibold text-amber-700">Challenges</p>
                        <p className="mt-1 leading-relaxed text-[#3f3354]">{r.challenges}</p>
                      </div>
                    )}
                  </div>
                  {r.notes && (
                    <p className="mt-2.5 text-[11px] italic text-[#6d5f80]">Note: {r.notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
