'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  RefreshCw,
  Sparkles,
  Ticket as TicketIcon,
  ArrowRight,
  Layers,
  ScrollText,
  HelpCircle,
  PlusCircle,
  Repeat,
  ExternalLink,
} from 'lucide-react';

import {
  CONTRACT_ADDRESS,
  DEPLOY_TX,
  IS_DEPLOYED,
  EXPLORER,
  FAUCET,
  LIMITS,
  SAT_BAR,
  Post,
  Swap,
  Stats,
  fetchOpenPosts,
  fetchSwaps,
  fetchStats,
  postOffer,
  proposeSwap,
  pollUntilDecided,
  makeWalletClient,
  friendlyError,
  shortAddr,
} from '@/lib/contract';
import { useWallet } from '@/hooks/useWallet';
import { useToasts } from '@/components/Toasts';
import { SwapMarquee } from '@/components/SwapMarquee';
import { TradeTicket } from '@/components/TradeTicket';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { BrokerOverlay, BrokerPhase } from '@/components/BrokerOverlay';
import { CopyChip } from '@/components/CopyChip';
import { ErrorBoundary } from '@/components/ErrorBoundary';

const POLL_MS = 95000;

type PendingAction =
  | { kind: 'post'; have: string; want: string }
  | { kind: 'swap'; ids: string[] }
  | null;

function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} />;
}

export default function Page() {
  return (
    <ErrorBoundary>
      <Carousel />
    </ErrorBoundary>
  );
}

