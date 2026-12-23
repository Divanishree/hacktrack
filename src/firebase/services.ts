import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  setPersistence,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
  limit,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions, isFirebaseConfigured, storage } from './config';
import {
  ActivityAction,
  ActivityLog,
  AppNotification,
  DailyReflection,
  TaskAttachmentMeta,
  TaskItem,
  UserProfile,
} from '../types';
import { findPredefinedAccount, TEAM_ID, usernameToAuthEmail } from '../utils/constants';

function requireFirebase() {
  if (!isFirebaseConfigured || !auth || !db || !storage || !functions) {
    throw new Error(
      'Firebase is not connected yet. Add your project keys to `.env` (see FIREBASE_SETUP.md).'
    );
  }
  return { auth, db, storage, functions };
}

// ── Authentication & Self-Service Username Claiming ──────────────────────────

export interface UsernameStatusResponse {
  eligible: boolean;
  claimed: boolean;
  username?: string;
  displayName?: string;
  role?: 'ADMIN' | 'TEAM_MEMBER';
  reason?: string;
}

export async function checkPredefinedUsernameStatus(
  username: string
): Promise<UsernameStatusResponse> {
  const { functions: fns } = requireFirebase();
  const callable = httpsCallable<{ username: string }, UsernameStatusResponse>(
    fns,
    'checkUsernameStatus'
  );
  const res = await callable({ username });
  return res.data;
}

/**
 * First-time self-service account creation.
 * - Uses Cloud Functions when `VITE_USE_CLOUD_FUNCTIONS=true` (Blaze plan).
 * - Otherwise uses Firebase Auth + atomic Firestore transaction (100% free Spark plan),
 *   enforced server-side by `firestore.rules` checking `request.auth.token.email` and exact role!
 */
export async function claimPredefinedAccount(
  username: string,
  password: string,
  confirmPassword: string
): Promise<UserProfile> {
  const { auth: fbAuth, db: fbDb, functions: fns } = requireFirebase();
  const slot = findPredefinedAccount(username);
  if (!slot) {
    throw new Error(
      'Only the four predefined usernames (Hyprpranav, Divanishree, Sivasankari, Sujin) are eligible.'
    );
  }
  if (password !== confirmPassword) {
    throw new Error('Passwords do not match.');
  }

  const useCloudFn = import.meta.env.VITE_USE_CLOUD_FUNCTIONS === 'true';
  if (useCloudFn) {
    const callable = httpsCallable<
      { username: string; password: string; confirmPassword: string },
      { success: boolean; uid: string; username: string; role: 'ADMIN' | 'TEAM_MEMBER'; customToken: string }
    >(fns, 'claimAccount');
    const res = await callable({ username: slot.username, password, confirmPassword });
    await signInWithCustomToken(fbAuth, res.data.customToken);
    const snap = await getDoc(doc(fbDb, 'users', res.data.uid));
    return { ...(snap.data() as UserProfile), uid: res.data.uid };
  }

  // Free Spark-plan flow (strictly validated by firestore.rules!)
  const email = usernameToAuthEmail(slot.username);
  const cred = await createUserWithEmailAndPassword(fbAuth, email, password);
  await updateProfile(cred.user, { displayName: slot.displayName }).catch(() => {});

  const nowIso = new Date().toISOString();
  const profile: UserProfile = {
    uid: cred.user.uid,
    username: slot.username,
    normalizedUsername: slot.normalizedUsername,
    displayName: slot.displayName,
    role: slot.role,
    title: slot.role === 'ADMIN' ? 'Admin' : 'Team Member',
    teamId: TEAM_ID,
    initials: slot.initials,
    createdAt: nowIso,
    isActive: true,
    lastLoginAt: nowIso,
    lastActiveAt: nowIso,
  };

  try {
    await runTransaction(fbDb, async (tx) => {
      const claimRef = doc(fbDb, 'usernames', slot.normalizedUsername);
      const claimSnap = await tx.get(claimRef);
      if (claimSnap.exists()) {
        throw new Error(`The username "${slot.username}" has already been registered. Please use Login instead.`);
      }
      tx.set(claimRef, {
        username: slot.username,
        normalizedUsername: slot.normalizedUsername,
        uid: cred.user.uid,
        role: slot.role,
        status: 'CLAIMED',
        claimedAt: nowIso,
      });
      tx.set(doc(fbDb, 'users', cred.user.uid), profile);
    });
  } catch (err) {
    // Clean up newly created Auth user if profile transaction was rejected
    await cred.user.delete().catch(() => {});
    throw err;
  }

  await logActivityFirebase(
    profile,
    'ACCOUNT_CREATED',
    `${slot.username} created their ${slot.role === 'ADMIN' ? 'Admin' : 'Team Member'} account.`
  ).catch(() => {});

  return profile;
}

