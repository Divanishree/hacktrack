import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  History,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Paperclip,
  RotateCcw,
  Search,
  Send,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { isFirebaseConfigured } from '../firebase/config';
import {
  subscribeReflectionCommentsForId,
  subscribeReflectionHistoryForId,
} from '../firebase/services';
import {
  isCloudinaryConfigured,
  validateReflectionFile,
} from '../services/cloudinaryService';
import {
  DailyReflection,
  ReflectionAttachment,
  ReflectionComment,
  ReflectionReviewHistory,
  ReflectionStatus,
} from '../types';
import { formatDateTime, formatFileSize, formatShortDate, todayKey } from '../utils/dateUtils';
import { UserAvatar } from '../components/Badges';
import { ReflectionStatusBadge } from '../components/ReflectionStatusBadge';
import { modalBackdrop, modalPanel } from '../animations/variants';

interface PendingUploadItem {
  localId: string;
  file: File;
  previewUrl?: string;
  progress: number;
  status: 'uploading' | 'uploaded' | 'error';
  error?: string;
  uploadedMeta?: ReflectionAttachment;
}

export const ReflectionsPage: React.FC = () => {
  const { currentUser } = useApp();
  if (!currentUser) return null;
  return currentUser.role === 'ADMIN' ? (
    <AdminReflectionsView />
  ) : (
    <MemberReflectionsView />
  );
};

// ── Shared Lightbox for Image Previews ───────────────────────────────────────
const ImagePreviewModal: React.FC<{
  url: string | null;
  name: string;
  onClose: () => void;
}> = ({ url, name, onClose }) => (
  <AnimatePresence>
    {url && (
      <div className="fixed inset-0 z-[95] flex items-center justify-center p-4">
        <motion.div
          variants={modalBackdrop}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className="absolute inset-0 bg-[#2b1e3f]/65 backdrop-blur-md"
        />
        <motion.div
          variants={modalPanel}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="relative z-10 max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl border border-white/80 bg-[#fffdf9] p-3 shadow-2xl"
        >
          <div className="mb-2 flex items-center justify-between gap-4 px-2">
            <p className="truncate text-sm font-semibold text-[#241b35]">{name}</p>
            <div className="flex items-center gap-2">
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-200"
              >
                Open <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#5c4f70] hover:bg-violet-100 hover:text-[#241b35]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <img
            src={url}
            alt={name}
            className="max-h-[75vh] w-auto rounded-xl object-contain"
          />
        </motion.div>
      </div>
    )}
  </AnimatePresence>
);

// ── Shared Hook to Sync Comments & Review History for One Reflection ─────────
function useReflectionDetails(reflectionId: string | null) {
  const { isPreviewMode, reflectionComments, reflectionHistory } = useApp();
  const [liveComments, setLiveComments] = useState<ReflectionComment[]>([]);
  const [liveHistory, setLiveHistory] = useState<ReflectionReviewHistory[]>([]);

  useEffect(() => {
    if (!reflectionId) {
      setLiveComments([]);
      setLiveHistory([]);
      return;
    }
    if (!isFirebaseConfigured || isPreviewMode) return;

    const u1 = subscribeReflectionCommentsForId(reflectionId, setLiveComments);
    const u2 = subscribeReflectionHistoryForId(reflectionId, setLiveHistory);
    return () => {
      u1();
      u2();
    };
  }, [reflectionId, isPreviewMode]);

  if (!reflectionId) return { comments: [], history: [] };
  if (!isFirebaseConfigured || isPreviewMode) {
    return {
      comments: reflectionComments.filter((c) => c.reflectionId === reflectionId),
      history: reflectionHistory.filter((h) => h.reflectionId === reflectionId),
    };
  }
  return { comments: liveComments, history: liveHistory };
}