function Carousel() {
  const wallet = useWallet();
  const toasts = useToasts();

  const [openPosts, setOpenPosts] = useState<Post[]>([]);
  const [swaps, setSwaps] = useState<Swap[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selected, setSelected] = useState<string[]>([]);
  const [have, setHave] = useState('');
  const [want, setWant] = useState('');

  const [pending, setPending] = useState<PendingAction>(null);
  const [busy, setBusy] = useState(false);
  const [broker, setBroker] = useState<BrokerPhase>({
    active: false,
    status: 'PENDING',
    draft: null,
    outcome: null,
  });

  const txActive = useRef(false);

  const load = useCallback(async () => {
    if (!IS_DEPLOYED) {
      setLoading(false);
      return;
    }
    try {
      const [op, sw, st] = await Promise.all([fetchOpenPosts(0), fetchSwaps(0), fetchStats()]);
      setOpenPosts(op);
      setSwaps(sw);
      setStats(st);
      setLoadError(null);
    } catch (e) {
      setLoadError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Poll the board on a slow cadence, but pause entirely while a tx is mid-flight.
  useEffect(() => {
    const t = setInterval(() => {
      if (!txActive.current) load();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  const ringSize = selected.length;
  const ringReady = ringSize >= 2 && ringSize <= 3;

  const selectedPosts = useMemo(
    () => selected.map((id) => openPosts.find((p) => p.id === id)).filter((p): p is Post => !!p),
    [selected, openPosts],
  );

  const toggleSelect = useCallback(
    (id: string) => {
      setSelected((cur) => {
        if (cur.includes(id)) return cur.filter((x) => x !== id);
        if (cur.length >= 3) {
          toasts.push('info', 'A ring holds at most three tickets. Drop one to add another.');
          return cur;
        }
        return [...cur, id];
      });
    },
    [toasts],
  );

  // ---- transaction runners ------------------------------------------------

  const runPost = useCallback(
    async (h: string, w: string) => {
      if (!wallet.address) return;
      setBusy(true);
      txActive.current = true;
      try {
        const client = makeWalletClient(wallet.address);
        const hash = await postOffer(client, h, w);
        toasts.push('info', 'Ticket submitted. Waiting for the booth to stamp it.');
        const { status } = await pollUntilDecided(client, hash as `0x${string}`);
        if (status === 'ACCEPTED' || status === 'FINALIZED') {
          toasts.push('success', 'Your ticket is on the board. Anyone can weave it into a ring now.');
          setHave('');
          setWant('');
          await load();
          await wallet.refreshBalance();
        } else {
          toasts.push('error', `The booth could not stamp the ticket (status ${status}).`);
        }
      } catch (e) {
        toasts.push('error', friendlyError(e));
      } finally {
        setBusy(false);
        txActive.current = false;
      }
    },
    [wallet, toasts, load],
  );

  const runSwap = useCallback(
    async (ids: string[]) => {
      if (!wallet.address) return;
      setBusy(true);
      txActive.current = true;
      setBroker({ active: true, status: 'PENDING', draft: null, outcome: null });
      try {
        const client = makeWalletClient(wallet.address);
        const hash = await proposeSwap(client, ids);
        setBroker((b) => ({ ...b, hash: String(hash) }));
        toasts.push('info', 'Ring proposed. The broker is stepping up to weigh the loop.');
        const { status, draft } = await pollUntilDecided(
          client,
          hash as `0x${string}`,
          (s, d) => setBroker((b) => ({ ...b, status: s, draft: d ?? b.draft })),
        );

        if (status === 'ACCEPTED' || status === 'FINALIZED') {
          // Re-read the chain to learn the authoritative outcome.
          const freshSwaps = await fetchSwaps(0);
          const sealed = freshSwaps.find((s) => sameRing(s.post_ids, ids));
          if (sealed) {
            setBroker((b) => ({ ...b, status, draft: b.draft, outcome: 'sealed' }));
            toasts.push('success', `Ring ${sealed.id} is sealed. Every ticket in the loop is MATCHED.`);
            setSelected([]);
          } else {
            setBroker((b) => ({ ...b, status, outcome: 'turned-away' }));
            toasts.push('info', `The broker scored the loop below the bar of ${SAT_BAR}. Tickets stay OPEN.`);
          }
          await load();
          await wallet.refreshBalance();
        } else {
          setBroker((b) => ({ ...b, status, outcome: 'turned-away' }));
          toasts.push('error', `The ride stalled before settling (status ${status}). Try again shortly.`);
        }
        void draft;
      } catch (e) {
        setBroker((b) => ({ ...b, outcome: 'turned-away' }));
        toasts.push('error', friendlyError(e));
      } finally {
        setBusy(false);
        txActive.current = false;
      }
    },
    [wallet, toasts, load],
  );

  // ---- confirm dialog gating ---------------------------------------------

  const askPost = () => {
    const h = have.trim();
    const w = want.trim();
    if (h.length < LIMITS.text.min || h.length > LIMITS.text.max) {
      toasts.push('error', `What you HAVE must be ${LIMITS.text.min}-${LIMITS.text.max} characters.`);
      return;
    }
    if (w.length < LIMITS.text.min || w.length > LIMITS.text.max) {
      toasts.push('error', `What you WANT must be ${LIMITS.text.min}-${LIMITS.text.max} characters.`);
      return;
    }
    if (!ensureWallet()) return;
    setPending({ kind: 'post', have: h, want: w });
  };

  const askSwap = () => {
    if (!ringReady) {
      toasts.push('info', 'Pick two or three open tickets to close a loop.');
      return;
    }
    if (!ensureWallet()) return;
    setPending({ kind: 'swap', ids: [...selected] });
  };

  const ensureWallet = (): boolean => {
    if (!wallet.address) {
      toasts.push('info', 'Connect a ticket (wallet) before stepping onto the ride.');
      return false;
    }
    return true;
  };

  const onConfirm = () => {
    const p = pending;
    setPending(null);
    if (!p) return;
    if (p.kind === 'post') runPost(p.have, p.want);
    else runSwap(p.ids);
  };

  // ---- not-deployed gate --------------------------------------------------

  if (!IS_DEPLOYED) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <Repeat className="mb-5 h-14 w-14 text-gold ring-spin" aria-hidden />
        <h1 className="display text-4xl text-ink">carousel</h1>
        <p className="mt-3 max-w-md text-muted">
          The ride is built but not yet bolted to the chain. Once the contract is deployed to
          Bradbury, this board comes alive with real tickets and sealed rings.
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen pb-24">
      {/* header: live ticker of sealed rings + wallet ticket chip */}
      <SwapMarquee swaps={swaps} wallet={wallet} />

      {/* hero: the circular ring builder is the live board action */}
      <section className="mx-auto w-[min(96vw,1100px)] px-3 pt-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mono inline-flex items-center gap-2 rounded-full border border-edge bg-plum2/70 px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-gold">
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> AI barter ring on GenLayer
          </span>
          <h1 className="display mt-4 text-4xl leading-tight text-ink sm:text-5xl">
            Close the loop. Let the <span className="text-gold text-gold-glow">broker</span> seal it.
          </h1>
          <p className="mt-3 max-w-2xl text-balance text-muted">
            No prices, no escrow. Post what you HAVE and what you WANT, then weave two or three
            tickets into a closed ring. A Broker AI weighs whether the cycle satisfies everyone and
            seals all of it at once under validator consensus.
          </p>
        </div>

        <RingBuilder
          selectedPosts={selectedPosts}
          ringReady={ringReady}
          busy={busy}
          onPropose={askSwap}
          onRemove={toggleSelect}
        />

        {/* client-derived stats strip */}
        <StatBar stats={stats} swaps={swaps} loading={loading} />
      </section>

      {/* live open-offers board */}
      <Section
        icon={<Layers className="h-5 w-5 text-teal" aria-hidden />}
        title="Open tickets on the board"
        hint="Tap a ticket to add it to your ring. A loop needs 2 or 3."
      >
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-48 w-full rounded-ticket" />
            ))}
          </div>
        ) : loadError ? (
          <BoardError message={loadError} onRetry={load} />
        ) : openPosts.length === 0 ? (
          <EmptyBoard />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {openPosts.map((p, i) => (
              <TradeTicket
                key={p.id}
                post={p}
                index={i}
                selectable
                selected={selected.includes(p.id)}
                position={selected.includes(p.id) ? selected.indexOf(p.id) + 1 : undefined}
                onToggle={toggleSelect}
              />
            ))}
          </div>
        )}
      </Section>

      {/* post-offer composer */}
      <Section
        icon={<PlusCircle className="h-5 w-5 text-pink" aria-hidden />}
        title="Hang a new ticket"
        hint="Say plainly what you have and what would satisfy you in return."
      >
        <div className="mx-auto w-[min(96vw,720px)] overflow-hidden rounded-ticket border border-edge bg-plum2">
          <div className="px-5 pb-5 pt-4">
            <label className="mono mb-1 block text-[10px] uppercase tracking-[0.18em] text-pink">
              You have to give
            </label>
            <textarea
              value={have}
              onChange={(e) => setHave(e.target.value)}
              maxLength={LIMITS.text.max}
              rows={2}
              placeholder="A vintage film camera in working order"
              className="w-full resize-none rounded-lg border border-edge bg-plum3/40 px-3 py-2 text-ink outline-none placeholder:text-faint focus:border-pink"
            />
            <div className="mono mt-1 text-right text-[11px] text-faint">
              {have.trim().length}/{LIMITS.text.max}
            </div>
          </div>
          <div className="perf relative h-6">
            <span className="absolute left-1/2 top-1/2 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-edge bg-plum3 text-gold">
              <Repeat className="h-3.5 w-3.5" aria-hidden />
            </span>
          </div>
          <div className="bg-plum3/30 px-5 pb-5 pt-5">
            <label className="mono mb-1 block text-[10px] uppercase tracking-[0.18em] text-teal">
              You want in return
            </label>
            <textarea
              value={want}
              onChange={(e) => setWant(e.target.value)}
              maxLength={LIMITS.text.max}
              rows={2}
              placeholder="A mountain bike, any frame size"
              className="w-full resize-none rounded-lg border border-edge bg-plum3/40 px-3 py-2 text-ink outline-none placeholder:text-faint focus:border-teal"
            />
            <div className="mono mt-1 text-right text-[11px] text-faint">
              {want.trim().length}/{LIMITS.text.max}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <a
                href={FAUCET}
                target="_blank"
                rel="noreferrer"
                className="mono inline-flex items-center gap-1.5 text-xs text-teal transition-colors hover:text-ink"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Need GEN for fees? Faucet
              </a>
              <button
                onClick={askPost}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-full bg-pink px-5 py-2 text-sm font-semibold text-plum transition-transform hover:scale-[1.03] disabled:hover:scale-100"
              >
                <TicketIcon className="h-4 w-4" aria-hidden /> Hang the ticket
              </button>
            </div>
          </div>
        </div>
      </Section>

      {/* sealed-swaps ledger */}
      <Section
        icon={<ScrollText className="h-5 w-5 text-gold" aria-hidden />}
        title="Sealed rings ledger"
        hint="Every closed loop the broker has cleared, newest first."
      >
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-ticket" />
            ))}
          </div>
        ) : swaps.length === 0 ? (
          <p className="mx-auto max-w-md text-center text-sm text-muted">
            No rings have closed yet. Weave the first satisfying loop and the broker will stamp it
            here for everyone to see.
          </p>
        ) : (
          <div className="space-y-3">
            {swaps.map((s, i) => (
              <SwapRow key={s.id} swap={s} index={i} />
            ))}
          </div>
        )}
      </Section>

      {/* how-it-works rite */}
      <Section
        icon={<HelpCircle className="h-5 w-5 text-teal" aria-hidden />}
        title="How the ride works"
        hint="Four turns of the carousel."
      >
        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              n: '01',
              t: 'Hang a ticket',
              d: 'Post what you HAVE and what you WANT. It lands OPEN on the board for anyone to weave.',
            },
            {
              n: '02',
              t: 'Weave a loop',
              d: 'Pick 2 or 3 tickets so each gives what the next wants, closing the cycle back to the start.',
            },
            {
              n: '03',
              t: 'The broker weighs',
              d: `A Broker AI scores how well the loop closes, 0 to 100. Validators must agree on the reading.`,
            },
            {
              n: '04',
              t: 'Seal at once',
              d: `Clear the bar of ${SAT_BAR} and every ticket in the ring is sealed MATCHED together. Below it, all stay OPEN.`,
            },
          ].map((step) => (
            <li
              key={step.n}
              className="rounded-ticket border border-edge bg-plum2 p-5 transition-colors hover:border-gold/50"
            >
              <span className="display text-3xl text-gold/70 tnum">{step.n}</span>
              <h3 className="display mt-2 text-lg text-ink">{step.t}</h3>
              <p className="mt-1 text-sm leading-snug text-muted">{step.d}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* footer: a single ticket-stub line */}
      <footer className="mx-auto mt-12 w-[min(96vw,1100px)] px-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-edge pt-5 text-xs text-faint">
          <span className="mono">carousel - a closed-cycle barter ring, settled on GenLayer Bradbury</span>
          <div className="flex items-center gap-2">
            <CopyChip value={CONTRACT_ADDRESS} label={shortAddr(CONTRACT_ADDRESS)} />
            {DEPLOY_TX ? (
              <a
                href={`${EXPLORER}/tx/${DEPLOY_TX}`}
                target="_blank"
                rel="noreferrer"
                className="mono inline-flex items-center gap-1.5 text-teal transition-colors hover:text-ink"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden /> deploy tx
              </a>
            ) : null}
            <button
              onClick={load}
              className="mono inline-flex items-center gap-1.5 transition-colors hover:text-ink"
              aria-label="Refresh the board"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> refresh
            </button>
          </div>
        </div>
      </footer>

      <ConfirmDialog
        open={pending !== null}
        title={pending?.kind === 'swap' ? 'Propose this ring?' : 'Hang this ticket?'}
        body="This submits a transaction on Bradbury Testnet. Network fees apply. Continue?"
        confirmLabel={pending?.kind === 'swap' ? 'Weigh the ring' : 'Hang it'}
        busy={busy}
        onConfirm={onConfirm}
        onCancel={() => setPending(null)}
      />

      <BrokerOverlay
        phase={broker}
        onClose={() => setBroker({ active: false, status: 'PENDING', draft: null, outcome: null })}
      />
    </main>
  );
}