export async function loginWithUsername(
  username: string,
  password: string,
  rememberMe: boolean
): Promise<UserProfile> {
  const { auth: fbAuth, db: fbDb } = requireFirebase();
  await setPersistence(fbAuth, rememberMe ? browserLocalPersistence : browserSessionPersistence);

  const email = usernameToAuthEmail(username);
  const cred = await signInWithEmailAndPassword(fbAuth, email, password);

  const profileRef = doc(fbDb, 'users', cred.user.uid);
  const snap = await getDoc(profileRef);
  const nowIso = new Date().toISOString();

  if (!snap.exists()) {
    // Support accounts created directly in Firebase Console → Authentication
    const slot = findPredefinedAccount(username);
    if (!slot) {
      await signOut(fbAuth);
      throw new Error('Account profile not found. Please contact the team admin.');
    }
    const newProfile: UserProfile = {
      uid: cred.user.uid,
      username: slot.username,
      normalizedUsername: slot.normalizedUsername,
      displayName: slot.displayName,
      role: slot.role,
      title: slot.role === 'ADMIN' ? 'Admin' : 'Team Member',
      teamId: TEAM_ID,
      initials: slot.initials,
      createdAt: nowIso,
      isActive: true,
      lastLoginAt: nowIso,
      lastActiveAt: nowIso,
    };
    await setDoc(profileRef, newProfile);
    await logActivityFirebase(newProfile, 'LOGIN', `Signed in as ${newProfile.username}.`).catch(() => {});
    return newProfile;
  }

  await updateDoc(profileRef, { lastLoginAt: nowIso, lastActiveAt: nowIso }).catch(() => {});

  const profile = snap.data() as UserProfile;
  await logActivityFirebase(profile, 'LOGIN', `Signed in as ${profile.username}.`).catch(() => {});

  return { ...profile, lastLoginAt: nowIso, lastActiveAt: nowIso };
}

export async function requestUsernamePasswordReset(username: string): Promise<void> {
  const { auth: fbAuth } = requireFirebase();
  const email = usernameToAuthEmail(username);
  await sendPasswordResetEmail(fbAuth, email);
}

export async function logoutFirebase(currentUser?: UserProfile | null): Promise<void> {
  const { auth: fbAuth } = requireFirebase();
  if (currentUser) {
    await logActivityFirebase(currentUser, 'LOGOUT', `${currentUser.username} signed out.`).catch(
      () => {}
    );
  }
  await signOut(fbAuth);
}

export async function adminCreateTeamMember(payload: {
  username: string;
  displayName: string;
  title: string;
  password: string;
}): Promise<{ uid: string; username: string }> {
  const { functions: fns } = requireFirebase();
  const callable = httpsCallable<typeof payload, { success: boolean; uid: string; username: string }>(
    fns,
    'createTeamMember'
  );
  const res = await callable(payload);
  return { uid: res.data.uid, username: res.data.username };
}

export async function adminBroadcastAnnouncement(title: string, message: string, actor?: UserProfile): Promise<void> {
  const { db: fbDb, functions: fns } = requireFirebase();
  if (import.meta.env.VITE_USE_CLOUD_FUNCTIONS === 'true') {
    const callable = httpsCallable<{ title: string; message: string }, { success: boolean }>(
      fns,
      'sendAnnouncement'
    );
    await callable({ title, message });
    return;
  }
  const nowIso = new Date().toISOString();
  await addDoc(collection(fbDb, 'notifications'), {
    recipientId: 'ALL',
    teamId: actor?.teamId || TEAM_ID,
    title,
    message,
    type: 'ANNOUNCEMENT',
    isRead: false,
    createdAt: nowIso,
  });
  if (actor) {
    await logActivityFirebase(actor, 'ANNOUNCEMENT_SENT', `Announcement: "${title}"`).catch(() => {});
  }
}

