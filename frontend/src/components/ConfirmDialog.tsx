'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Ticket, X } from 'lucide-react';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'Step onto the ride',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-plum/80 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onCancel}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            className="w-[min(94vw,460px)] overflow-hidden rounded-ticket border border-edge bg-plum2 shadow-2xl"
            initial={{ scale: 0.92, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-edge bg-plum3/50 px-5 py-3">
              <div className="flex items-center gap-2 text-gold">
                <Ticket className="h-5 w-5" aria-hidden />
                <h3 className="display text-lg text-ink">{title}</h3>
              </div>
              <button onClick={onCancel} aria-label="Close" className="text-faint hover:text-ink">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="px-5 py-5">
              <p className="text-sm leading-relaxed text-muted">{body}</p>
              <div className="mt-6 flex justify-end gap-3">
                <button
                  onClick={onCancel}
                  disabled={busy}
                  className="rounded-full border border-edge px-4 py-2 text-sm text-muted transition-colors hover:text-ink"
                >
                  Not yet
                </button>
                <button
                  onClick={onConfirm}
                  disabled={busy}
                  className="rounded-full bg-gold px-5 py-2 text-sm font-semibold text-plum transition-transform hover:scale-[1.03] disabled:hover:scale-100"
                >
                  {busy ? 'Working...' : confirmLabel}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
