import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, Unsubscribe } from 'firebase/firestore';
import {
  ActivityAction,
  ActivityLog,
  AppNotification,
  DailyReflection,
  ReflectionAttachment,
  ReflectionComment,
  ReflectionReviewHistory,
  ReflectionStatus,
  TaskAttachmentMeta,
  TaskCategory,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '../types';
import { auth, db, isFirebaseConfigured } from '../firebase/config';
import {
  addReflectionCommentFirebase,
  adminBroadcastAnnouncement,
  adminCreateTeamMember,
  claimPredefinedAccount,
  createOrUpdateReflectionFirebase,
  createTaskFirebase,
  deleteAttachmentFirebase,
  deleteReflectionAttachmentMetaFirebase,
  deleteTaskFirebase,
  loginWithUsername,
  logoutFirebase,
  markNotificationReadFirebase,
  requestReflectionChangesFirebase,
  requestUsernamePasswordReset,
  saveReflectionAttachmentMetaFirebase,
  subscribeActivities,
  subscribeAllReflectionCommentsAdmin,
  subscribeAllReflectionHistoryAdmin,
  subscribeAttachments,
  subscribeNotifications,
  subscribeReflectionAttachments,
  subscribeReflections,
  subscribeTasks,
  subscribeTeamUsers,
  updateTaskFirebase,
  uploadTaskAttachmentFirebase,
  verifyReflectionFirebase,
} from '../firebase/services';
import {
  PREVIEW_ACTIVITIES,
  PREVIEW_ATTACHMENTS,
  PREVIEW_NOTIFICATIONS,
  PREVIEW_REFLECTIONS,
  PREVIEW_REFLECTION_ATTACHMENTS,
  PREVIEW_REFLECTION_COMMENTS,
  PREVIEW_REFLECTION_HISTORY,
  PREVIEW_TASKS,
  PREVIEW_USERS,
} from '../data/previewSeed';
import { uploadReflectionFileToCloudinary } from '../services/cloudinaryService';
import { ALLOWED_ATTACHMENT_TYPES, MAX_ATTACHMENT_SIZE_BYTES, TEAM_ID } from '../utils/constants';
import { isTaskOverdue, todayKey } from '../utils/dateUtils';
import { useToast } from './ToastContext';

export interface CreateTaskInput {
  title: string;
  description: string;
  assignedTo: string;
  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;
  startDate: string;
  dueDate: string;
  isPersonal?: boolean;
}

interface AppContextValue {
  isFirebaseConnected: boolean;
  isPreviewMode: boolean;
  authLoading: boolean;
  dataLoading: boolean;
  dataError: string | null;

  currentUser: UserProfile | null;
  users: UserProfile[];
  tasks: TaskItem[];
  reflections: DailyReflection[];
  reflectionAttachments: ReflectionAttachment[];
  reflectionComments: ReflectionComment[];
  reflectionHistory: ReflectionReviewHistory[];
  activities: ActivityLog[];
  notifications: AppNotification[];
  attachments: TaskAttachmentMeta[];

  unreadNotificationsCount: number;
  overdueAlertDismissed: boolean;
  dismissOverdueAlert: () => void;

  // Auth
  login: (username: string, password: string, rememberMe: boolean) => Promise<void>;
  registerFirstTime: (username: string, password: string, confirmPassword: string) => Promise<void>;
  forgotPassword: (username: string) => Promise<void>;
  logout: () => Promise<void>;

  // Explicit Local Preview Mode (only active when Firebase is not configured)
  enterPreviewAs: (username: string) => void;
  switchPreviewUser: (username: string) => void;

  // Task operations
  createTask: (input: CreateTaskInput) => Promise<string>;
  updateTask: (taskId: string, updates: Partial<TaskItem>, action?: ActivityAction, details?: string) => Promise<void>;
  toggleTaskCompleted: (task: TaskItem) => Promise<void>;
  deleteTask: (task: TaskItem) => Promise<void>;

  // Reflections (with Cloudinary attachments, Admin verify/comment/request changes)
  submitReflection: (input: {
    reflectionId: string;
    reflectionDate: string;
    title: string;
    description: string;
    attachmentIds: string[];
    isEdit?: boolean;
    previousStatus?: ReflectionStatus | null;
  }) => Promise<void>;
  uploadReflectionAttachment: (
    file: File,
    reflectionId: string,
    onProgress?: (pct: number) => void
  ) => Promise<ReflectionAttachment>;
  removeReflectionAttachment: (attachmentId: string) => Promise<void>;
  verifyReflection: (reflection: DailyReflection, optionalComment?: string) => Promise<void>;
  requestReflectionChanges: (reflection: DailyReflection, comment: string) => Promise<void>;
  addReflectionComment: (reflection: DailyReflection, commentText: string) => Promise<void>;

  // Notifications & announcements
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  broadcastAnnouncement: (title: string, message: string) => Promise<void>;

  // Attachments
  uploadAttachment: (file: File, taskId: string, onProgress?: (pct: number) => void) => Promise<TaskAttachmentMeta>;
  deleteAttachment: (meta: TaskAttachmentMeta) => Promise<void>;

  // Admin member management
  createTeamMember: (payload: { username: string; displayName: string; title: string; password: string }) => Promise<void>;

  // Activity logging helper (e.g., PDF export)
  logReportExport: (scope: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { showToast } = useToast();

  const [authLoading, setAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(false);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [reflections, setReflections] = useState<DailyReflection[]>([]);
  const [reflectionAttachments, setReflectionAttachments] = useState<ReflectionAttachment[]>([]);
  const [reflectionComments, setReflectionComments] = useState<ReflectionComment[]>([]);
  const [reflectionHistory, setReflectionHistory] = useState<ReflectionReviewHistory[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [attachments, setAttachments] = useState<TaskAttachmentMeta[]>([]);
  const [overdueAlertDismissed, setOverdueAlertDismissed] = useState(false);

  // Keep preview workspace seeded ONCE per session so switching between Admin and Member shows real-time updates!
  const previewSeededRef = useRef(false);

  // ── Real Firebase Auth & Real-Time Subscriptions ───────────────────────────
  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) {
      setAuthLoading(false);
      return;
    }

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setUsers([]);
        setTasks([]);
        setReflections([]);
        setReflectionAttachments([]);
        setReflectionComments([]);
        setReflectionHistory([]);
        setActivities([]);
        setNotifications([]);
        setAttachments([]);
        setAuthLoading(false);
        return;
      }

      try {
        const snap = await getDoc(doc(db!, 'users', fbUser.uid));
        if (snap.exists()) {
          setCurrentUser({ ...(snap.data() as UserProfile), uid: snap.id });
          setIsPreviewMode(false);
          setOverdueAlertDismissed(false);
        } else {
          setCurrentUser(null);
        }
      } catch (err) {
        setDataError((err as Error).message || 'Unable to load user profile.');
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !currentUser || isPreviewMode) return;

    setDataLoading(true);
    setDataError(null);
    const teamId = currentUser.teamId || TEAM_ID;
    const unsubs: Unsubscribe[] = [];

    const handleErr = (err: Error) => {
      setDataError(err.message || 'Permission or network error syncing data.');
      setDataLoading(false);
    };

    unsubs.push(subscribeTeamUsers(teamId, setUsers, handleErr));
    unsubs.push(
      subscribeTasks(
        teamId,
        currentUser,
        (items) => {
          setTasks(items);
          setDataLoading(false);
        },
        handleErr
      )
    );
    unsubs.push(subscribeReflections(teamId, currentUser, setReflections, handleErr));
    unsubs.push(subscribeReflectionAttachments(currentUser, setReflectionAttachments, handleErr));
    if (currentUser.role === 'ADMIN') {
      unsubs.push(subscribeAllReflectionCommentsAdmin(setReflectionComments, handleErr));
      unsubs.push(subscribeAllReflectionHistoryAdmin(setReflectionHistory, handleErr));
    }
    unsubs.push(subscribeActivities(teamId, currentUser, setActivities, handleErr));
    unsubs.push(subscribeNotifications(currentUser, setNotifications, handleErr));
    unsubs.push(subscribeAttachments(setAttachments, handleErr));

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [currentUser, isPreviewMode]);

  // ── Helper to append local preview activity ────────────────────────────────
  const appendPreviewActivity = useCallback(
    (action: ActivityAction, details: string, actor: UserProfile, taskId?: string | null, taskTitle?: string | null) => {
      const entry: ActivityLog = {
        activityId: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: actor.uid,
        username: actor.username,
        displayName: actor.displayName,
        teamId: actor.teamId,
        action,
        taskId: taskId || null,
        taskTitle: taskTitle || null,
        timestamp: new Date().toISOString(),
        details,
      };
      setActivities((prev) => [entry, ...prev]);
    },
    []
  );

  // ── Local UI Preview Mode Entry (only when Firebase is NOT connected) ──────
  const enterPreviewAs = useCallback(
    (username: string) => {
      if (isFirebaseConfigured) return;

      if (!previewSeededRef.current) {
        setUsers(PREVIEW_USERS);
        setTasks(PREVIEW_TASKS);
        setReflections(PREVIEW_REFLECTIONS);
        setReflectionAttachments(PREVIEW_REFLECTION_ATTACHMENTS);
        setReflectionComments(PREVIEW_REFLECTION_COMMENTS);
        setReflectionHistory(PREVIEW_REFLECTION_HISTORY);
        setActivities(PREVIEW_ACTIVITIES);
        setNotifications(PREVIEW_NOTIFICATIONS);
        setAttachments(PREVIEW_ATTACHMENTS);
        previewSeededRef.current = true;
      }

      const pool = previewSeededRef.current ? users : PREVIEW_USERS;
      const found =
        (pool.length ? pool : PREVIEW_USERS).find(
          (u) => u.username.toLowerCase() === username.toLowerCase()
        ) || PREVIEW_USERS[0];

      const nowIso = new Date().toISOString();
      const updatedUser: UserProfile = { ...found, lastLoginAt: nowIso, lastActiveAt: nowIso };
      setUsers((prev) => prev.map((u) => (u.uid === updatedUser.uid ? updatedUser : u)));
      setCurrentUser(updatedUser);
      setIsPreviewMode(true);
      setOverdueAlertDismissed(false);
      appendPreviewActivity('LOGIN', `${updatedUser.displayName} entered Local Preview Mode.`, updatedUser);
      showToast(
        `Previewing as ${updatedUser.displayName}`,
        'info',
        'Local Preview Mode — connect Firebase in .env for real auth & persistence.'
      );
    },
    [appendPreviewActivity, showToast, users]
  );

  const switchPreviewUser = useCallback(
    (username: string) => {
      if (!isPreviewMode) return;
      const found = users.find((u) => u.username.toLowerCase() === username.toLowerCase());
      if (!found) return;
      const nowIso = new Date().toISOString();
      const updated = { ...found, lastLoginAt: nowIso, lastActiveAt: nowIso };
      setUsers((prev) => prev.map((u) => (u.uid === updated.uid ? updated : u)));
      setCurrentUser(updated);
      setOverdueAlertDismissed(false);
      appendPreviewActivity('LOGIN', `Switched preview session to ${updated.displayName}.`, updated);
      showToast(`Switched to ${updated.displayName}`, 'info', updated.role === 'ADMIN' ? 'Admin Dashboard' : 'Team Member Dashboard');
    },
    [appendPreviewActivity, isPreviewMode, showToast, users]
  );

  // ── Real Auth Actions ──────────────────────────────────────────────────────
  const login = useCallback(
    async (username: string, password: string, rememberMe: boolean) => {
      if (!isFirebaseConfigured) {
        throw new Error(
          'Firebase is not connected yet. Add your Firebase config to `.env` or use "Explore UI Preview" below to test the interface.'
        );
      }
      const profile = await loginWithUsername(username, password, rememberMe);
      setCurrentUser(profile);
      setIsPreviewMode(false);
      setOverdueAlertDismissed(false);
      showToast(`Welcome back, ${profile.displayName}!`, 'success');
    },
    [showToast]
  );

  const registerFirstTime = useCallback(
    async (username: string, password: string, confirmPassword: string) => {
      if (!isFirebaseConfigured) {
        throw new Error(
          'Firebase is not connected yet. First-time self-service registration runs securely on Firebase Cloud Functions. Configure `.env` to activate it.'
        );
      }
      const profile = await claimPredefinedAccount(username, password, confirmPassword);
      setCurrentUser(profile);
      setIsPreviewMode(false);
      setOverdueAlertDismissed(false);
      showToast(
        `Account created for ${profile.username}`,
        'success',
        `Assigned role: ${profile.role === 'ADMIN' ? 'Admin' : 'Team Member'}`
      );
    },
    [showToast]
  );

  const forgotPassword = useCallback(
    async (username: string) => {
      if (!isFirebaseConfigured) {
        throw new Error(
          'Firebase is not connected yet. Password reset requires Firebase Authentication.'
        );
      }
      await requestUsernamePasswordReset(username);
      showToast(
        'Password reset initiated',
        'success',
        'Firebase Authentication processed the reset request for this username.'
      );
    },
    [showToast]
  );

  const logout = useCallback(async () => {
    if (isPreviewMode) {
      if (currentUser) {
        appendPreviewActivity('LOGOUT', `${currentUser.displayName} exited Local Preview Mode.`, currentUser);
      }
      setCurrentUser(null);
      setIsPreviewMode(false);
      showToast('Signed out of preview', 'info');
      return;
    }
    await logoutFirebase(currentUser);
    setCurrentUser(null);
    showToast('Signed out securely', 'info');
  }, [appendPreviewActivity, currentUser, isPreviewMode, showToast]);

  // ── Task Operations ────────────────────────────────────────────────────────
  const createTask = useCallback(
    async (input: CreateTaskInput): Promise<string> => {
      if (!currentUser) throw new Error('Not signed in.');

      const assignedTo = currentUser.role === 'ADMIN' ? input.assignedTo : currentUser.uid;
      const nowIso = new Date().toISOString();

      if (isPreviewMode) {
        const taskId = `t-${Date.now()}`;
        const newTask: TaskItem = {
          taskId,
          title: input.title.trim(),
          description: input.description.trim(),
          createdBy: currentUser.uid,
          assignedTo,
          teamId: currentUser.teamId || TEAM_ID,
          category: input.category,
          priority: input.priority,
          status: input.status,
          startDate: input.startDate,
          dueDate: input.dueDate,
          createdAt: nowIso,
          updatedAt: nowIso,
          completedAt: input.status === 'Completed' ? nowIso : null,
          isPersonal: input.isPersonal ?? currentUser.role !== 'ADMIN',
          history: [
            {
              id: `h-${Date.now()}`,
              by: currentUser.uid,
              byName: currentUser.displayName,
              action: 'Created task',
              timestamp: nowIso,
            },
          ],
        };
        setTasks((prev) => [newTask, ...prev]);

        const assigneeName = users.find((u) => u.uid === assignedTo)?.displayName || 'Team member';
        appendPreviewActivity(
          assignedTo !== currentUser.uid ? 'TASK_ASSIGNED' : 'TASK_CREATED',
          assignedTo !== currentUser.uid
            ? `Assigned "${newTask.title}" to ${assigneeName} (Due ${newTask.dueDate}).`
            : `Created "${newTask.title}" (Due ${newTask.dueDate}).`,
          currentUser,
          taskId,
          newTask.title
        );

        if (assignedTo !== currentUser.uid) {
          setNotifications((prev) => [
            {
              notificationId: `n-${Date.now()}`,
              recipientId: assignedTo,
              teamId: currentUser.teamId,
              title: 'New Task Assigned',
              message: `${currentUser.displayName} assigned "${newTask.title}" to you (Due ${newTask.dueDate}).`,
              type: 'TASK_ASSIGNED',
              relatedTaskId: taskId,
              isRead: false,
              createdAt: nowIso,
            },
            ...prev,
          ]);
        }

        if (isTaskOverdue(newTask)) {
          showToast('Task created (already overdue)', 'warning', `Original deadline: ${newTask.dueDate}`);
        } else {
          showToast('Task created', 'success', newTask.title);
        }
        return taskId;
      }

      const id = await createTaskFirebase(
        {
          ...input,
          assignedTo,
          teamId: currentUser.teamId || TEAM_ID,
          createdBy: currentUser.uid,
        },
        currentUser
      );
      showToast('Task saved to Firestore', 'success', input.title);
      return id;
    },
    [appendPreviewActivity, currentUser, isPreviewMode, showToast, users]
  );

  const updateTask = useCallback(
    async (
      taskId: string,
      updates: Partial<TaskItem>,
      action: ActivityAction = 'TASK_UPDATED',
      details?: string
    ) => {
      if (!currentUser) return;
      const existing = tasks.find((t) => t.taskId === taskId);
      if (!existing) return;

      // Enforce ownership client-side (server rules enforce this authoritatively in Firebase!)
      if (currentUser.role !== 'ADMIN' && existing.assignedTo !== currentUser.uid) {
        showToast('Permission denied', 'error', 'You can only edit tasks assigned to you.');
        return;
      }

      const nowIso = new Date().toISOString();
      const normalizedUpdates: Partial<TaskItem> = {
        ...updates,
        updatedAt: nowIso,
      };
      if (updates.status === 'Completed' && existing.status !== 'Completed') {
        normalizedUpdates.completedAt = nowIso;
      } else if (updates.status && updates.status !== 'Completed') {
        normalizedUpdates.completedAt = null;
      }

      if (isPreviewMode) {
        setTasks((prev) =>
          prev.map((t) =>
            t.taskId === taskId
              ? {
                  ...t,
                  ...normalizedUpdates,
                  history: [
                    ...(t.history || []),
                    {
                      id: `h-${Date.now()}`,
                      by: currentUser.uid,
                      byName: currentUser.displayName,
                      action: details || `Updated task`,
                      timestamp: nowIso,
                    },
                  ],
                }
              : t
          )
        );
        setUsers((prev) =>
          prev.map((u) => (u.uid === currentUser.uid ? { ...u, lastActiveAt: nowIso } : u))
        );
        appendPreviewActivity(
          action,
          details || `Updated "${existing.title}".`,
          currentUser,
          taskId,
          updates.title || existing.title
        );
        showToast('Task updated', 'success', updates.title || existing.title);
        return;
      }

      await updateTaskFirebase(taskId, normalizedUpdates, currentUser, action, details);
      showToast('Task updated', 'success', updates.title || existing.title);
    },
    [appendPreviewActivity, currentUser, isPreviewMode, showToast, tasks]
  );

  const toggleTaskCompleted = useCallback(
    async (task: TaskItem) => {
      const nextStatus: TaskStatus = task.status === 'Completed' ? 'To Do' : 'Completed';
      await updateTask(
        task.taskId,
        { status: nextStatus },
        nextStatus === 'Completed' ? 'TASK_COMPLETED' : 'TASK_REOPENED',
        nextStatus === 'Completed'
          ? `Completed "${task.title}".`
          : `Reopened "${task.title}".`
      );
    },
    [updateTask]
  );

  const deleteTask = useCallback(
    async (task: TaskItem) => {
      if (!currentUser) return;
      if (
        currentUser.role !== 'ADMIN' &&
        (task.createdBy !== currentUser.uid || task.assignedTo !== currentUser.uid)
      ) {
        showToast('Permission denied', 'error', 'Only admins or task owners can delete this task.');
        return;
      }

      if (isPreviewMode) {
        setTasks((prev) => prev.filter((t) => t.taskId !== task.taskId));
        appendPreviewActivity('TASK_DELETED', `Deleted "${task.title}".`, currentUser, task.taskId, task.title);
        showToast('Task deleted', 'info', task.title);
        return;
      }

      await deleteTaskFirebase(task, currentUser);
      showToast('Task deleted', 'info', task.title);
    },
    [appendPreviewActivity, currentUser, isPreviewMode, showToast]
  );

  // ── Reflections (with Cloudinary & Admin Verification) ─────────────────────
  const submitReflection = useCallback(
    async (input: {
      reflectionId: string;
      reflectionDate: string;
      title: string;
      description: string;
      attachmentIds: string[];
      isEdit?: boolean;
      previousStatus?: ReflectionStatus | null;
    }) => {
      if (!currentUser) throw new Error('Not signed in.');
      const nowIso = new Date().toISOString();

      if (isPreviewMode) {
        if (input.isEdit) {
          setReflections((prev) =>
            prev.map((r) =>
              r.reflectionId === input.reflectionId
                ? {
                    ...r,
                    reflectionDate: input.reflectionDate,
                    title: input.title.trim(),
                    description: input.description.trim(),
                    attachmentIds: input.attachmentIds,
                    status: 'Pending Review',
                    updatedAt: nowIso,
                    submittedAt: nowIso,
                  }
                : r
            )
          );
          if (input.previousStatus === 'Changes Requested') {
            setReflectionHistory((prev) => [
              {
                historyId: `rh-${Date.now()}`,
                reflectionId: input.reflectionId,
                reviewerUid: currentUser.uid,
                reviewerName: currentUser.displayName,
                previousStatus: input.previousStatus || 'Changes Requested',
                newStatus: 'Pending Review',
                comment: 'Member edited and resubmitted reflection for review.',
                createdAt: nowIso,
                resubmittedAt: nowIso,
              },
              ...prev,
            ]);
          }
          appendPreviewActivity(
            'REFLECTION_UPDATED',
            `Updated & resubmitted reflection "${input.title.trim()}".`,
            currentUser
          );
          showToast('Reflection resubmitted', 'success', 'Status reset to Pending Review.');
        } else {
          const record: DailyReflection = {
            reflectionId: input.reflectionId,
            userId: currentUser.uid,
            username: currentUser.username,
            displayName: currentUser.displayName,
            teamId: currentUser.teamId || TEAM_ID,
            reflectionDate: input.reflectionDate,
            title: input.title.trim(),
            description: input.description.trim(),
            status: 'Pending Review',
            attachmentIds: input.attachmentIds,
            createdAt: nowIso,
            updatedAt: nowIso,
            submittedAt: nowIso,
            verifiedBy: null,
            verifiedByName: null,
            verifiedAt: null,
          };
          setReflections((prev) => [record, ...prev]);
          setReflectionHistory((prev) => [
            {
              historyId: `rh-${Date.now()}`,
              reflectionId: input.reflectionId,
              reviewerUid: currentUser.uid,
              reviewerName: currentUser.displayName,
              previousStatus: null,
              newStatus: 'Pending Review',
              comment: 'Initial submission.',
              createdAt: nowIso,
            },
            ...prev,
          ]);
          appendPreviewActivity(
            'REFLECTION_SUBMITTED',
            `Submitted daily reflection "${input.title.trim()}" (${input.reflectionDate}).`,
            currentUser
          );
          showToast('Daily reflection submitted', 'success', 'Waiting for admin review.');
        }
        return;
      }

      await createOrUpdateReflectionFirebase(input, currentUser);
      showToast(
        input.isEdit ? 'Reflection resubmitted' : 'Daily reflection submitted',
        'success',
        'Synced with Firestore in real time.'
      );
    },
    [appendPreviewActivity, currentUser, isPreviewMode, showToast]
  );

  const uploadReflectionAttachment = useCallback(
    async (
      file: File,
      reflectionId: string,
      onProgress?: (pct: number) => void
    ): Promise<ReflectionAttachment> => {
      if (!currentUser) throw new Error('Not signed in.');

      const result = await uploadReflectionFileToCloudinary(file, reflectionId, onProgress);
      const nowIso = new Date().toISOString();
      const metaInput: Omit<ReflectionAttachment, 'attachmentId'> = {
        reflectionId,
        userId: currentUser.uid,
        cloudinaryPublicId: result.cloudinaryPublicId,
        secureUrl: result.secureUrl,
        originalFileName: result.originalFileName,
        mimeType: result.mimeType,
        fileSize: result.fileSize,
        resourceType: result.resourceType,
        uploadedAt: nowIso,
      };

      if (isPreviewMode) {
        const meta = { ...metaInput, attachmentId: `ra-${Date.now()}` };
        setReflectionAttachments((prev) => [meta, ...prev]);
        return meta;
      }

      const saved = await saveReflectionAttachmentMetaFirebase(metaInput);
      return saved;
    },
    [currentUser, isPreviewMode]
  );

  const removeReflectionAttachment = useCallback(
    async (attachmentId: string) => {
      if (isPreviewMode) {
        setReflectionAttachments((prev) => prev.filter((a) => a.attachmentId !== attachmentId));
        return;
      }
      await deleteReflectionAttachmentMetaFirebase(attachmentId);
    },
    [isPreviewMode]
  );

  const verifyReflection = useCallback(
    async (reflection: DailyReflection, optionalComment?: string) => {
      if (!currentUser || currentUser.role !== 'ADMIN') {
        throw new Error('Only admins can verify reflections.');
      }
      const nowIso = new Date().toISOString();

      if (isPreviewMode) {
        setReflections((prev) =>
          prev.map((r) =>
            r.reflectionId === reflection.reflectionId
              ? {
                  ...r,
                  status: 'Verified',
                  verifiedBy: currentUser.uid,
                  verifiedByName: currentUser.displayName,
                  verifiedAt: nowIso,
                  updatedAt: nowIso,
                }
              : r
          )
        );
        if (optionalComment?.trim()) {
          setReflectionComments((prev) => [
            ...prev,
            {
              commentId: `rc-${Date.now()}`,
              reflectionId: reflection.reflectionId,
              authorUid: currentUser.uid,
              authorName: currentUser.displayName,
              authorRole: 'ADMIN',
              commentText: optionalComment.trim(),
              createdAt: nowIso,
            },
          ]);
        }
        setReflectionHistory((prev) => [
          {
            historyId: `rh-${Date.now()}`,
            reflectionId: reflection.reflectionId,
            reviewerUid: currentUser.uid,
            reviewerName: currentUser.displayName,
            previousStatus: reflection.status,
            newStatus: 'Verified',
            comment: optionalComment?.trim() || 'Reflection verified.',
            createdAt: nowIso,
          },
          ...prev,
        ]);
        appendPreviewActivity(
          'REFLECTION_VERIFIED',
          `Verified ${reflection.displayName}'s reflection "${reflection.title}".`,
          currentUser
        );
        showToast('Reflection Verified', 'success', reflection.title);
        return;
      }

      await verifyReflectionFirebase(reflection, currentUser, optionalComment);
      showToast('Reflection Verified', 'success', `${reflection.displayName} sees this live.`);
    },
    [appendPreviewActivity, currentUser, isPreviewMode, showToast]
  );

  const requestReflectionChanges = useCallback(
    async (reflection: DailyReflection, comment: string) => {
      if (!currentUser || currentUser.role !== 'ADMIN') {
        throw new Error('Only admins can request changes.');
      }
      if (!comment.trim()) {
        throw new Error('Please enter a comment explaining what needs correction.');
      }
      const nowIso = new Date().toISOString();

      if (isPreviewMode) {
        setReflections((prev) =>
          prev.map((r) =>
            r.reflectionId === reflection.reflectionId
              ? {
                  ...r,
                  status: 'Changes Requested',
                  verifiedBy: null,
                  verifiedByName: null,
                  verifiedAt: null,
                  updatedAt: nowIso,
                }
              : r
          )
        );
        setReflectionComments((prev) => [
          ...prev,
          {
            commentId: `rc-${Date.now()}`,
            reflectionId: reflection.reflectionId,
            authorUid: currentUser.uid,
            authorName: currentUser.displayName,
            authorRole: 'ADMIN',
            commentText: comment.trim(),
            createdAt: nowIso,
          },
        ]);
        setReflectionHistory((prev) => [
          {
            historyId: `rh-${Date.now()}`,
            reflectionId: reflection.reflectionId,
            reviewerUid: currentUser.uid,
            reviewerName: currentUser.displayName,
            previousStatus: reflection.status,
            newStatus: 'Changes Requested',
            comment: comment.trim(),
            createdAt: nowIso,
          },
          ...prev,
        ]);
        appendPreviewActivity(
          'REFLECTION_CHANGES_REQUESTED',
          `Requested changes on ${reflection.displayName}'s reflection "${reflection.title}".`,
          currentUser
        );
        showToast('Changes requested', 'warning', `${reflection.displayName} can now edit & resubmit.`);
        return;
      }

      await requestReflectionChangesFirebase(reflection, currentUser, comment);
      showToast('Changes requested', 'warning', `${reflection.displayName} notified in real time.`);
    },
    [appendPreviewActivity, currentUser, isPreviewMode, showToast]
  );

  const addReflectionComment = useCallback(
    async (reflection: DailyReflection, commentText: string) => {
      if (!currentUser || currentUser.role !== 'ADMIN') {
        throw new Error('Only admins can add review comments.');
      }
      if (!commentText.trim()) throw new Error('Comment cannot be empty.');
      const nowIso = new Date().toISOString();

      if (isPreviewMode) {
        setReflectionComments((prev) => [
          ...prev,
          {
            commentId: `rc-${Date.now()}`,
            reflectionId: reflection.reflectionId,
            authorUid: currentUser.uid,
            authorName: currentUser.displayName,
            authorRole: 'ADMIN',
            commentText: commentText.trim(),
            createdAt: nowIso,
          },
        ]);
        appendPreviewActivity(
          'REFLECTION_COMMENTED',
          `Commented on ${reflection.displayName}'s reflection "${reflection.title}".`,
          currentUser
        );
        showToast('Comment submitted', 'success');
        return;
      }

      await addReflectionCommentFirebase(reflection, currentUser, commentText);
      showToast('Comment submitted', 'success', 'Visible to the team member immediately.');
    },
    [appendPreviewActivity, currentUser, isPreviewMode, showToast]
  );

  // ── Notifications ──────────────────────────────────────────────────────────
  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (isPreviewMode) {
        setNotifications((prev) =>
          prev.map((n) => (n.notificationId === notificationId ? { ...n, isRead: true } : n))
        );
        return;
      }
      await markNotificationReadFirebase(notificationId);
    },
    [isPreviewMode]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!currentUser) return;
    const mine = notifications.filter(
      (n) =>
        !n.isRead &&
        (currentUser.role === 'ADMIN' || n.recipientId === currentUser.uid || n.recipientId === 'ALL')
    );
    if (isPreviewMode) {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      showToast('All notifications marked read', 'success');
      return;
    }
    await Promise.all(mine.map((n) => markNotificationReadFirebase(n.notificationId)));
    showToast('All notifications marked read', 'success');
  }, [currentUser, isPreviewMode, notifications, showToast]);

  const broadcastAnnouncement = useCallback(
    async (title: string, message: string) => {
      if (!currentUser || currentUser.role !== 'ADMIN') return;
      const nowIso = new Date().toISOString();

      if (isPreviewMode) {
        setNotifications((prev) => [
          {
            notificationId: `ann-${Date.now()}`,
            recipientId: 'ALL',
            teamId: currentUser.teamId,
            title,
            message,
            type: 'ANNOUNCEMENT',
            isRead: false,
            createdAt: nowIso,
          },
          ...prev,
        ]);
        appendPreviewActivity('ANNOUNCEMENT_SENT', `Announcement: "${title}"`, currentUser);
        showToast('Announcement sent to team', 'success');
        return;
      }

      await adminBroadcastAnnouncement(title, message, currentUser);
      showToast('Announcement broadcast', 'success');
    },
    [appendPreviewActivity, currentUser, isPreviewMode, showToast]
  );

  // ── Attachments ────────────────────────────────────────────────────────────
  const uploadAttachment = useCallback(
    async (file: File, taskId: string, onProgress?: (pct: number) => void): Promise<TaskAttachmentMeta> => {
      if (!currentUser) throw new Error('Not signed in.');
      if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
        throw new Error('File exceeds the 10 MB maximum upload limit.');
      }
      if (!ALLOWED_ATTACHMENT_TYPES.includes(file.type) && !file.type.startsWith('image/')) {
        throw new Error('Unsupported file type. Upload images, PDF, TXT, JSON, DOCX, PPTX, or ZIP.');
      }

      if (isPreviewMode) {
        onProgress?.(40);
        await new Promise((r) => setTimeout(r, 250));
        onProgress?.(100);
        const objectUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
        const meta: TaskAttachmentMeta = {
          attachmentId: `att-${Date.now()}`,
          taskId,
          uploadedBy: currentUser.uid,
          uploadedByName: currentUser.displayName,
          fileName: file.name,
          storagePath: `teams/${currentUser.teamId}/tasks/${taskId}/${file.name}`,
          downloadUrl: objectUrl,
          fileType: file.type || 'application/octet-stream',
          fileSize: file.size,
          createdAt: new Date().toISOString(),
        };
        setAttachments((prev) => [meta, ...prev]);
        appendPreviewActivity('FILE_UPLOADED', `Attached "${file.name}" (local preview).`, currentUser, taskId);
        showToast('File attached (Preview)', 'success', file.name);
        return meta;
      }

      const meta = await uploadTaskAttachmentFirebase(file, taskId, currentUser, onProgress);
      showToast('File uploaded to Firebase Storage', 'success', file.name);
      return meta;
    },
    [appendPreviewActivity, currentUser, isPreviewMode, showToast]
  );

  const deleteAttachment = useCallback(
    async (meta: TaskAttachmentMeta) => {
      if (isPreviewMode) {
        setAttachments((prev) => prev.filter((a) => a.attachmentId !== meta.attachmentId));
        showToast('Attachment removed', 'info', meta.fileName);
        return;
      }
      await deleteAttachmentFirebase(meta);
      showToast('Attachment deleted', 'info', meta.fileName);
    },
    [isPreviewMode, showToast]
  );

  // ── Admin Member Creation ──────────────────────────────────────────────────
  const createTeamMember = useCallback(
    async (payload: { username: string; displayName: string; title: string; password: string }) => {
      if (!currentUser || currentUser.role !== 'ADMIN') {
        throw new Error('Only administrators can create team accounts.');
      }
      if (isPreviewMode) {
        const uid = `uid-${Date.now()}`;
        const newUser: UserProfile = {
          uid,
          username: payload.username.trim(),
          normalizedUsername: payload.username.trim().toLowerCase(),
          displayName: payload.displayName.trim(),
          role: 'TEAM_MEMBER',
          title: payload.title.trim() || 'Team Member',
          teamId: currentUser.teamId,
          avatarColor: 'from-blue-400 to-violet-500',
          initials: payload.displayName.slice(0, 2).toUpperCase(),
          createdAt: new Date().toISOString(),
          isActive: true,
          lastLoginAt: null,
          lastActiveAt: null,
        };
        setUsers((prev) => [...prev, newUser]);
        appendPreviewActivity('ACCOUNT_CREATED', `Admin added member "${newUser.username}" (preview).`, currentUser);
        showToast(`Added ${newUser.username} (Preview)`, 'success', 'Connect Firebase to create real auth accounts.');
        return;
      }

      await adminCreateTeamMember(payload);
      showToast(`Created account for ${payload.username}`, 'success');
    },
    [appendPreviewActivity, currentUser, isPreviewMode, showToast]
  );

  const logReportExport = useCallback(
    (scope: string) => {
      if (!currentUser) return;
      if (isPreviewMode) {
        appendPreviewActivity('REPORT_EXPORTED', `Exported PDF report (${scope}).`, currentUser);
      }
    },
    [appendPreviewActivity, currentUser, isPreviewMode]
  );

  // Visible notifications for current user
  const visibleNotifications = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'ADMIN') return notifications;
    return notifications.filter((n) => n.recipientId === currentUser.uid || n.recipientId === 'ALL');
  }, [currentUser, notifications]);

  const unreadNotificationsCount = useMemo(
    () => visibleNotifications.filter((n) => !n.isRead).length,
    [visibleNotifications]
  );

  // Keep daily auto-overdue banner calculation reactive on login
  useEffect(() => {
    if (!currentUser || !isPreviewMode) return;
    const myOverdue = tasks.filter((t) => t.assignedTo === currentUser.uid && isTaskOverdue(t));
    if (myOverdue.length > 0) {
      const today = todayKey();
      const dedupeKey = `overdue-${currentUser.uid}-${today}`;
      setNotifications((prev) => {
        if (prev.some((n) => n.dedupeKey === dedupeKey)) return prev;
        return [
          {
            notificationId: dedupeKey,
            recipientId: currentUser.uid,
            teamId: currentUser.teamId,
            title: 'Overdue Tasks Need Attention',
            message: `You have ${myOverdue.length} incomplete task${myOverdue.length > 1 ? 's' : ''} from previous days. Complete them to stay on track.`,
            type: 'OVERDUE',
            dedupeKey,
            isRead: false,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
    }
    // Intentionally scoped to user switches so we don't loop notifications
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid, isPreviewMode]);

  const value: AppContextValue = {
    isFirebaseConnected: isFirebaseConfigured,
    isPreviewMode,
    authLoading,
    dataLoading,
    dataError,
    currentUser,
    users,
    tasks,
    reflections,
    reflectionAttachments,
    reflectionComments,
    reflectionHistory,
    activities,
    notifications: visibleNotifications,
    attachments,
    unreadNotificationsCount,
    overdueAlertDismissed,
    dismissOverdueAlert: () => setOverdueAlertDismissed(true),
    login,
    registerFirstTime,
    forgotPassword,
    logout,
    enterPreviewAs,
    switchPreviewUser,
    createTask,
    updateTask,
    toggleTaskCompleted,
    deleteTask,
    submitReflection,
    uploadReflectionAttachment,
    removeReflectionAttachment,
    verifyReflection,
    requestReflectionChanges,
    addReflectionComment,
    markNotificationRead,
    markAllNotificationsRead,
    broadcastAnnouncement,
    uploadAttachment,
    deleteAttachment,
    createTeamMember,
    logReportExport,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
