import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCheck,
  Megaphone,
  Send,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../utils/dateUtils';
import { NotificationType } from '../types';

export const NotificationsPage: React.FC = () => {
  const {
    currentUser,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    broadcastAnnouncement,
  } = useApp();
  const { showToast } = useToast();
  const isAdmin = currentUser?.role === 'ADMIN';

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      await broadcastAnnouncement(title.trim(), message.trim());
      setTitle('');
      setMessage('');
    } catch (err) {
      showToast('Announcement failed', 'error', (err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const iconFor = (type: NotificationType) => {
    if (type === 'OVERDUE') return <AlertTriangle className="h-4 w-4 text-rose-700" />;
    if (type === 'ANNOUNCEMENT') return <Megaphone className="h-4 w-4 text-violet-700" />;
    if (type === 'REFLECTION_REMINDER') return <BookOpen className="h-4 w-4 text-amber-700" />;
    if (type === 'ACHIEVEMENT') return <Sparkles className="h-4 w-4 text-emerald-700" />;
    return <Bell className="h-4 w-4 text-violet-700" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">Notifications</h1>
          <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
            {unreadNotificationsCount} unread notification{unreadNotificationsCount !== 1 ? 's' : ''} · Deduplicated daily reminders.
          </p>
        </div>
        {unreadNotificationsCount > 0 && (
          <button onClick={markAllNotificationsRead} className="btn-secondary text-xs">
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {isAdmin && (
          <form onSubmit={handleBroadcast} className="gradient-border-card h-fit space-y-3.5 p-5 xl:col-span-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#241b35]">
              <Megaphone className="h-4 w-4 text-violet-400" />
              Broadcast Announcement
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Announcement title..."
              className="glass-input"
              required
            />
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              placeholder="Message for all team members..."
              className="glass-input resize-none"
              required
            />
            <button type="submit" disabled={sending} className="btn-primary w-full">
              <Send className="h-4 w-4" />
              {sending ? 'Sending...' : 'Send to Team'}
            </button>
          </form>
        )}

        <div className={`space-y-3 ${isAdmin ? 'xl:col-span-8' : 'xl:col-span-12'}`}>
          {notifications.length === 0 ? (
            <div className="glass-panel py-12 text-center">
              <Bell className="mx-auto h-9 w-9 text-[#7c6d91]" />
              <p className="mt-2 text-sm text-[#4a3f5e]">All caught up! No notifications yet.</p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.notificationId}
                className={`flex items-start justify-between gap-3 rounded-2xl border p-4 backdrop-blur-xl transition ${
                  n.isRead
                    ? 'border-violet-200/75 bg-white/70 opacity-80'
                    : n.type === 'OVERDUE'
                      ? 'border-rose-300/55 bg-rose-50/95'
                      : 'border-amber-200/45 bg-violet-50/95 shadow-[0_12px_32px_-12px_rgba(251,191,36,0.28)]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200/65 bg-violet-50/85">
                    {iconFor(n.type)}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#241b35]">{n.title}</p>
                      {!n.isRead && (
                        <span className="h-2 w-2 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#4a3f5e]">{n.message}</p>
                    <p className="mt-1.5 text-[10px] text-[#6d5f80]">{formatDateTime(n.createdAt)}</p>
                  </div>
                </div>
                {!n.isRead && (
                  <button
                    onClick={() => markNotificationRead(n.notificationId)}
                    className="shrink-0 rounded-lg border border-amber-200/65 bg-violet-50/85 px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-violet-100/85"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
