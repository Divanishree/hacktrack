import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (title: string, type?: ToastType, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (title: string, type: ToastType = 'info', description?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, type, description }]);
      setTimeout(() => dismiss(id), 4200);
    },
    [dismiss]
  );

  const iconFor = (type: ToastType) => {
    if (type === 'success') return <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />;
    if (type === 'error') return <AlertCircle className="h-5 w-5 text-rose-400 shrink-0" />;
    if (type === 'warning') return <AlertCircle className="h-5 w-5 text-amber-400 shrink-0" />;
    return <Info className="h-5 w-5 text-violet-600 shrink-0" />;
  };

  const borderFor = (type: ToastType) => {
    if (type === 'success') return 'border-emerald-400/30 bg-emerald-50/95';
    if (type === 'error') return 'border-rose-400/35 bg-rose-50/95';
    if (type === 'warning') return 'border-amber-400/35 bg-amber-50/95';
    return 'border-amber-200/35 bg-violet-50/95';
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:bottom-6 sm:right-6"
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.95 }}
              transition={{ duration: 0.22 }}
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-xl ${borderFor(t.type)}`}
            >
              {iconFor(t.type)}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#241b35]">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-xs text-[#4a3f5e]">{t.description}</p>
                )}
              </div>
              <button
                onClick={() => dismiss(t.id)}
                className="rounded-lg p-1 text-[#6d5f80] transition hover:bg-violet-100/75 hover:text-[#241b35]"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
