import {
  broadcastMeetingEmail,
  getAdminDb,
  getAdminFieldValue,
  verifyCaller,
} from './_shared.js';

const JITSI_DOMAIN = process.env.VITE_JITSI_DOMAIN || process.env.JITSI_DOMAIN || 'meet.jit.si';
const ROOM_ID = process.env.VITE_MEETING_ROOM_ID || process.env.MEETING_ROOM_ID || 'hacktrack-iitm-permanent-room';
const JAAS_APP_ID = process.env.JAAS_APP_ID || process.env.VITE_JAAS_APP_ID || '';

function permanentUrl() {
  return JAAS_APP_ID
    ? `https://${JITSI_DOMAIN}/${JAAS_APP_ID}/${ROOM_ID}`
    : `https://${JITSI_DOMAIN}/${ROOM_ID}`;
}

function istToUtcIso(dateStr: string, timeStr: string) {
  const d = new Date(`${dateStr}T${timeStr}:00+05:30`);
  if (isNaN(d.getTime())) throw new Error('Invalid date or time format.');
  return d.toISOString();
}

async function hasConflict(teamId: string, startIso: string, endIso: string, excludeId?: string) {
  const db = getAdminDb();
  const snap = await db.collection('meetings').where('teamId', '==', teamId).where('status', 'in', ['Scheduled', 'Live']).get();
  const s = Date.parse(startIso);
  const e = Date.parse(endIso);
  return snap.docs.some((doc) => {
    if (excludeId && doc.id === excludeId) return false;
    const m = doc.data();
    return s < Date.parse(m.scheduledEndIso) && e > Date.parse(m.scheduledStartIso);
  });
}

interface Req {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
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
    const action = String(req.body?.action || '');
    const nowIso = new Date().toISOString();

    if (action === 'create') {
      const title = String(req.body?.title || '').trim();
      const description = String(req.body?.description || '').trim();
      const scheduledDate = String(req.body?.scheduledDate || '').trim();
      const scheduledTime = String(req.body?.scheduledTime || '').trim();
      const duration = Math.max(5, Math.min(480, Number(req.body?.duration || 30)));
      if (!title || !scheduledDate || !scheduledTime) {
        return res.status(400).json({ error: 'Title, date, and start time are required.' });
      }
      const startIso = istToUtcIso(scheduledDate, scheduledTime);
      const endIso = new Date(Date.parse(startIso) + duration * 60000).toISOString();
      if (await hasConflict(caller.teamId, startIso, endIso)) {
        return res.status(409).json({ error: 'Another meeting overlaps this time slot.' });
      }

      const meetingRef = db.collection('meetings').doc();
      const url = permanentUrl();
      const docData = {
        meetingId: meetingRef.id,
        teamId: caller.teamId,
        title,
        description,
        scheduledDate,
        scheduledTime,
        scheduledStartIso: startIso,
        scheduledEndIso: endIso,
        duration,
        roomId: ROOM_ID,
        permanentMeetingUrl: url,
        createdBy: caller.uid,
        createdByName: caller.displayName,
        createdAt: nowIso,
        updatedAt: nowIso,
        startedAt: null,
        endedAt: null,
        status: 'Scheduled',
        reminder10mSent: false,
        absentReminderSent: false,
        activeParticipantUids: [],
        joinedParticipantUids: [],
      };
      await meetingRef.set(docData);
      await db.collection('config').doc('meetingRoom').set({ roomId: ROOM_ID, permanentMeetingUrl: url, domain: JITSI_DOMAIN, updatedAt: nowIso }, { merge: true });

      const emailSummary = await broadcastMeetingEmail({
        teamId: caller.teamId,
        meetingId: meetingRef.id,
        notificationType: 'MEETING_CREATED',
        dedupeSuffix: 'init',
        subject: `HACKTRACK Meeting Scheduled: ${title}`,
        meetingTitle: title,
        meetingDescription: description,
        scheduledDate,
        scheduledTime,
        meetingUrl: url,
        creatorName: caller.displayName,
        meetingStatus: 'Scheduled',
        message: `${caller.displayName} scheduled a new team meeting.`,
      });
      return res.status(200).json({ success: true, meeting: docData, emailSummary });
    }

    if (action === 'update' || action === 'cancel') {
      const meetingId = String(req.body?.meetingId || '');
      const ref = db.collection('meetings').doc(meetingId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: 'Meeting not found.' });
      const existing = snap.data()!;

