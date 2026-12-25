import { broadcastMeetingEmail, getAdminDb } from './_shared.js';

/**
 * FREE 10-minute reminder & 5-minute absent-member check endpoint.
 * Call every minute using a free external cron (e.g. https://cron-job.org) with header:
 *   Authorization: Bearer <CRON_SECRET>
 * (Or set CRON_SECRET in Vercel Environment Variables.)
 */
interface Req {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}
interface Res {
  status: (code: number) => Res;
  json: (data: unknown) => void;
}

export default async function handler(req: Req, res: Res) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = String(req.headers.authorization || '');
    if (auth !== `Bearer ${secret}`) {
      return res.status(401).json({ error: 'Unauthorized cron call' });
    }
  }

  try {
    const db = getAdminDb();
    const nowMs = Date.now();
    let remindersSent = 0;
    let absentSent = 0;

    // 1. 10-minute upcoming reminders
    const scheduledSnap = await db.collection('meetings').where('status', '==', 'Scheduled').get();
    for (const d of scheduledSnap.docs) {
      const m = d.data();
      if (m.reminder10mSent) continue;
      const diff = Date.parse(m.scheduledStartIso) - nowMs;
      if (diff <= 10 * 60 * 1000 && diff > 0) {
        await d.ref.update({ reminder10mSent: true });
        const summary = await broadcastMeetingEmail({
          teamId: m.teamId,
          meetingId: d.id,
          notificationType: 'MEETING_STARTING_SOON',
          dedupeSuffix: '10m',
          subject: `Reminder: "${m.title}" starts in 10 minutes`,
          meetingTitle: m.title,
          meetingDescription: m.description,
          scheduledDate: m.scheduledDate,
          scheduledTime: m.scheduledTime,
          meetingUrl: m.permanentMeetingUrl,
          creatorName: m.createdByName,
          meetingStatus: 'Starting Soon',
          message: 'Your HACKTRACK team meeting starts in about 10 minutes!',
        });
        remindersSent += summary.sent;
      }
    }

    // 2. 5-minute absent-member check
    const liveSnap = await db.collection('meetings').where('status', '==', 'Live').get();
    for (const d of liveSnap.docs) {
      const m = d.data();
      if (m.absentReminderSent || !m.startedAt) continue;
      if (nowMs - Date.parse(m.startedAt) >= 5 * 60 * 1000) {
        await d.ref.update({ absentReminderSent: true });
        const attSnap = await db.collection('meetingAttendance').where('meetingId', '==', d.id).get();
        const absentUids: string[] = [];
        attSnap.forEach((a) => {
          if (!a.data().joinedAt && a.data().uid) absentUids.push(a.data().uid);
        });
        if (absentUids.length > 0) {
          const summary = await broadcastMeetingEmail({
            teamId: m.teamId,
            meetingId: d.id,
            notificationType: 'ABSENT_REMINDER',
            dedupeSuffix: '5m_absent',
            subject: 'HACKTRACK Meeting Started – Please Join',
            meetingTitle: m.title,
            meetingDescription: m.description,
            scheduledDate: m.scheduledDate,
            scheduledTime: m.scheduledTime,
            meetingUrl: m.permanentMeetingUrl,
            creatorName: m.createdByName,
            meetingStatus: 'Live',
            message:
              'Your HACKTRACK team meeting has already started. You have not joined yet. Please join now using the permanent link.',
            onlyUids: absentUids,
          });
          absentSent += summary.sent;
        }
      }
    }

    return res.status(200).json({ ok: true, remindersSent, absentSent });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Cron error' });
  }
}
