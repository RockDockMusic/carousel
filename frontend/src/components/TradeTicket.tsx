'use client';

import { motion } from 'framer-motion';
import { ArrowDown, Check, Plus } from 'lucide-react';
import { Post, shortAddr } from '@/lib/contract';

interface TradeTicketProps {
  post: Post;
  index?: number;
  selected?: boolean;
  selectable?: boolean;
  position?: number; // ring order badge, 1-based
  onToggle?: (id: string) => void;
}

export function TradeTicket({
  post,
  index = 0,
  selected = false,
  selectable = false,
  position,
  onToggle,
}: TradeTicketProps) {
  const matched = post.status === 'MATCHED';
  const clickable = selectable && !matched;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16, rotate: -1 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.4), type: 'spring', stiffness: 240, damping: 22 }}
      className={[
        'group relative overflow-hidden rounded-ticket border bg-plum2 transition-shadow',
        selected ? 'border-gold gold-glow' : 'border-edge',
        clickable ? 'cursor-pointer hover:border-gold/70' : '',
      ].join(' ')}
      onClick={clickable && onToggle ? () => onToggle(post.id) : undefined}
      role={clickable ? 'button' : undefined}
      aria-pressed={clickable ? selected : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable && onToggle
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggle(post.id);
              }
            }
          : undefined
      }
    >
      {/* status seal / ring-order badge */}
      <div className="absolute right-3 top-3 z-10">
        {matched ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-plum">
            <Check className="h-3 w-3" aria-hidden /> Sealed
          </span>
        ) : position ? (
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gold text-sm font-bold text-plum">
            {position}
          </span>
        ) : selectable ? (
          <span
            className={[
              'flex h-7 w-7 items-center justify-center rounded-full border text-plum transition-colors',
              selected ? 'border-gold bg-gold' : 'border-edge bg-transparent text-faint',
            ].join(' ')}
          >
            {selected ? <Check className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4 text-muted" aria-hidden />}
          </span>
        ) : null}
      </div>

      {/* HAVE - carnival pink, top of the ticket */}
      <div className="px-4 pb-5 pt-4">
        <p className="mono mb-1 text-[10px] uppercase tracking-[0.18em] text-pink">Has to give</p>
        <p className="text-[15px] font-semibold leading-snug text-ink">{post.have}</p>
      </div>

      {/* perforated divider with the swap arrow */}
      <div className="perf relative h-6">
        <span className="absolute left-1/2 top-1/2 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-edge bg-plum3 text-gold">
          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
        </span>
      </div>

      {/* WANT - teal, bottom of the ticket */}
      <div className="bg-plum3/40 px-4 pb-4 pt-5">
        <p className="mono mb-1 text-[10px] uppercase tracking-[0.18em] text-teal">Wants in return</p>
        <p className="text-[15px] font-semibold leading-snug text-ink">{post.want}</p>
      </div>

      {/* stub line */}
      <div className="flex items-center justify-between border-t border-edge px-4 py-2">
        <span className="mono text-[11px] text-faint">{post.id}</span>
        <span className="mono text-[11px] text-faint">{shortAddr(post.owner)}</span>
      </div>
    </motion.div>
  );
}