      if (action === 'cancel') {
        await ref.update({ status: 'Cancelled', updatedAt: nowIso });
        const emailSummary = await broadcastMeetingEmail({
          teamId: existing.teamId,
          meetingId,
          notificationType: 'MEETING_CANCELLED',
          dedupeSuffix: 'cancel',
          subject: `HACKTRACK Meeting Cancelled: ${existing.title}`,
          meetingTitle: existing.title,
          meetingDescription: existing.description,
          scheduledDate: existing.scheduledDate,
          scheduledTime: existing.scheduledTime,
          meetingUrl: existing.permanentMeetingUrl,
          creatorName: caller.displayName,
          meetingStatus: 'Cancelled',
          message: `${caller.displayName} cancelled the meeting.`,
        });
        return res.status(200).json({ success: true, emailSummary });
      }

      const title = String(req.body?.title || existing.title).trim();
      const description = String(req.body?.description ?? existing.description).trim();
      const scheduledDate = String(req.body?.scheduledDate || existing.scheduledDate).trim();
      const scheduledTime = String(req.body?.scheduledTime || existing.scheduledTime).trim();
      const duration = Math.max(5, Math.min(480, Number(req.body?.duration || existing.duration)));
      const startIso = istToUtcIso(scheduledDate, scheduledTime);
      const endIso = new Date(Date.parse(startIso) + duration * 60000).toISOString();
      if (await hasConflict(existing.teamId, startIso, endIso, meetingId)) {
        return res.status(409).json({ error: 'Another meeting overlaps the selected time slot.' });
      }
      await ref.update({ title, description, scheduledDate, scheduledTime, scheduledStartIso: startIso, scheduledEndIso: endIso, duration, reminder10mSent: false, updatedAt: nowIso });
      const emailSummary = await broadcastMeetingEmail({
        teamId: existing.teamId,
        meetingId,
        notificationType: 'MEETING_RESCHEDULED',
        dedupeSuffix: String(Date.now()),
        subject: `HACKTRACK Meeting Updated: ${title}`,
        meetingTitle: title,
        meetingDescription: description,
        scheduledDate,
        scheduledTime,
        meetingUrl: existing.permanentMeetingUrl,
        creatorName: caller.displayName,
        meetingStatus: existing.status,
        message: `${caller.displayName} updated/rescheduled the meeting.`,
      });
      return res.status(200).json({ success: true, emailSummary });
    }

    if (action === 'start') {
      const meetingId = String(req.body?.meetingId || '');
      const activeSnap = await db.collection('meetings').where('teamId', '==', caller.teamId).where('status', '==', 'Live').get();
      if (activeSnap.docs.some((d) => d.id !== meetingId)) {
        return res.status(409).json({ error: 'Another meeting is already live. End it first.' });
      }
      const ref = db.collection('meetings').doc(meetingId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: 'Meeting not found.' });
      const m = snap.data()!;
      if (m.status === 'Ended' || m.status === 'Cancelled') return res.status(400).json({ error: 'Meeting already ended or cancelled.' });

      const startedAt = m.startedAt || nowIso;
      await ref.update({ status: 'Live', startedAt, absentReminderSent: false, updatedAt: nowIso });

      const teamSnap = await db.collection('users').where('teamId', '==', caller.teamId).get();
      const batch = db.batch();
      for (const uDoc of teamSnap.docs) {
        const u = uDoc.data();
        const attRef = db.collection('meetingAttendance').doc(`${meetingId}_${uDoc.id}`);
        batch.set(attRef, {
          recordId: attRef.id, meetingId, uid: uDoc.id, username: u.username,
          displayName: u.displayName || u.username, participantIdentity: `${u.username} (${uDoc.id})`,
          joinedAt: null, leftAt: null, totalDuration: 0, attendanceStatus: 'Not Joined', updatedAt: nowIso,
        }, { merge: true });
      }
      await batch.commit();

      const emailSummary = await broadcastMeetingEmail({
        teamId: caller.teamId,
        meetingId,
        notificationType: 'MEETING_STARTED',
        dedupeSuffix: 'live',
        subject: `HACKTRACK Meeting LIVE Now: ${m.title}`,
        meetingTitle: m.title,
        meetingDescription: m.description,
        scheduledDate: m.scheduledDate,
        scheduledTime: m.scheduledTime,
        meetingUrl: m.permanentMeetingUrl,
        creatorName: caller.displayName,
        meetingStatus: 'Live',
        message: `${caller.displayName} started the meeting! Join now.`,
      });
      return res.status(200).json({ success: true, startedAt, emailSummary });
    }

    if (action === 'end') {
      const meetingId = String(req.body?.meetingId || '');
      const ref = db.collection('meetings').doc(meetingId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: 'Meeting not found.' });
      const m = snap.data()!;
      await ref.update({ status: 'Ended', endedAt: nowIso, endedBy: caller.uid, endedByName: caller.displayName, activeParticipantUids: [], updatedAt: nowIso });

      const attSnap = await db.collection('meetingAttendance').where('meetingId', '==', meetingId).get();
      const batch = db.batch();
      const summaryLines: string[] = [];
      for (const d of attSnap.docs) {
        const a = d.data();
        let dur = Number(a.totalDuration || 0);
        if (a.attendanceStatus === 'Joined' && a.joinedAt) dur += Math.max(0, Math.round((Date.now() - Date.parse(a.joinedAt)) / 1000));
        const finalStatus = a.joinedAt ? 'Attended' : 'Absent';
        batch.update(d.ref, { attendanceStatus: finalStatus, leftAt: a.joinedAt ? a.leftAt || nowIso : null, totalDuration: dur, updatedAt: nowIso });
        summaryLines.push(`${a.displayName}: ${finalStatus}`);
      }
      await batch.commit();

      const attendanceSummary = summaryLines.join(' | ');
      const emailSummary = await broadcastMeetingEmail({
        teamId: m.teamId,
        meetingId,
        notificationType: 'MEETING_ENDED',
        dedupeSuffix: 'ended',
        subject: `HACKTRACK Meeting Ended: ${m.title}`,
        meetingTitle: m.title,
        meetingDescription: m.description,
        scheduledDate: m.scheduledDate,
        scheduledTime: m.scheduledTime,
        meetingUrl: m.permanentMeetingUrl,
        creatorName: caller.displayName,
        meetingStatus: 'Ended',
        message: `${caller.displayName} ended the meeting.`,
        attendanceSummary,
      });
      return res.status(200).json({ success: true, endedAt: nowIso, attendanceSummary, emailSummary });
    }

    if (action === 'attendance') {
      const meetingId = String(req.body?.meetingId || '');
      const event = String(req.body?.event || '');
      if (!meetingId || !['join', 'leave'].includes(event)) return res.status(400).json({ error: 'Invalid attendance payload.' });
      const attRef = db.collection('meetingAttendance').doc(`${meetingId}_${caller.uid}`);
      const mRef = db.collection('meetings').doc(meetingId);
      const FieldValue = getAdminFieldValue();

      await db.runTransaction(async (tx) => {
        const [aSnap, mSnap] = await Promise.all([tx.get(attRef), tx.get(mRef)]);
        if (!mSnap.exists) return;
        const prev = aSnap.exists ? aSnap.data()! : null;
        if (event === 'join') {
          tx.set(attRef, {
            recordId: attRef.id, meetingId, uid: caller.uid, username: caller.username,
            displayName: caller.displayName, participantIdentity: `${caller.username} (${caller.uid})`,
            joinedAt: prev?.joinedAt || nowIso, leftAt: null, totalDuration: Number(prev?.totalDuration || 0),
            attendanceStatus: 'Joined', updatedAt: nowIso,
          }, { merge: true });
          tx.update(mRef, { activeParticipantUids: FieldValue.arrayUnion(caller.uid), joinedParticipantUids: FieldValue.arrayUnion(caller.uid), updatedAt: nowIso });
        } else {
          const added = prev?.joinedAt ? Math.max(0, Math.round((Date.now() - Date.parse(prev.joinedAt)) / 1000)) : 0;
          tx.set(attRef, { leftAt: nowIso, totalDuration: Number(prev?.totalDuration || 0) + added, attendanceStatus: prev?.joinedAt ? 'Left' : 'Not Joined', updatedAt: nowIso }, { merge: true });
          tx.update(mRef, { activeParticipantUids: FieldValue.arrayRemove(caller.uid), updatedAt: nowIso });
        }
      });
      return res.status(200).json({ success: true });
    }

    return res.status(400).json({ error: 'Unknown action.' });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Request failed' });
  }
}
