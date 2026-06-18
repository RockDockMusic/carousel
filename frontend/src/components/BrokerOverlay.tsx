'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Scale, ExternalLink, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { EXPLORER, LeaderDraft, SAT_BAR } from '@/lib/contract';

export interface BrokerPhase {
  active: boolean;
  status: string; // human status name
  hash?: string;
  draft: LeaderDraft | null;
  outcome?: 'sealed' | 'turned-away' | null;
}

const STAGE_COPY: Record<string, string> = {
  PENDING: 'Your ring is queued at the ticket booth.',
  PROPOSING: 'The broker steps up and reads the loop.',
  COMMITTING: 'Validators lock in their own reading of the ring.',
  REVEALING: 'Readings are revealed and compared.',
  ACCEPTED: 'Consensus reached on the loop.',
  FINALIZED: 'The ring is final on chain.',
  VALIDATORS_TIMEOUT: 'A validator stalled; the network is rotating and retrying.',
  LEADER_TIMEOUT: 'The broker stalled; a fresh broker is taking over.',
};

export function BrokerOverlay({ phase, onClose }: { phase: BrokerPhase; onClose: () => void }) {
  const draft = phase.draft;
  const sat = draft?.satisfaction;
  const settled = phase.outcome === 'sealed' || phase.outcome === 'turned-away';

  return (
    <AnimatePresence>
      {phase.active && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-plum/85 p-4 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Broker weighing the ring"
        >
          <motion.div
            className="w-[min(94vw,520px)] overflow-hidden rounded-ticket border border-edge bg-plum2 shadow-2xl"
            initial={{ scale: 0.9, y: 24 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.92, y: 16 }}
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          >
            <div className="flex flex-col items-center border-b border-edge bg-plum3/50 px-6 py-6 text-center">
              <div className={settled ? '' : 'weigh'}>
                <Scale className="h-10 w-10 text-gold" aria-hidden />
              </div>
              <h3 className="display mt-3 text-2xl text-ink">
                {phase.outcome === 'sealed'
                  ? 'The ring is sealed'
                  : phase.outcome === 'turned-away'
                    ? 'The broker turned the ring away'
                    : 'The broker is weighing the loop'}
              </h3>
              <p className="mt-1 text-sm text-muted">
                {STAGE_COPY[phase.status] ?? `Status: ${phase.status}`}
              </p>
            </div>

            <div className="px-6 py-5">
              {/* live satisfaction reading from the leader draft */}
              <div className="mb-4 flex items-center justify-between">
                <span className="mono text-xs uppercase tracking-[0.18em] text-faint">Loop fit</span>
                <div className="flex items-center gap-2">
                  {!settled && sat === undefined && (
                    <Loader2 className="h-4 w-4 animate-spin text-teal" aria-hidden />
                  )}
                  <span className="display text-3xl text-gold text-gold-glow tnum">
                    {sat === undefined ? '--' : sat}
                    <span className="text-base text-faint">/100</span>
                  </span>
                </div>
              </div>

              {sat !== undefined && (
                <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-plum3">
                  <motion.div
                    className="h-full rounded-full"
                    style={{
                      background:
                        sat >= SAT_BAR
                          ? 'linear-gradient(90deg, rgb(255,93,143), rgb(255,180,61))'
                          : 'linear-gradient(90deg, rgb(132,112,144), rgb(255,93,143))',
                    }}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, Math.max(0, sat))}%` }}
                    transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                  />
                  <div
                    className="relative -mt-2 h-2"
                    style={{ marginLeft: `${SAT_BAR}%` }}
                    aria-hidden
                  >
                    <span className="absolute -top-1 h-4 w-0.5 bg-teal" />
                  </div>
                </div>
              )}

              {/* per-leg notes stream in */}
              {draft && draft.notes.length > 0 && (
                <ul className="mb-2 space-y-2">
                  {draft.notes.map((note, i) => (
                    <motion.li
                      key={i}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.08 }}
                      className="flex gap-2 rounded-lg border border-edge bg-plum3/40 px-3 py-2 text-sm text-muted"
                    >
                      <span className="mono shrink-0 text-teal">leg {i + 1}</span>
                      <span className="leading-snug">{note}</span>
                    </motion.li>
                  ))}
                </ul>
              )}

              {!draft && !settled && (
                <p className="text-center text-sm text-faint">
                  Waiting for the broker to post its first reading...
                </p>
              )}

              {settled && (
                <div className="mt-2 flex items-center justify-center gap-2 text-sm">
                  {phase.outcome === 'sealed' ? (
                    <span className="inline-flex items-center gap-2 text-gold">
                      <CheckCircle2 className="h-5 w-5" aria-hidden /> Every ticket in the loop is now MATCHED.
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-pink">
                      <XCircle className="h-5 w-5" aria-hidden /> Below the bar of {SAT_BAR}. Tickets stay OPEN.
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-edge px-6 py-3">
              {phase.hash ? (
                <a
                  href={`${EXPLORER}/tx/${phase.hash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mono inline-flex items-center gap-1.5 text-xs text-teal transition-colors hover:text-ink"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden /> View on explorer
                </a>
              ) : (
                <span />
              )}
              <button
                onClick={onClose}
                disabled={!settled}
                className="rounded-full border border-edge px-4 py-1.5 text-xs text-muted transition-colors hover:text-ink disabled:opacity-40"
              >
                {settled ? 'Close' : 'Please wait...'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
