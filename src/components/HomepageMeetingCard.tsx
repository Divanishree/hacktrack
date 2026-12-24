import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  History,
  Play,
  PlusCircle,
  Users,
  Video,
} from 'lucide-react';
import { MeetingRecord } from '../types';
import { PERMANENT_MEETING_URL } from '../utils/constants';
import { formatDateTime, formatShortDate } from '../utils/dateUtils';
import { useToast } from '../context/ToastContext';

interface HomepageMeetingCardProps {
  meetings: MeetingRecord[];
  onNavigateMeetings: () => void;
  onJoinMeeting: (meeting: MeetingRecord) => void;
  onStartMeeting: (meeting: MeetingRecord) => void;
}

export const HomepageMeetingCard: React.FC<HomepageMeetingCardProps> = ({
  meetings,
  onNavigateMeetings,
  onJoinMeeting,
  onStartMeeting,
}) => {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const liveMeeting = useMemo(
    () => meetings.find((m) => m.status === 'Live') || null,
    [meetings]
  );

  const nextScheduled = useMemo(() => {
    return (
      meetings
        .filter((m) => m.status === 'Scheduled')
        .sort((a, b) => (a.scheduledStartIso || '').localeCompare(b.scheduledStartIso || ''))[0] ||
      null
    );
  }, [meetings]);

  const lastEnded = useMemo(() => {
    return (
      meetings
        .filter((m) => m.status === 'Ended')
        .sort((a, b) => (b.endedAt || '').localeCompare(a.endedAt || ''))[0] || null
    );
  }, [meetings]);

  const copyLink = async (url: string) => {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    showToast('Permanent meeting link copied!', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const formatCountdown = (iso: string) => {
    const diff = Math.max(0, Date.parse(iso) - nowMs);
    const hrs = Math.floor(diff / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    if (diff === 0) return 'Starting now';
    return `${hrs > 0 ? `${hrs}h ` : ''}${mins}m ${secs}s`;
  };

  if (liveMeeting) {
    return (
      <div className="gradient-border-card border-rose-300/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
              <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
              Meeting LIVE Now
            </span>
            <h2 className="font-display text-lg font-bold text-[#241b35]">{liveMeeting.title}</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4a3f5e]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-violet-600" />
                Started: {formatDateTime(liveMeeting.startedAt)}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-violet-700">
                <Users className="h-3.5 w-3.5" />
                {liveMeeting.activeParticipantUids?.length || 0} joined now
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => copyLink(liveMeeting.permanentMeetingUrl || PERMANENT_MEETING_URL)}
              className="btn-secondary !py-2 text-xs"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              Copy Meeting Link
            </button>
            <button onClick={() => onJoinMeeting(liveMeeting)} className="btn-primary !py-2 text-xs">
              <Video className="h-4 w-4" />
              Join Meeting
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (nextScheduled) {
    return (
      <div className="gradient-border-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-300 bg-violet-100 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800">
              <Calendar className="h-3.5 w-3.5" />
              Upcoming Meeting · Starts in {formatCountdown(nextScheduled.scheduledStartIso)}
            </span>
            <h2 className="font-display text-lg font-bold text-[#241b35]">{nextScheduled.title}</h2>
            <p className="text-xs text-[#4a3f5e]">
              {formatShortDate(nextScheduled.scheduledDate)} · {nextScheduled.scheduledTime} IST ·{' '}
              {nextScheduled.duration} mins · Created by <strong>{nextScheduled.createdByName}</strong>
            </p>
            <p className="truncate font-mono text-[11px] text-violet-700">
              {nextScheduled.permanentMeetingUrl || PERMANENT_MEETING_URL}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => copyLink(nextScheduled.permanentMeetingUrl || PERMANENT_MEETING_URL)}
              className="btn-secondary !py-2 text-xs"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              Copy Link
            </button>
            <button
              onClick={() => onStartMeeting(nextScheduled)}
              className="btn-primary !py-2 text-xs"
            >
              <Play className="h-4 w-4" />
              Start Meeting
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (lastEnded) {
    return (
      <div className="glass-panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
              Meeting Ended
            </span>
            <h2 className="text-base font-bold text-[#241b35]">{lastEnded.title}</h2>
            <p className="text-xs text-[#6d5f80]">
              {formatDateTime(lastEnded.startedAt)} → {formatDateTime(lastEnded.endedAt)} ·{' '}
              {lastEnded.joinedParticipantUids?.length || 0} attended
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onNavigateMeetings} className="btn-secondary !py-2 text-xs">
              <History className="h-4 w-4" />
              Meeting History
            </button>
            <button onClick={onNavigateMeetings} className="btn-primary !py-2 text-xs">
              <PlusCircle className="h-4 w-4" />
              Create Meeting
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-panel flex flex-wrap items-center justify-between gap-4 p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
          <Video className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-[#241b35]">No upcoming meetings</h2>
          <p className="text-xs text-[#6d5f80]">
            All four members can create, schedule, start, join, and end meetings using one permanent shared link.
          </p>
        </div>
      </div>
      <button onClick={onNavigateMeetings} className="btn-primary !py-2 text-xs">
        <PlusCircle className="h-4 w-4" />
        Create Meeting
      </button>
    </div>
  );
};