function sameRing(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((x, i) => x === sb[i]);
}

// ---- hero ring builder -----------------------------------------------------

function RingBuilder({
  selectedPosts,
  ringReady,
  busy,
  onPropose,
  onRemove,
}: {
  selectedPosts: Post[];
  ringReady: boolean;
  busy: boolean;
  onPropose: () => void;
  onRemove: (id: string) => void;
}) {
  const n = selectedPosts.length;
  const radius = 116;

  return (
    <div className="relative mx-auto flex min-h-[360px] w-full max-w-[560px] items-center justify-center">
      {/* decorative rotating ring track */}
      <div
        className={`pointer-events-none absolute h-[300px] w-[300px] rounded-full border border-dashed border-gold/25 ${
          n > 0 ? 'ring-spin' : ''
        }`}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute h-[210px] w-[210px] rounded-full border border-edge"
        aria-hidden
      />

      {/* center hub: the broker action */}
      <div className="absolute flex flex-col items-center">
        <button
          onClick={onPropose}
          disabled={!ringReady || busy}
          className={[
            'flex h-28 w-28 flex-col items-center justify-center rounded-full text-center transition-transform',
            ringReady
              ? 'bg-gradient-to-br from-pink to-gold text-plum hover:scale-[1.05] gold-glow'
              : 'border border-edge bg-plum2 text-faint',
          ].join(' ')}
          aria-label="Propose the ring to the broker"
        >
          <Sparkles className="mb-1 h-6 w-6" aria-hidden />
          <span className="display text-sm font-bold leading-tight">
            {ringReady ? 'Weigh the ring' : 'Pick tickets'}
          </span>
        </button>
        <span className="mono mt-3 text-[11px] text-faint">
          {n}/3 in the loop {n >= 2 ? '' : `(need ${2 - n} more)`}
        </span>
      </div>

      {/* selected tickets arranged into a closed ring */}
      <AnimatePresence>
        {selectedPosts.map((p, i) => {
          const angle = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          return (
            <motion.button
              key={p.id}
              layout
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1, x, y }}
              exit={{ opacity: 0, scale: 0.5 }}
              transition={{ type: 'spring', stiffness: 220, damping: 22 }}
              onClick={() => onRemove(p.id)}
              className="absolute flex w-36 flex-col gap-1 rounded-ticket border border-gold/60 bg-plum2/95 p-2.5 text-left shadow-lg backdrop-blur"
              aria-label={`Remove ${p.id} from the ring`}
            >
              <span className="mono text-[9px] uppercase tracking-wider text-gold">{p.id}</span>
              <span className="line-clamp-1 text-[12px] font-semibold text-pink">{p.have}</span>
              <span className="inline-flex items-center gap-1 text-[10px] text-faint">
                <ArrowRight className="h-3 w-3 text-teal" aria-hidden />
                <span className="line-clamp-1 text-teal">{p.want}</span>
              </span>
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

// ---- small building blocks -------------------------------------------------

function StatBar({ stats, swaps, loading }: { stats: Stats | null; swaps: Swap[]; loading: boolean }) {
  const lastFit = swaps.length > 0 ? swaps[0].satisfaction : null;
  const cells = [
    { label: 'tickets posted', value: stats ? stats.posts : null },
    { label: 'open right now', value: stats ? stats.open : null },
    { label: 'rings sealed', value: stats ? stats.swaps : null },
    { label: 'last loop fit', value: lastFit, suffix: '/100' },
  ];
  return (
    <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {cells.map((c) => (
        <div key={c.label} className="rounded-ticket border border-edge bg-plum2/70 px-4 py-3 text-center">
          {loading ? (
            <Skeleton className="mx-auto h-7 w-12" />
          ) : (
            <div className="display text-2xl text-gold tnum">
              {c.value === null ? '--' : c.value}
              {c.suffix && c.value !== null ? <span className="text-sm text-faint">{c.suffix}</span> : null}
            </div>
          )}
          <div className="mono mt-1 text-[10px] uppercase tracking-[0.16em] text-faint">{c.label}</div>
        </div>
      ))}
    </div>
  );
}

function Section({
  icon,
  title,
  hint,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mx-auto mt-12 w-[min(96vw,1100px)] px-3">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-edge bg-plum2">
            {icon}
          </span>
          <h2 className="display text-2xl text-ink">{title}</h2>
        </div>
        {hint ? <p className="hidden text-right text-xs text-faint sm:block">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function SwapRow({ swap, index }: { swap: Swap; index: number }) {
  const cleared = swap.satisfaction >= SAT_BAR;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.05, 0.4) }}
      className="overflow-hidden rounded-ticket border border-edge bg-plum2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge bg-plum3/40 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gold px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-plum">
            <TicketIcon className="h-3 w-3" aria-hidden /> {swap.id}
          </span>
          <span className="mono text-xs text-faint">{swap.post_ids.length}-ticket ring</span>
        </div>
        <span className={`display text-lg tnum ${cleared ? 'text-gold' : 'text-pink'}`}>
          {swap.satisfaction}
          <span className="text-xs text-faint">/100 fit</span>
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
        {swap.legs.map((leg, i) => (
          <div key={i} className="rounded-lg border border-edge bg-plum3/30 px-3 py-2">
            <div className="mono mb-1 flex items-center gap-1.5 text-[11px] text-teal">
              <span className="text-ink">{leg.from}</span>
              <ArrowRight className="h-3 w-3" aria-hidden />
              <span className="text-ink">{leg.to}</span>
            </div>
            <p className="text-xs leading-snug text-muted">{leg.note}</p>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-dashed border-edge px-4 py-2">
        <span className="mono text-[11px] text-faint">proposed by {shortAddr(swap.by)}</span>
        <CopyChip value={swap.id} label="copy id" />
      </div>
    </motion.div>
  );
}

function EmptyBoard() {
  return (
    <div className="mx-auto max-w-lg rounded-ticket border border-dashed border-edge bg-plum2/60 px-6 py-10 text-center">
      <TicketIcon className="mx-auto mb-3 h-9 w-9 text-gold" aria-hidden />
      <h3 className="display text-xl text-ink">The board is bare, the ride is still</h3>
      <p className="mt-2 text-sm text-muted">
        No open tickets are hanging yet. Hang the first one below and the carousel starts to turn.
        Every loop begins with a single thing you are willing to let go of.
      </p>
    </div>
  );
}

function BoardError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-lg rounded-ticket border border-pink/40 bg-plum2 px-6 py-8 text-center">
      <p className="mb-4 text-sm text-muted">{message}</p>
      <div className="flex items-center justify-center gap-3">
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-full bg-gold px-5 py-2 text-sm font-semibold text-plum transition-transform hover:scale-[1.03]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden /> Retry the read
        </button>
        <a
          href={`${EXPLORER}/address/${CONTRACT_ADDRESS}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-full border border-edge px-5 py-2 text-sm text-muted transition-colors hover:text-ink"
        >
          Inspect on explorer
        </a>
      </div>
    </div>
  );
}