// ── Real-Time Firestore Listeners ────────────────────────────────────────────

export function subscribeTeamUsers(
  teamId: string,
  callback: (users: UserProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db: fbDb } = requireFirebase();
  const q = query(collection(fbDb, 'users'), where('teamId', '==', teamId));
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id })));
    },
    (err) => onError?.(err)
  );
}

export function subscribeTasks(
  teamId: string,
  user: UserProfile,
  callback: (tasks: TaskItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db: fbDb } = requireFirebase();
  const q =
    user.role === 'ADMIN'
      ? query(collection(fbDb, 'tasks'), where('teamId', '==', teamId))
      : query(
          collection(fbDb, 'tasks'),
          where('teamId', '==', teamId),
          where('assignedTo', '==', user.uid)
        );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as TaskItem), taskId: d.id }));
      list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      callback(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeReflections(
  teamId: string,
  user: UserProfile,
  callback: (items: DailyReflection[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db: fbDb } = requireFirebase();
  const q =
    user.role === 'ADMIN'
      ? query(collection(fbDb, 'dailyReflections'), where('teamId', '==', teamId))
      : query(collection(fbDb, 'dailyReflections'), where('userId', '==', user.uid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as DailyReflection), reflectionId: d.id }));
      list.sort((a, b) => b.date.localeCompare(a.date));
      callback(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeActivities(
  teamId: string,
  user: UserProfile,
  callback: (items: ActivityLog[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db: fbDb } = requireFirebase();
  const q =
    user.role === 'ADMIN'
      ? query(collection(fbDb, 'activityLogs'), where('teamId', '==', teamId), limit(150))
      : query(collection(fbDb, 'activityLogs'), where('userId', '==', user.uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as ActivityLog), activityId: d.id }));
      list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      callback(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeNotifications(
  user: UserProfile,
  callback: (items: AppNotification[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db: fbDb } = requireFirebase();
  const q =
    user.role === 'ADMIN'
      ? query(collection(fbDb, 'notifications'), where('teamId', '==', user.teamId || TEAM_ID), limit(80))
      : query(collection(fbDb, 'notifications'), where('recipientId', 'in', [user.uid, 'ALL']), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as AppNotification), notificationId: d.id }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callback(list);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAttachments(
  callback: (items: TaskAttachmentMeta[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const { db: fbDb } = requireFirebase();
  const q = query(collection(fbDb, 'attachments'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as TaskAttachmentMeta), attachmentId: d.id }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callback(list);
    },
    (err) => onError?.(err)
  );
}

// ── Write Operations ─────────────────────────────────────────────────────────

export async function createTaskFirebase(
  task: Omit<TaskItem, 'taskId' | 'createdAt' | 'updatedAt' | 'completedAt'>,
  actor: UserProfile
): Promise<string> {
  const { db: fbDb } = requireFirebase();
  const nowIso = new Date().toISOString();
  const docRef = await addDoc(collection(fbDb, 'tasks'), {
    ...task,
    createdAt: nowIso,
    updatedAt: nowIso,
    completedAt: task.status === 'Completed' ? nowIso : null,
    history: [
      {
        id: `h-${Date.now()}`,
        by: actor.uid,
        byName: actor.displayName,
        action: 'Created task',
        timestamp: nowIso,
      },
    ],
  });
  await logActivityFirebase(
    actor,
    task.assignedTo !== actor.uid ? 'TASK_ASSIGNED' : 'TASK_CREATED',
    `${actor.displayName} created "${task.title}" (Due ${task.dueDate}).`,
    docRef.id,
    task.title
  );
  return docRef.id;
}

export async function updateTaskFirebase(
  taskId: string,
  updates: Partial<TaskItem>,
  actor: UserProfile,
  action: ActivityAction = 'TASK_UPDATED',
  detailMessage?: string
): Promise<void> {
  const { db: fbDb } = requireFirebase();
  const nowIso = new Date().toISOString();
  await updateDoc(doc(fbDb, 'tasks', taskId), {
    ...updates,
    updatedAt: nowIso,
  });
  await updateDoc(doc(fbDb, 'users', actor.uid), { lastActiveAt: nowIso }).catch(() => {});
  await logActivityFirebase(
    actor,
    action,
    detailMessage || `${actor.displayName} updated task.`,
    taskId,
    updates.title
  );
}

export async function deleteTaskFirebase(
  task: TaskItem,
  actor: UserProfile
): Promise<void> {
  const { db: fbDb } = requireFirebase();
  await deleteDoc(doc(fbDb, 'tasks', task.taskId));
  await logActivityFirebase(
    actor,
    'TASK_DELETED',
    `${actor.displayName} deleted "${task.title}".`,
    task.taskId,
    task.title
  );
}

export async function saveReflectionFirebase(
  reflection: Omit<DailyReflection, 'reflectionId' | 'createdAt'>,
  actor: UserProfile
): Promise<void> {
  const { db: fbDb } = requireFirebase();
  const nowIso = new Date().toISOString();
  const id = `${actor.uid}_${reflection.date}`;
  await setDoc(
    doc(fbDb, 'dailyReflections', id),
    {
      ...reflection,
      reflectionId: id,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    { merge: true }
  );
  await logActivityFirebase(
    actor,
    'REFLECTION_SUBMITTED',
    `${actor.displayName} submitted daily reflection for ${reflection.date} (${reflection.rating}/5).`
  );
}

export async function markNotificationReadFirebase(notificationId: string): Promise<void> {
  const { db: fbDb } = requireFirebase();
  await updateDoc(doc(fbDb, 'notifications', notificationId), { isRead: true });
}

export async function logActivityFirebase(
  actor: UserProfile,
  action: ActivityAction,
  details: string,
  taskId?: string | null,
  taskTitle?: string | null
): Promise<void> {
  const { db: fbDb } = requireFirebase();
  await addDoc(collection(fbDb, 'activityLogs'), {
    userId: actor.uid,
    username: actor.username,
    displayName: actor.displayName,
    teamId: actor.teamId || TEAM_ID,
    action,
    taskId: taskId || null,
    taskTitle: taskTitle || null,
    timestamp: new Date().toISOString(),
    details,
  });
}

// ── Firebase Storage Upload & Delete ─────────────────────────────────────────

export async function uploadTaskAttachmentFirebase(
  file: File,
  taskId: string,
  actor: UserProfile,
  onProgress?: (pct: number) => void
): Promise<TaskAttachmentMeta> {
  const { storage: fbStorage, db: fbDb } = requireFirebase();
  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storagePath = `teams/${actor.teamId || TEAM_ID}/tasks/${taskId}/${safeName}`;
  const storageRef = ref(fbStorage, storagePath);

  const task = uploadBytesResumable(storageRef, file, {
    contentType: file.type,
    customMetadata: {
      uploadedBy: actor.uid,
      originalName: file.name,
    },
  });

  await new Promise<void>((resolve, reject) => {
    task.on(
      'state_changed',
      (snap) => {
        const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
        onProgress?.(pct);
      },
      reject,
      resolve
    );
  });

  const downloadUrl = await getDownloadURL(storageRef);
  const nowIso = new Date().toISOString();
  const docRef = await addDoc(collection(fbDb, 'attachments'), {
    taskId,
    uploadedBy: actor.uid,
    uploadedByName: actor.displayName,
    fileName: file.name,
    storagePath,
    downloadUrl,
    fileType: file.type,
    fileSize: file.size,
    createdAt: nowIso,
  });

  await logActivityFirebase(
    actor,
    'FILE_UPLOADED',
    `${actor.displayName} uploaded "${file.name}".`,
    taskId
  );

  return {
    attachmentId: docRef.id,
    taskId,
    uploadedBy: actor.uid,
    uploadedByName: actor.displayName,
    fileName: file.name,
    storagePath,
    downloadUrl,
    fileType: file.type,
    fileSize: file.size,
    createdAt: nowIso,
  };
}

export async function deleteAttachmentFirebase(meta: TaskAttachmentMeta): Promise<void> {
  const { storage: fbStorage, db: fbDb } = requireFirebase();
  await deleteObject(ref(fbStorage, meta.storagePath)).catch(() => {});
  await deleteDoc(doc(fbDb, 'attachments', meta.attachmentId));
}
