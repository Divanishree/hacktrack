import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Clock,
  FileText,
  History,
  Paperclip,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  TaskCategory,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from '../types';
import { TASK_CATEGORIES } from '../utils/constants';
import { formatDateTime, formatFileSize, todayKey } from '../utils/dateUtils';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { modalBackdrop, modalPanel } from '../animations/variants';

interface TaskModalProps {
  open: boolean;
  onClose: () => void;
  editingTask?: TaskItem | null;
  defaultDueDate?: string;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  open,
  onClose,
  editingTask,
  defaultDueDate,
}) => {
  const { currentUser, users, createTask, updateTask, attachments, uploadAttachment, deleteAttachment } = useApp();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [category, setCategory] = useState<TaskCategory>('Frontend');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [status, setStatus] = useState<TaskStatus>('To Do');
  const [startDate, setStartDate] = useState(todayKey());
  const [dueDate, setDueDate] = useState(defaultDueDate || todayKey());
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [activeTab, setActiveTab] = useState<'details' | 'attachments' | 'history'>('details');

  useEffect(() => {
    if (!open) return;
    setActiveTab('details');
    setPendingFiles([]);
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setAssignedTo(editingTask.assignedTo);
      setCategory(editingTask.category);
      setPriority(editingTask.priority);
      setStatus(editingTask.status);
      setStartDate(editingTask.startDate);
      setDueDate(editingTask.dueDate);
    } else {
      setTitle('');
      setDescription('');
      setAssignedTo(currentUser?.uid || users[0]?.uid || '');
      setCategory('Frontend');
      setPriority('Medium');
      setStatus('To Do');
      setStartDate(todayKey());
      setDueDate(defaultDueDate || todayKey());
    }
  }, [open, editingTask, currentUser, users, defaultDueDate]);

  const taskAttachments = editingTask
    ? attachments.filter((a) => a.taskId === editingTask.taskId)
    : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('Task title is required', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editingTask) {
        await updateTask(
          editingTask.taskId,
          {
            title: title.trim(),
            description: description.trim(),
            assignedTo: currentUser?.role === 'ADMIN' ? assignedTo : editingTask.assignedTo,
            category,
            priority,
            status,
            startDate,
            dueDate,
          },
          'TASK_UPDATED',
          `Edited "${title.trim()}" (${priority}, ${status}, Due ${dueDate}).`
        );
      } else {
        const newId = await createTask({
          title: title.trim(),
          description: description.trim(),
          assignedTo,
          category,
          priority,
          status,
          startDate,
          dueDate,
        });
        for (const f of pendingFiles) {
          await uploadAttachment(f, newId, (p) => setUploadPct(p));
        }
        setUploadPct(null);
      }
      onClose();
    } catch (err) {
      showToast('Failed to save task', 'error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleImmediateUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (!editingTask) {
      setPendingFiles((prev) => [...prev, ...files]);
      e.target.value = '';
      return;
    }

    try {
      for (const f of files) {
        setUploadPct(5);
        await uploadAttachment(f, editingTask.taskId, (p) => setUploadPct(p));
      }
    } catch (err) {
      showToast('Upload failed', 'error', (err as Error).message);
    } finally {
      setUploadPct(null);
      e.target.value = '';
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5">
          <motion.div
            variants={modalBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={onClose}
            className="absolute inset-0 bg-[#3a264d]/30 backdrop-blur-sm"
          />
          <motion.div
            variants={modalPanel}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="gradient-border-card relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-amber-200/65 px-5 py-4 sm:px-6">
              <div>
                <h2 className="font-display text-lg font-bold text-[#241b35]">
                  {editingTask ? 'Edit Task & Details' : 'Create New Task'}
                </h2>
                <p className="text-xs text-[#6d5f80]">
                  {editingTask
                    ? 'Changes sync immediately across the team workspace.'
                    : 'Assign deliverables, set deadlines, and attach reference files.'}
                </p>
              </div>
              <button
                onClick={onClose}
                className="rounded-xl p-2 text-[#6d5f80] transition hover:bg-violet-100/75 hover:text-[#241b35]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Sub-tabs when editing */}
            {editingTask && (
              <div className="flex gap-1 border-b border-amber-200/65 px-5 pt-2 sm:px-6">
                {[
                  { id: 'details', label: 'Details', icon: FileText },
                  { id: 'attachments', label: `Attachments (${taskAttachments.length})`, icon: Paperclip },
                  { id: 'history', label: `History (${editingTask.history?.length || 0})`, icon: History },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setActiveTab(t.id as typeof activeTab)}
                      className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
                        active
                          ? 'border-sky-400 text-violet-700'
                          : 'border-transparent text-[#6d5f80] hover:text-[#3f3354]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Body */}
            <div className="overflow-y-auto px-5 py-5 sm:px-6">
              {activeTab === 'details' && (
                <form id="task-modal-form" onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
                      Task Title <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g., Implement real-time Firestore task listener"
                      className="glass-input"
                      maxLength={160}
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
                      Description
                    </label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={3}
                      placeholder="Scope, acceptance criteria, or notes..."
                      className="glass-input resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
                        Assigned Member
                      </label>
                      <select
                        value={assignedTo}
                        onChange={(e) => setAssignedTo(e.target.value)}
                        disabled={currentUser?.role !== 'ADMIN'}
                        className="glass-select w-full disabled:opacity-60"
                      >
                        {users.map((u) => (
                          <option key={u.uid} value={u.uid} className="bg-white">
                            {u.displayName} ({u.role === 'ADMIN' ? 'Admin' : 'Member'})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
                        Category
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as TaskCategory)}
                        className="glass-select w-full"
                      >
                        {TASK_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat} className="bg-white">
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
                        Priority
                      </label>
                      <select
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as TaskPriority)}
                        className="glass-select w-full"
                      >
                        <option value="High" className="bg-white">High</option>
                        <option value="Medium" className="bg-white">Medium</option>
                        <option value="Low" className="bg-white">Low</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
                        Status
                      </label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as TaskStatus)}
                        className="glass-select w-full"
                      >
                        <option value="To Do" className="bg-white">To Do</option>
                        <option value="In Progress" className="bg-white">In Progress</option>
                        <option value="Completed" className="bg-white">Completed</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="glass-input !px-3"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#4a3f5e]">
                        Deadline
                      </label>
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="glass-input !px-3"
                        required
                      />
                    </div>
                  </div>

                  {!editingTask && (
                    <div className="glass-subtle p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-[#4a3f5e]">
                          <Paperclip className="h-4 w-4 text-violet-600" />
                          <span>Optional Attachments (screenshots, PDFs, max 10 MB)</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="rounded-lg border border-amber-200/35 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-sky-500/20"
                        >
                          Add File
                        </button>
                      </div>
                      {pendingFiles.length > 0 && (
                        <ul className="mt-2.5 space-y-1.5">
                          {pendingFiles.map((f, i) => (
                            <li
                              key={`${f.name}-${i}`}
                              className="flex items-center justify-between rounded-lg bg-white/70 px-3 py-1.5 text-xs text-[#3f3354]"
                            >
                              <span className="truncate">{f.name} ({formatFileSize(f.size)})</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingFiles((prev) => prev.filter((_, idx) => idx !== i))
                                }
                                className="ml-2 text-[#6d5f80] hover:text-rose-700"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </form>
              )}

              {activeTab === 'attachments' && editingTask && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-amber-200/35 bg-sky-500/[0.06] p-4">
                    <div>
                      <p className="text-sm font-medium text-[#241b35]">Upload Screenshot or Document</p>
                      <p className="text-xs text-[#6d5f80]">PNG, JPG, WebP, PDF, TXT, DOCX, PPTX, ZIP · max 10 MB</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-primary !py-2 text-xs"
                    >
                      <Upload className="h-4 w-4" />
                      Upload File
                    </button>
                  </div>

                  {uploadPct !== null && (
                    <div className="glass-subtle p-3">
                      <div className="mb-1 flex justify-between text-xs text-amber-900">
                        <span>Uploading...</span>
                        <span>{uploadPct}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-violet-100/70">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-400 to-violet-500 transition-all"
                          style={{ width: `${uploadPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {taskAttachments.length === 0 ? (
                    <p className="py-8 text-center text-sm text-[#6d5f80]">
                      No attachments uploaded for this task yet.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {taskAttachments.map((att) => (
                        <div
                          key={att.attachmentId}
                          className="glass-subtle flex items-center justify-between gap-3 p-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {att.downloadUrl && att.fileType.startsWith('image/') ? (
                              <img
                                src={att.downloadUrl}
                                alt={att.fileName}
                                className="h-10 w-10 rounded-lg object-cover ring-1 ring-white/15"
                              />
                            ) : (
                              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-500/20 text-violet-700">
                                <FileText className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#241b35]">{att.fileName}</p>
                              <p className="text-xs text-[#6d5f80]">
                                {formatFileSize(att.fileSize)} · by {att.uploadedByName} ·{' '}
                                {formatDateTime(att.createdAt)}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {att.downloadUrl && (
                              <a
                                href={att.downloadUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg border border-amber-200/65 bg-white/5 px-2.5 py-1.5 text-xs text-amber-900 hover:bg-violet-100/75"
                              >
                                View
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteAttachment(att)}
                              className="rounded-lg p-1.5 text-[#6d5f80] hover:bg-rose-500/15 hover:text-rose-700"
                              aria-label="Remove attachment"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'history' && editingTask && (
                <div className="space-y-3">
                  {(!editingTask.history || editingTask.history.length === 0) ? (
                    <p className="py-8 text-center text-sm text-[#6d5f80]">
                      No task history entries recorded yet.
                    </p>
                  ) : (
                    editingTask.history
                      .slice()
                      .reverse()
                      .map((entry) => (
                        <div key={entry.id} className="glass-subtle flex items-start gap-3 p-3">
                          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
                          <div>
                            <p className="text-sm text-[#241b35]">
                              <span className="font-semibold text-[#241b35]">{entry.byName}</span>{' '}
                              <span className="text-[#4a3f5e]">{entry.action}</span>
                            </p>
                            <p className="mt-0.5 text-xs text-[#6d5f80]">
                              {formatDateTime(entry.timestamp)}
                            </p>
                          </div>
                        </div>
                      ))
                  )}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept="image/*,.pdf,.txt,.json,.docx,.pptx,.zip"
                onChange={handleImmediateUpload}
              />
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-amber-200/65 px-5 py-3.5 sm:px-6">
              <button type="button" onClick={onClose} className="btn-secondary">
                Cancel
              </button>
              {activeTab === 'details' && (
                <button
                  type="submit"
                  form="task-modal-form"
                  disabled={saving}
                  className="btn-primary"
                >
                  {saving ? 'Saving...' : editingTask ? 'Save Changes' : 'Create Task'}
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
