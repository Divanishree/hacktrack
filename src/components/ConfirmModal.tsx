import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import { modalBackdrop, modalPanel } from '../animations/variants';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
  danger = true,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <motion.div
            variants={modalBackdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={onCancel}
            className="absolute inset-0 bg-[#3a264d]/30 backdrop-blur-sm"
          />
          <motion.div
            variants={modalPanel}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="gradient-border-card relative z-10 w-full max-w-md p-6"
          >
            <button
              onClick={onCancel}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6d5f80] hover:bg-violet-100/75 hover:text-[#241b35]"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                  danger
                    ? 'border-rose-400/35 bg-rose-500/15 text-rose-700'
                    : 'border-amber-200/40 bg-amber-400/20 text-violet-700'
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-[#241b35]">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4a3f5e]">{description}</p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button onClick={onCancel} className="btn-secondary">
                Cancel
              </button>
              <button
                onClick={onConfirm}
                className={danger ? 'btn-danger' : 'btn-primary'}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
