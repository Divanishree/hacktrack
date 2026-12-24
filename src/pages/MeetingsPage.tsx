import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Copy,
  Edit3,
  History,
  Loader2,
  Mail,
  PhoneOff,
  Play,
  PlusCircle,
  Users,
  Video,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import {
  EmailNotificationRecord,
  MeetingAttendanceRecord,
  MeetingRecord,
} from '../types';
import {
  callCreateMeeting,
  callEndMeetingForEveryone,
  callStartMeeting,
  callUpdateMeeting,
  formatDurationSeconds,
  subscribeEmailNotifications,
  subscribeMeetingAttendance,
  subscribeMeetings,
} from '../services/meetingService';
import { MEETING_TIMEZONE, PERMANENT_MEETING_URL } from '../utils/constants';
import { formatDateTime, formatShortDate, todayKey } from '../utils/dateUtils';
import { JitsiRoomModal } from '../components/JitsiRoomModal';
import { ConfirmModal } from '../components/ConfirmModal';

type TabId = 'active' | 'create' | 'history' | 'emails';

export const MeetingsPage: React.FC = () => {
  const { currentUser, isFirebaseConnected, isPreviewMode } = useApp();
  const { showToast } = useToast();

  const [tab, setTab] = useState<TabId>('active');
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [attendance, setAttendance] = useState<MeetingAttendanceRecord[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailNotificationRecord[]>([]);
  const [copied, setCopied] = useState(false);

  // Create / Edit form
  const [editing, setEditing] = useState<MeetingRecord | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scheduledDate, setScheduledDate] = useState(todayKey());
  const [scheduledTime, setScheduledTime] = useState(() => {
    const d = new Date(Date.now() + 30 * 60 * 1000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [duration, setDuration] = useState(30);
  const [saving, setSaving] = useState(false);

  // Live Jitsi & Confirmations
  const [joinedMeeting, setJoinedMeeting] = useState<MeetingRecord | null>(null);
  const [confirmEnd, setConfirmEnd] = useState<MeetingRecord | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<MeetingRecord | null>(null);

  useEffect(() => {
    if (!currentUser || !isFirebaseConnected || isPreviewMode) return;
    const u1 = subscribeMeetings(currentUser.teamId, setMeetings);
    const u2 = subscribeMeetingAttendance(setAttendance);
    const u3 = subscribeEmailNotifications(currentUser, setEmailLogs);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [currentUser, isFirebaseConnected, isPreviewMode]);

  const activeMeetings = useMemo(
    () =>
      meetings
        .filter((m) => m.status === 'Live' || m.status === 'Scheduled')
        .sort((a, b) => {
          if (a.status === 'Live' && b.status !== 'Live') return -1;
          if (b.status === 'Live' && a.status !== 'Live') return 1;
          return (a.scheduledStartIso || '').localeCompare(b.scheduledStartIso || '');
        }),
    [meetings]
  );

  const historyMeetings = useMemo(
    () => meetings.filter((m) => m.status === 'Ended' || m.status === 'Cancelled'),
    [meetings]
  );

  const copyPermanentLink = async () => {
    await navigator.clipboard.writeText(PERMANENT_MEETING_URL).catch(() => {});
    setCopied(true);
    showToast('Permanent meeting URL copied!', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const resetForm = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setScheduledDate(todayKey());
    setDuration(30);
  };

  const startEditMeeting = (m: MeetingRecord) => {
    setEditing(m);
    setTitle(m.title);
    setDescription(m.description);
    setScheduledDate(m.scheduledDate);
    setScheduledTime(m.scheduledTime);
    setDuration(m.duration);
    setTab('create');
  };

  const handleCreateOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('Meeting title required', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await callUpdateMeeting({
          meetingId: editing.meetingId,
          action: 'update',
          title: title.trim(),
          description: description.trim(),
          scheduledDate,
          scheduledTime,
          duration,
        });
        showToast('Meeting updated', 'success', 'Rescheduled notification queued via EmailJS.');
      } else {
        await callCreateMeeting({
          title: title.trim(),
          description: description.trim(),
          scheduledDate,
          scheduledTime,
          duration,
        });
        showToast('Meeting created!', 'success', 'Notifications sent to verified team emails.');
      }
      resetForm();
      setTab('active');
    } catch (err) {
      showToast('Operation failed', 'error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleStart = async (m: MeetingRecord) => {
    try {
      await callStartMeeting(m.meetingId);
      setJoinedMeeting({ ...m, status: 'Live' });
      showToast('Meeting is LIVE!', 'success', 'Email notifications triggered.');
    } catch (err) {
      showToast('Cannot start meeting', 'error', (err as Error).message);
    }
  };

  const handleEndGlobal = async (m: MeetingRecord) => {
    try {
      await callEndMeetingForEveryone(m.meetingId);
      setJoinedMeeting(null);
      setConfirmEnd(null);
      showToast('Meeting ended for everyone', 'info', 'Attendance & summary emails processed.');
    } catch (err) {
      showToast('End meeting failed', 'error', (err as Error).message);
    }
  };

  const handleCancel = async (m: MeetingRecord) => {
    try {
      await callUpdateMeeting({ meetingId: m.meetingId, action: 'cancel' });
      setConfirmCancel(null);
      showToast('Meeting cancelled', 'info');
    } catch (err) {
      showToast('Cancel failed', 'error', (err as Error).message);
    }
  };

  if (!currentUser) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">
            Meeting Management
          </h1>
          <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
            Equal permissions for all four members · Timezone: <strong>{MEETING_TIMEZONE}</strong>
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setTab('create');
          }}
          className="btn-primary"
        >
          <PlusCircle className="h-4 w-4" />
          Create Meeting
        </button>
      </div>

      {/* Permanent Shared Room Banner */}
      <div className="gradient-border-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
            ONE Permanent Shared Team Meeting URL
          </p>
          <p className="truncate font-mono text-sm font-semibold text-[#241b35]">
            {PERMANENT_MEETING_URL}
          </p>
          <p className="text-[11px] text-[#6d5f80]">
            Reused across every scheduled meeting. Only one meeting may be live in the room at a time.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button onClick={copyPermanentLink} className="btn-secondary text-xs">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            Copy Meeting Link
          </button>
          {activeMeetings.find((m) => m.status === 'Live') && (
            <button
              onClick={() => setJoinedMeeting(activeMeetings.find((m) => m.status === 'Live')!)}
              className="btn-primary text-xs"
            >
              <Video className="h-4 w-4" />
              Join Live Meeting
            </button>
          )}
        </div>
      </div>

      {(!isFirebaseConnected || isPreviewMode) && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            Meeting creation, conflict checks, EmailJS notifications, scheduled 10-minute reminders, and 5-minute absent-member checks execute securely inside <strong>Firebase Cloud Functions</strong>. Follow <code className="font-mono">EMAILJS_MEETINGS_SETUP.md</code> to deploy them.
          </span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-violet-200/75 bg-violet-100/70 p-1.5">
        {[
          { id: 'active', label: `Upcoming & Live (${activeMeetings.length})`, icon: Video },
          { id: 'create', label: editing ? 'Edit Meeting' : 'Create / Schedule', icon: PlusCircle },
          { id: 'history', label: `History & Attendance (${historyMeetings.length})`, icon: History },
          { id: 'emails', label: `Email Logs (${emailLogs.length})`, icon: Mail },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as TabId)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 text-white shadow'
                  : 'text-[#4a3f5e] hover:bg-white/60 hover:text-[#241b35]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Upcoming & Live */}
      {tab === 'active' && (
        <div className="space-y-3.5">
          {activeMeetings.length === 0 ? (
            <div className="glass-panel flex flex-col items-center justify-center py-14 text-center">
              <Video className="h-10 w-10 text-violet-500 empty-state-glow" />
              <p className="mt-3 text-sm font-bold text-[#241b35]">No upcoming meetings</p>
              <p className="mt-1 text-xs text-[#6d5f80]">
                Any team member can schedule a future meeting or start an immediate call.
              </p>
              <button onClick={() => setTab('create')} className="btn-primary mt-4 text-xs">
                <PlusCircle className="h-4 w-4" />
                Create Meeting
              </button>
            </div>
          ) : (
            activeMeetings.map((m) => (
              <div key={m.meetingId} className="glass-panel space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {m.status === 'Live' ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                          LIVE
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-800">
                          <Calendar className="h-3 w-3" />
                          Scheduled
                        </span>
                      )}
                      <h2 className="font-display text-base font-bold text-[#241b35]">{m.title}</h2>
                    </div>
                    {m.description && <p className="text-xs text-[#4a3f5e]">{m.description}</p>}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6d5f80]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {formatShortDate(m.scheduledDate)} · {m.scheduledTime} IST ({m.duration} mins)
                      </span>
                      <span>Created by <strong>{m.createdByName}</strong></span>
                      {m.status === 'Live' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-violet-700">
                          <Users className="h-3.5 w-3.5" />
                          {m.activeParticipantUids?.length || 0} active now
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {m.status === 'Live' ? (
                      <>
                        <button
                          onClick={() => setJoinedMeeting(m)}
                          className="btn-primary !py-2 text-xs"
                        >
                          <Video className="h-3.5 w-3.5" />
                          Join Meeting
                        </button>
                        <button
                          onClick={() => setConfirmEnd(m)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          <PhoneOff className="h-3.5 w-3.5" />
                          End for Everyone
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => handleStart(m)}
                          className="btn-primary !py-2 text-xs"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Start Meeting
                        </button>
                        <button
                          onClick={() => startEditMeeting(m)}
                          className="btn-secondary !py-2 text-xs"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Reschedule
                        </button>
                        <button
                          onClick={() => setConfirmCancel(m)}
                          className="btn-danger !py-2 text-xs"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Create / Edit Meeting Form */}
      {tab === 'create' && (
        <form onSubmit={handleCreateOrUpdate} className="gradient-border-card max-w-2xl space-y-4 p-6">
          <h2 className="font-display text-base font-bold text-[#241b35]">
            {editing ? `Reschedule "${editing.title}"` : 'Create & Schedule New Meeting'}
          </h2>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3f3354]">
              Meeting Title <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., IIT Madras Sprint Checkpoint"
              className="glass-input"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3f3354]">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Agenda, goals, or preparation notes..."
              className="glass-input resize-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3f3354]">
                Date (IST)
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="glass-input"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3f3354]">
                Start Time (IST)
              </label>
              <input
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="glass-input"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#3f3354]">
                Duration (minutes)
              </label>
              <input
                type="number"
                min={5}
                max={480}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="glass-input"
                required
              />
            </div>
          </div>
          <div className="glass-subtle p-3 text-xs text-[#4a3f5e]">
            Created by: <strong>{currentUser.displayName}</strong> · Status:{' '}
            <strong>{editing ? editing.status : 'Scheduled'}</strong> · Uses permanent shared link.
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setTab('active');
              }}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calendar className="h-4 w-4" />}
              {editing ? 'Save Changes' : 'Create Meeting'}
            </button>
          </div>
        </form>
      )}

      {/* History & Attendance */}
      {tab === 'history' && (
        <div className="space-y-3.5">
          {historyMeetings.length === 0 ? (
            <div className="glass-panel py-12 text-center text-xs text-[#6d5f80]">
              No ended or cancelled meetings recorded yet.
            </div>
          ) : (
            historyMeetings.map((m) => {
              const rows = attendance.filter((a) => a.meetingId === m.meetingId);
              return (
                <div key={m.meetingId} className="glass-panel space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#241b35]">{m.title}</h3>
                      <p className="text-xs text-[#6d5f80]">
                        {formatShortDate(m.scheduledDate)} · {m.scheduledTime} IST · Started:{' '}
                        {formatDateTime(m.startedAt)} · Ended: {formatDateTime(m.endedAt)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        m.status === 'Ended'
                          ? 'border-stone-300 bg-stone-100 text-stone-700'
                          : 'border-rose-300 bg-rose-50 text-rose-700'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                  {rows.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {rows.map((a) => (
                        <div key={a.recordId} className="glass-subtle p-2.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#241b35]">{a.displayName}</span>
                            <span
                              className={`text-[10px] font-bold ${
                                a.attendanceStatus === 'Attended'
                                  ? 'text-emerald-700'
                                  : a.attendanceStatus === 'Absent'
                                    ? 'text-rose-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {a.attendanceStatus}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10.5px] text-[#6d5f80]">
                            Duration: {formatDurationSeconds(a.totalDuration)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* EmailJS Delivery Logs */}
      {tab === 'emails' && (
        <div className="glass-panel overflow-hidden">
          {emailLogs.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#6d5f80]">
              No EmailJS delivery logs recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-amber-200/50">
              {emailLogs.map((log) => (
                <div
                  key={log.notificationId}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#241b35]">{log.subject}</p>
                    <p className="text-[11px] text-[#6d5f80]">
                      To: {log.recipientEmail || '(no verified email)'} ·{' '}
                      {log.notificationType.replace(/_/g, ' ')} · {formatDateTime(log.sentAt)}
                    </p>
                    {log.errorMessage && (
                      <p className="text-[10.5px] text-rose-700">{log.errorMessage}</p>
                    )}
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                      log.deliveryStatus === 'SENT'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : log.deliveryStatus === 'SKIPPED_UNVERIFIED'
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : 'border-rose-300 bg-rose-50 text-rose-700'
                    }`}
                  >
                    {log.deliveryStatus}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <JitsiRoomModal
        meeting={joinedMeeting}
        currentUser={currentUser}
        onClose={() => setJoinedMeeting(null)}
        onRequestEndForEveryone={(m) => setConfirmEnd(m)}
      />

      <ConfirmModal
        open={!!confirmEnd}
        title="End Meeting for Everyone?"
        description={`This will end "${confirmEnd?.title}" globally, finalize attendance for all 4 members, and prevent rejoining this session.`}
        confirmLabel="End for Everyone"
        onCancel={() => setConfirmEnd(null)}
        onConfirm={() => confirmEnd && handleEndGlobal(confirmEnd)}
      />

      <ConfirmModal
        open={!!confirmCancel}
        title="Cancel Scheduled Meeting?"
        description={`Cancel "${confirmCancel?.title}" and notify verified team members via EmailJS?`}
        confirmLabel="Cancel Meeting"
        onCancel={() => setConfirmCancel(null)}
        onConfirm={() => confirmCancel && handleCancel(confirmCancel)}
      />
    </div>
  );
};