// ── TEAM MEMBER DAILY REFLECTION VIEW ────────────────────────────────────────
const MemberReflectionsView: React.FC = () => {
  const {
    currentUser,
    reflections,
    reflectionAttachments,
    submitReflection,
    uploadReflectionAttachment,
    removeReflectionAttachment,
  } = useApp();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Draft / Edit state
  const [editingReflection, setEditingReflection] = useState<DailyReflection | null>(null);
  const [draftId, setDraftId] = useState<string>(() => `refl_${Date.now()}`);
  const [reflectionDate, setReflectionDate] = useState<string>(todayKey());
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [existingAttachmentIds, setExistingAttachmentIds] = useState<string[]>([]);
  const [pendingUploads, setPendingUploads] = useState<PendingUploadItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Viewing submitted reflection detail
  const [selectedReflection, setSelectedReflection] = useState<DailyReflection | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);

  const myReflections = useMemo(
    () =>
      reflections
        .filter((r) => r.userId === currentUser?.uid)
        .sort(
          (a, b) =>
            (b.reflectionDate || '').localeCompare(a.reflectionDate || '') ||
            b.submittedAt.localeCompare(a.submittedAt)
        ),
    [reflections, currentUser]
  );

  // Keep selectedReflection synced with live Firestore updates (status, comments, verifiedAt!)
  const liveSelected = useMemo(
    () =>
      selectedReflection
        ? myReflections.find((r) => r.reflectionId === selectedReflection.reflectionId) ||
          selectedReflection
        : null,
    [myReflections, selectedReflection]
  );

  const { comments: selectedComments, history: selectedHistory } = useReflectionDetails(
    liveSelected?.reflectionId || null
  );

  const resetForm = () => {
    setEditingReflection(null);
    setDraftId(`refl_${Date.now()}`);
    setReflectionDate(todayKey());
    setTitle('');
    setDescription('');
    setExistingAttachmentIds([]);
    setPendingUploads((prev) => {
      prev.forEach((p) => p.previewUrl && URL.revokeObjectURL(p.previewUrl));
      return [];
    });
  };

  const startEditing = (r: DailyReflection) => {
    setEditingReflection(r);
    setDraftId(r.reflectionId);
    setReflectionDate(r.reflectionDate);
    setTitle(r.title);
    setDescription(r.description);
    setExistingAttachmentIds(r.attachmentIds || []);
    setPendingUploads([]);
    setSelectedReflection(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const processFiles = async (files: File[]) => {
    for (const file of files) {
      const validationError = validateReflectionFile(file);
      if (validationError) {
        showToast('Invalid file', 'error', validationError);
        continue;
      }

      const localId = `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
      const item: PendingUploadItem = {
        localId,
        file,
        previewUrl,
        progress: 0,
        status: 'uploading',
      };

      setPendingUploads((prev) => [...prev, item]);
      await runSingleUpload(item);
    }
  };

  const runSingleUpload = async (item: PendingUploadItem) => {
    setPendingUploads((prev) =>
      prev.map((p) =>
        p.localId === item.localId ? { ...p, status: 'uploading', progress: 5, error: undefined } : p
      )
    );
    try {
      const meta = await uploadReflectionAttachment(item.file, draftId, (pct) => {
        setPendingUploads((prev) =>
          prev.map((p) => (p.localId === item.localId ? { ...p, progress: pct } : p))
        );
      });
      setPendingUploads((prev) =>
        prev.map((p) =>
          p.localId === item.localId
            ? { ...p, status: 'uploaded', progress: 100, uploadedMeta: meta }
            : p
        )
      );
      showToast('Uploaded to Cloudinary', 'success', item.file.name);
    } catch (err) {
      setPendingUploads((prev) =>
        prev.map((p) =>
          p.localId === item.localId
            ? { ...p, status: 'error', error: (err as Error).message || 'Upload failed.' }
            : p
        )
      );
      showToast('Upload failed', 'error', (err as Error).message);
    }
  };

  const handleRemovePending = async (item: PendingUploadItem) => {
    if (item.uploadedMeta) {
      await removeReflectionAttachment(item.uploadedMeta.attachmentId).catch(() => {});
    }
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setPendingUploads((prev) => prev.filter((p) => p.localId !== item.localId));
  };

  const handleRemoveExistingAttachment = async (attId: string) => {
    setExistingAttachmentIds((prev) => prev.filter((id) => id !== attId));
    await removeReflectionAttachment(attId).catch(() => {});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      showToast('Missing fields', 'error', 'Please fill in both Title and Description.');
      return;
    }
    if (pendingUploads.some((p) => p.status === 'uploading')) {
      showToast('Please wait', 'warning', 'Files are still uploading to Cloudinary.');
      return;
    }
    if (pendingUploads.some((p) => p.status === 'error')) {
      showToast('Resolve failed uploads', 'warning', 'Retry or remove failed attachments before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const uploadedIds = pendingUploads
        .filter((p) => p.status === 'uploaded' && p.uploadedMeta)
        .map((p) => p.uploadedMeta!.attachmentId);
      const attachmentIds = Array.from(new Set([...existingAttachmentIds, ...uploadedIds]));

      await submitReflection({
        reflectionId: draftId,
        reflectionDate,
        title: title.trim(),
        description: description.trim(),
        attachmentIds,
        isEdit: !!editingReflection,
        previousStatus: editingReflection?.status || null,
      });

      resetForm();
    } catch (err) {
      showToast('Submission failed', 'error', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const existingAttachmentsForEdit = useMemo(
    () => reflectionAttachments.filter((a) => existingAttachmentIds.includes(a.attachmentId)),
    [reflectionAttachments, existingAttachmentIds]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">
          Daily Reflection
        </h1>
        <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
          Share your daily progress, upload screenshots or documents via Cloudinary, and receive live verification & feedback from the Admin.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Submission / Edit Form */}
        <form onSubmit={handleSubmit} className="gradient-border-card space-y-4 p-5 sm:p-6 xl:col-span-5">
          <div className="flex items-center justify-between border-b border-amber-200/65 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                <BookOpen className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#241b35]">
                  {editingReflection ? 'Edit & Resubmit Reflection' : 'New Daily Reflection'}
                </h2>
                <p className="text-[11px] text-[#6d5f80]">
                  {editingReflection
                    ? 'Updates the original record and resets status to Pending Review.'
                    : 'Status starts as Pending Review until Admin verifies.'}
                </p>
              </div>
            </div>
            {editingReflection && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-800 hover:bg-violet-200"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3f3354]">
              Date <span className="text-rose-600">*</span>
            </label>
            <input
              type="date"
              value={reflectionDate}
              onChange={(e) => setReflectionDate(e.target.value)}
              className="glass-input"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3f3354]">
              Reflection Title <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Built auth flow & tested real-time Firestore sync"
              className="glass-input"
              maxLength={180}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#3f3354]">
              Description <span className="text-rose-600">*</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={6}
              placeholder="Explain your daily activities, work completed, learnings, challenges, and updates..."
              className="glass-input resize-y"
              required
            />
          </div>

          {/* Dedicated Cloudinary Drag & Drop Upload Area */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-[#3f3354]">
                Attachments (Optional)
              </label>
              <span className="text-[10.5px] font-medium text-[#6d5f80]">
                Cloudinary · Max 10 MB/file
              </span>
            </div>

            {!isCloudinaryConfigured && (
              <div className="mb-2.5 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  Cloudinary credentials are not configured yet. Set{' '}
                  <code className="rounded bg-amber-200/60 px-1 font-mono">VITE_CLOUDINARY_CLOUD_NAME</code>{' '}
                  and backend secrets (<code className="rounded bg-amber-200/60 px-1 font-mono">CLOUDINARY_API_KEY</code>,{' '}
                  <code className="rounded bg-amber-200/60 px-1 font-mono">CLOUDINARY_API_SECRET</code>) to enable live signed uploads.
                </span>
              </div>
            )}

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const files = Array.from(e.dataTransfer.files || []);
                if (files.length) processFiles(files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition ${
                dragging
                  ? 'border-violet-500 bg-violet-100/80'
                  : 'border-violet-300/80 bg-white/75 hover:border-amber-400 hover:bg-violet-50/70'
              }`}
            >
              <UploadCloud className="mx-auto h-8 w-8 text-violet-600" />
              <p className="mt-2 text-xs font-semibold text-[#241b35]">
                Drag & drop files here, or <span className="text-violet-700 underline">browse</span>
              </p>
              <p className="mt-1 text-[11px] text-[#6d5f80]">
                JPG, JPEG, PNG, WEBP, screenshots, PDF, TXT, DOCX, PPTX, ZIP
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.txt,.md,.csv,.json,.doc,.docx,.pptx,.zip"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length) processFiles(files);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Existing saved attachments (when editing) */}
            {existingAttachmentsForEdit.length > 0 && (
              <div className="mt-3 space-y-2">
                <p className="text-[11px] font-semibold text-[#5c4f70]">Already Attached:</p>
                {existingAttachmentsForEdit.map((att) => (
                  <div
                    key={att.attachmentId}
                    className="glass-subtle flex items-center justify-between gap-2 p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {att.resourceType === 'image' ? (
                        <img
                          src={att.secureUrl}
                          alt={att.originalFileName}
                          className="h-9 w-9 rounded-lg object-cover ring-1 ring-violet-200"
                        />
                      ) : (
                        <FileText className="h-5 w-5 shrink-0 text-violet-600" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#241b35]">
                          {att.originalFileName}
                        </p>
                        <p className="text-[10px] text-[#6d5f80]">{formatFileSize(att.fileSize)}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveExistingAttachment(att.attachmentId)}
                      className="rounded-lg p-1 text-rose-600 hover:bg-rose-100"
                      title="Remove attachment"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Pending / Uploading / Failed Upload Queue */}
            {pendingUploads.length > 0 && (
              <div className="mt-3 space-y-2">
                {pendingUploads.map((item) => (
                  <div key={item.localId} className="glass-subtle space-y-1.5 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="h-9 w-9 rounded-lg object-cover ring-1 ring-violet-200"
                          />
                        ) : (
                          <FileText className="h-5 w-5 shrink-0 text-violet-600" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#241b35]">
                            {item.file.name}
                          </p>
                          <p className="text-[10px] text-[#6d5f80]">
                            {formatFileSize(item.file.size)} ·{' '}
                            {item.status === 'uploaded' && (
                              <span className="font-semibold text-emerald-700">Uploaded</span>
                            )}
                            {item.status === 'uploading' && (
                              <span className="font-semibold text-violet-700">
                                Uploading {item.progress}%
                              </span>
                            )}
                            {item.status === 'error' && (
                              <span className="font-semibold text-rose-700">Failed</span>
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {item.status === 'error' && (
                          <button
                            type="button"
                            onClick={() => runSingleUpload(item)}
                            className="rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-semibold text-amber-800 hover:bg-amber-200"
                            title="Retry upload"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePending(item)}
                          className="rounded-lg p-1 text-rose-600 hover:bg-rose-100"
                          title="Remove"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {item.status === 'uploading' && (
                      <div className="h-1.5 overflow-hidden rounded-full bg-violet-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-600 to-amber-500 transition-all"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    )}
                    {item.error && <p className="text-[10.5px] text-rose-700">{item.error}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {editingReflection ? 'Resubmitting...' : 'Submitting...'}
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                {editingReflection ? 'Save & Resubmit Reflection' : 'Submit Daily Reflection'}
              </>
            )}
          </button>
        </form>

        {/* Member Submitted Reflections List */}
        <div className="space-y-4 xl:col-span-7">
          <div className="glass-panel flex items-center justify-between p-4">
            <h2 className="text-sm font-bold text-[#241b35]">
              My Submitted Reflections ({myReflections.length})
            </h2>
            <span className="text-xs text-[#6d5f80]">Click any reflection to view feedback & status</span>
          </div>

          {myReflections.length === 0 ? (
            <div className="glass-panel flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="empty-state-glow flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-200 bg-violet-50">
                <BookOpen className="h-7 w-7 text-violet-600" />
              </div>
              <p className="mt-3 text-sm font-bold text-[#241b35]">No reflections submitted yet</p>
              <p className="mt-1 max-w-sm text-xs text-[#6d5f80]">
                Fill out the form on the left to submit your first daily reflection. You'll see the Admin's verification status and comments here in real time.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {myReflections.map((r) => {
                const count = reflectionAttachments.filter(
                  (a) => a.reflectionId === r.reflectionId
                ).length;
                return (
                  <motion.div
                    key={r.reflectionId}
                    whileHover={{ y: -2 }}
                    onClick={() => setSelectedReflection(r)}
                    className="glass-panel-hover cursor-pointer p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-violet-700">
                          {formatShortDate(r.reflectionDate)}
                        </p>
                        <h3 className="mt-0.5 text-sm font-bold text-[#241b35]">{r.title}</h3>
                      </div>
                      <ReflectionStatusBadge status={r.status} />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#4a3f5e]">
                      {r.description}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/55 pt-2.5 text-[11px] text-[#6d5f80]">
                      <div className="flex items-center gap-3">
                        <span>Submitted: {formatDateTime(r.submittedAt)}</span>
                        {count > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-violet-700">
                            <Paperclip className="h-3.5 w-3.5" /> {count}
                          </span>
                        )}
                      </div>
                      {r.status === 'Verified' && r.verifiedAt && (
                        <span className="font-semibold text-emerald-700">
                          Reviewed {formatDateTime(r.verifiedAt)}
                        </span>
                      )}
                      {r.status === 'Changes Requested' && (
                        <span className="font-semibold text-rose-700">Action needed · Edit & resubmit</span>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Member Reflection Detail Drawer Modal */}
      <AnimatePresence>
        {liveSelected && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5">
            <motion.div
              variants={modalBackdrop}
              initial="hidden"
              animate="visible"
              exit="exit"
              onClick={() => setSelectedReflection(null)}
              className="absolute inset-0 bg-[#3a264d]/35 backdrop-blur-sm"
            />
            <motion.div
              variants={modalPanel}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="gradient-border-card relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-200/65 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ReflectionStatusBadge status={liveSelected.status} />
                    <span className="text-xs font-semibold text-violet-700">
                      {formatShortDate(liveSelected.reflectionDate)}
                    </span>
                  </div>
                  <h2 className="mt-1.5 font-display text-lg font-bold text-[#241b35]">
                    {liveSelected.title}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#6d5f80]">
                    Submitted: {formatDateTime(liveSelected.submittedAt)}
                    {liveSelected.verifiedAt &&
                      ` · Verified by ${liveSelected.verifiedByName || 'Admin'} on ${formatDateTime(liveSelected.verifiedAt)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {liveSelected.status !== 'Verified' && (
                    <button
                      onClick={() => startEditing(liveSelected)}
                      className="btn-secondary !py-1.5 text-xs"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {liveSelected.status === 'Changes Requested' ? 'Edit & Resubmit' : 'Edit'}
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedReflection(null)}
                    className="rounded-xl p-2 text-[#5c4f70] hover:bg-violet-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="space-y-5 overflow-y-auto p-5">
                <div className="glass-subtle whitespace-pre-wrap p-4 text-sm leading-relaxed text-[#241b35]">
                  {liveSelected.description}
                </div>

                {/* Uploaded Attachments */}
                <div>
                  <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5c4f70]">
                    <Paperclip className="h-3.5 w-3.5" /> Attachments
                  </h3>
                  {reflectionAttachments.filter((a) => a.reflectionId === liveSelected.reflectionId)
                    .length === 0 ? (
                    <p className="text-xs text-[#6d5f80]">No attachments uploaded.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {reflectionAttachments
                        .filter((a) => a.reflectionId === liveSelected.reflectionId)
                        .map((att) => (
                          <div key={att.attachmentId} className="glass-subtle flex items-center justify-between gap-2 p-2.5">
                            <div className="flex min-w-0 items-center gap-2.5">
                              {att.resourceType === 'image' ? (
                                <button
                                  onClick={() =>
                                    setLightbox({ url: att.secureUrl, name: att.originalFileName })
                                  }
                                  className="shrink-0 overflow-hidden rounded-lg ring-1 ring-violet-200"
                                >
                                  <img
                                    src={att.secureUrl}
                                    alt={att.originalFileName}
                                    className="h-11 w-11 object-cover"
                                  />
                                </button>
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                                  <FileText className="h-5 w-5" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[#241b35]">
                                  {att.originalFileName}
                                </p>
                                <p className="text-[10px] text-[#6d5f80]">
                                  {formatFileSize(att.fileSize)}
                                </p>
                              </div>
                            </div>
                            <a
                              href={att.secureUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 rounded-lg bg-violet-100 px-2.5 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-200"
                            >
                              Open
                            </a>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                {/* Admin Comments */}
                <div>
                  <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5c4f70]">
                    <MessageSquare className="h-3.5 w-3.5" /> Admin Comments ({selectedComments.length})
                  </h3>
                  {selectedComments.length === 0 ? (
                    <p className="glass-subtle p-3 text-xs text-[#6d5f80]">
                      No admin comments yet. Feedback will appear here live.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedComments.map((c) => (
                        <div key={c.commentId} className="glass-subtle p-3">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-violet-800">{c.authorName} (Admin)</span>
                            <span className="text-[#6d5f80]">{formatDateTime(c.createdAt)}</span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-xs text-[#241b35]">
                            {c.commentText}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Review History */}
                <div>
                  <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5c4f70]">
                    <History className="h-3.5 w-3.5" /> Review History
                  </h3>
                  <div className="space-y-1.5">
                    {selectedHistory.map((h) => (
                      <div key={h.historyId} className="glass-subtle flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                        <span className="text-[#241b35]">
                          <strong>{h.reviewerName}</strong>:{' '}
                          {h.previousStatus ? `${h.previousStatus} → ` : ''}
                          <strong>{h.newStatus}</strong>
                          {h.comment ? ` — ${h.comment}` : ''}
                        </span>
                        <span className="text-[10.5px] text-[#6d5f80]">
                          {formatDateTime(h.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ImagePreviewModal
        url={lightbox?.url || null}
        name={lightbox?.name || ''}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
};

// ── ADMIN DAILY REFLECTIONS REVIEW & VERIFICATION VIEW ───────────────────────
const AdminReflectionsView: React.FC = () => {
  const {
    users,
    reflections,
    reflectionAttachments,
    verifyReflection,
    requestReflectionChanges,
    addReflectionComment,
  } = useApp();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReflectionStatus>('ALL');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; name: string } | null>(null);

  const userMap = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);
  const teamMembers = useMemo(() => users.filter((u) => u.role === 'TEAM_MEMBER'), [users]);

  const filtered = useMemo(() => {
    return reflections
      .filter((r) => (memberFilter === 'ALL' ? true : r.userId === memberFilter))
      .filter((r) => (dateFilter ? r.reflectionDate === dateFilter : true))
      .filter((r) => (statusFilter === 'ALL' ? true : r.status === statusFilter))
      .filter((r) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.displayName.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          (b.reflectionDate || '').localeCompare(a.reflectionDate || '') ||
          b.submittedAt.localeCompare(a.submittedAt)
      );
  }, [reflections, memberFilter, dateFilter, statusFilter, search]);

  const activeReflection = useMemo(
    () => (selectedId ? reflections.find((r) => r.reflectionId === selectedId) || null : null),
    [selectedId, reflections]
  );

  const { comments, history } = useReflectionDetails(activeReflection?.reflectionId || null);

  const stats = useMemo(
    () => ({
      total: reflections.length,
      pending: reflections.filter((r) => r.status === 'Pending Review').length,
      verified: reflections.filter((r) => r.status === 'Verified').length,
      changes: reflections.filter((r) => r.status === 'Changes Requested').length,
    }),
    [reflections]
  );

  const handleVerify = async () => {
    if (!activeReflection) return;
    setActionBusy(true);
    try {
      await verifyReflection(activeReflection, commentInput.trim() || undefined);
      setCommentInput('');
    } catch (err) {
      showToast('Verification failed', 'error', (err as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRequestChanges = async () => {
    if (!activeReflection) return;
    if (!commentInput.trim()) {
      showToast('Comment required', 'error', 'Enter feedback explaining what needs correction first.');
      return;
    }
    setActionBusy(true);
    try {
      await requestReflectionChanges(activeReflection, commentInput.trim());
      setCommentInput('');
    } catch (err) {
      showToast('Request failed', 'error', (err as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddComment = async () => {
    if (!activeReflection || !commentInput.trim()) return;
    setActionBusy(true);
    try {
      await addReflectionComment(activeReflection, commentInput.trim());
      setCommentInput('');
    } catch (err) {
      showToast('Comment failed', 'error', (err as Error).message);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-[#241b35] sm:text-2xl">
          Daily Reflections Review
        </h1>
        <p className="mt-0.5 text-xs text-[#6d5f80] sm:text-sm">
          Review team submissions, preview Cloudinary attachments, add official comments, request changes, and verify in real time.
        </p>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Total Submissions', val: stats.total, cls: 'text-[#241b35]' },
          { label: 'Pending Review', val: stats.pending, cls: 'text-amber-700' },
          { label: 'Verified', val: stats.verified, cls: 'text-emerald-700' },
          { label: 'Changes Requested', val: stats.changes, cls: 'text-rose-700' },
        ].map((s) => (
          <div key={s.label} className="glass-panel p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6d5f80]">
              {s.label}
            </p>
            <p className={`mt-1 font-display text-2xl font-bold ${s.cls}`}>{s.val}</p>
          </div>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="glass-panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6d5f80]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, description, member..."
            className="glass-input !py-2 pl-9 text-xs"
          />
        </div>
        <select
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value)}
          className="glass-select text-xs"
        >
          <option value="ALL">All Team Members</option>
          {teamMembers.map((u) => (
            <option key={u.uid} value={u.uid}>
              {u.displayName}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="glass-input !py-2 text-xs"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ReflectionStatus)}
          className="glass-select text-xs"
        >
          <option value="ALL">All Statuses</option>
          <option value="Pending Review">Pending Review</option>
          <option value="Verified">Verified</option>
          <option value="Changes Requested">Changes Requested</option>
        </select>
      </div>

      {/* Split List + Review Panel */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-5">
          {filtered.length === 0 ? (
            <div className="glass-panel flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="empty-state-glow flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-200 bg-violet-50">
                <BookOpen className="h-7 w-7 text-violet-600" />
              </div>
              <p className="mt-3 text-sm font-bold text-[#241b35]">No reflections found</p>
              <p className="mt-1 text-xs text-[#6d5f80]">
                {reflections.length === 0
                  ? 'Submitted reflections from Divanishree, Sivasankari, and Sujin will appear here immediately.'
                  : 'Try adjusting your search or filter selections.'}
              </p>
            </div>
          ) : (
            filtered.map((r) => {
              const attCount = reflectionAttachments.filter(
                (a) => a.reflectionId === r.reflectionId
              ).length;
              const isSelected = activeReflection?.reflectionId === r.reflectionId;
              return (
                <button
                  key={r.reflectionId}
                  onClick={() => setSelectedId(r.reflectionId)}
                  className={`w-full rounded-2xl border p-4 text-left backdrop-blur-xl transition ${
                    isSelected
                      ? 'border-violet-500 bg-[#fffdf9] shadow-[0_12px_30px_-10px_rgba(124,58,237,0.3)] ring-1 ring-violet-400/50'
                      : 'border-white/80 bg-[#fffdf9]/90 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar user={userMap.get(r.userId)} size="sm" />
                      <div>
                        <p className="text-xs font-bold text-[#241b35]">{r.displayName}</p>
                        <p className="inline-flex items-center gap-1 text-[10.5px] text-violet-700">
                          <Calendar className="h-3 w-3" /> {formatShortDate(r.reflectionDate)}
                        </p>
                      </div>
                    </div>
                    <ReflectionStatusBadge status={r.status} />
                  </div>
                  <h3 className="mt-2.5 truncate text-sm font-bold text-[#241b35]">{r.title}</h3>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#6d5f80]">
                    <span>Submitted {formatDateTime(r.submittedAt)}</span>
                    {attCount > 0 && (
                      <span className="inline-flex items-center gap-1 font-semibold text-violet-700">
                        <Paperclip className="h-3.5 w-3.5" /> {attCount}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Complete Reflection Details & Admin Review Actions */}
        <div className="xl:col-span-7">
          {!activeReflection ? (
            <div className="glass-panel flex min-h-[340px] flex-col items-center justify-center p-8 text-center">
              <ImageIcon className="h-10 w-10 text-violet-400" />
              <p className="mt-3 text-sm font-bold text-[#241b35]">Select a reflection to review</p>
              <p className="mt-1 max-w-sm text-xs text-[#6d5f80]">
                Open any team member submission on the left to inspect its full description, view uploaded attachments, add comments, verify, or request changes.
              </p>
            </div>
          ) : (
            <div className="gradient-border-card space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-200/65 pb-4">
                <div className="flex items-center gap-3">
                  <UserAvatar user={userMap.get(activeReflection.userId)} size="md" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#241b35]">
                      {activeReflection.title}
                    </h2>
                    <p className="text-xs text-[#6d5f80]">
                      By <strong>{activeReflection.displayName}</strong> · Reflection Date:{' '}
                      {formatShortDate(activeReflection.reflectionDate)}
                    </p>
                    <p className="text-[11px] text-[#6d5f80]">
                      Submitted: {formatDateTime(activeReflection.submittedAt)}
                      {activeReflection.verifiedAt &&
                        ` · Verified: ${formatDateTime(activeReflection.verifiedAt)}`}
                    </p>
                  </div>
                </div>
                <ReflectionStatusBadge status={activeReflection.status} />
              </div>

              {/* Full Description */}
              <div className="glass-subtle whitespace-pre-wrap p-4 text-sm leading-relaxed text-[#241b35]">
                {activeReflection.description}
              </div>

              {/* Attachments */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5c4f70]">
                  <Paperclip className="h-3.5 w-3.5" /> Uploaded Attachments
                </h3>
                {reflectionAttachments.filter((a) => a.reflectionId === activeReflection.reflectionId)
                  .length === 0 ? (
                  <p className="text-xs text-[#6d5f80]">No attachments uploaded with this reflection.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {reflectionAttachments
                      .filter((a) => a.reflectionId === activeReflection.reflectionId)
                      .map((att) => (
                        <div key={att.attachmentId} className="glass-subtle flex items-center justify-between gap-2 p-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            {att.resourceType === 'image' ? (
                              <button
                                onClick={() =>
                                  setLightbox({ url: att.secureUrl, name: att.originalFileName })
                                }
                                className="shrink-0 overflow-hidden rounded-lg ring-1 ring-violet-200"
                              >
                                <img
                                  src={att.secureUrl}
                                  alt={att.originalFileName}
                                  className="h-12 w-12 object-cover"
                                />
                              </button>
                            ) : (
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                                <FileText className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#241b35]">
                                {att.originalFileName}
                              </p>
                              <p className="text-[10px] text-[#6d5f80]">
                                {formatFileSize(att.fileSize)}
                              </p>
                            </div>
                          </div>
                          <a
                            href={att.secureUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 rounded-lg bg-violet-100 px-2.5 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-200"
                          >
                            View
                          </a>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Admin Action Panel: Verify / Comment / Request Changes */}
              <div className="space-y-3 rounded-2xl border border-violet-200 bg-violet-50/75 p-4">
                <label className="block text-xs font-bold text-[#241b35]">
                  Admin Feedback / Review Comment
                </label>
                <textarea
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  rows={3}
                  placeholder="Write feedback, suggestions, corrections, or approval notes..."
                  className="glass-input resize-none"
                />
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleVerify}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow transition hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Verify
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleAddComment}
                    className="btn-secondary !py-2 text-xs"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Submit Comment
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleRequestChanges}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow transition hover:bg-rose-500 disabled:opacity-50"
                  >
                    <AlertCircle className="h-4 w-4" />
                    Request Changes
                  </button>
                </div>
              </div>

              {/* Comments Thread */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5c4f70]">
                  <MessageSquare className="h-3.5 w-3.5" /> Comment History ({comments.length})
                </h3>
                {comments.length === 0 ? (
                  <p className="text-xs text-[#6d5f80]">No comments posted yet.</p>
                ) : (
                  <div className="space-y-2">
                    {comments.map((c) => (
                      <div key={c.commentId} className="glass-subtle p-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-violet-800">{c.authorName} (Admin)</span>
                          <span className="text-[#6d5f80]">{formatDateTime(c.createdAt)}</span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-xs text-[#241b35]">
                          {c.commentText}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Review History */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5c4f70]">
                  <Clock className="h-3.5 w-3.5" /> Review History
                </h3>
                <div className="space-y-1.5">
                  {history.map((h) => (
                    <div
                      key={h.historyId}
                      className="glass-subtle flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="text-[#241b35]">
                        <strong>{h.reviewerName}</strong>:{' '}
                        {h.previousStatus ? `${h.previousStatus} → ` : ''}
                        <strong>{h.newStatus}</strong>
                        {h.comment ? ` — ${h.comment}` : ''}
                      </span>
                      <span className="text-[10.5px] text-[#6d5f80]">
                        {formatDateTime(h.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ImagePreviewModal
        url={lightbox?.url || null}
        name={lightbox?.name || ''}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
};
