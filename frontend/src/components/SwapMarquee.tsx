'use client';

import { Ticket, Plug, Wallet, LogOut, CircleDot } from 'lucide-react';
import { Swap, shortAddr, FAUCET } from '@/lib/contract';
import { WalletState } from '@/hooks/useWallet';

interface SwapMarqueeProps {
  swaps: Swap[];
  wallet: WalletState;
}

function MarqueeItems({ swaps }: { swaps: Swap[] }) {
  if (swaps.length === 0) {
    return (
      <span className="mono px-6 text-xs text-faint">
        No rings have closed yet. The carousel is warming up, be the first to seal a loop.
      </span>
    );
  }
  return (
    <>
      {swaps.map((s) => (
        <span key={s.id} className="mono inline-flex items-center gap-2 px-6 text-xs text-muted">
          <Ticket className="h-3.5 w-3.5 text-gold" aria-hidden />
          <span className="font-semibold text-gold">{s.id}</span>
          <span className="text-faint">sealed</span>
          <span className="text-ink">{s.post_ids.length}-ticket ring</span>
          <span className="text-faint">at</span>
          <span className="text-teal">{s.satisfaction}/100 fit</span>
          <CircleDot className="h-3 w-3 text-pink" aria-hidden />
        </span>
      ))}
    </>
  );
}

export function SwapMarquee({ swaps, wallet }: SwapMarqueeProps) {
  const { address, balance, connect, disconnect, connecting, hasProvider, onChain } = wallet;

  return (
    <div className="sticky top-0 z-40 flex items-stretch border-b border-edge bg-plum/85 backdrop-blur">
      {/* scrolling ledger of recently matched swaps */}
      <div className="relative flex-1 overflow-hidden">
        <div className="marquee-track py-2.5" aria-hidden>
          <MarqueeItems swaps={swaps} />
          <MarqueeItems swaps={swaps} />
        </div>
        <span className="pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-plum to-transparent" />
        <span className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-plum to-transparent" />
      </div>

      {/* wallet as a ticket chip at the end of the strip */}
      <div className="flex shrink-0 items-center gap-2 border-l border-edge px-3">
        {address ? (
          <div className="flex items-center gap-2">
            <div className="flex flex-col items-end leading-tight">
              <span className="mono text-xs text-ink">{shortAddr(address)}</span>
              <span className="mono text-[10px] text-faint">
                {balance ?? '0'} GEN {onChain ? '' : '(wrong net)'}
              </span>
            </div>
            <button
              onClick={disconnect}
              aria-label="Disconnect wallet"
              className="rounded-full border border-edge p-1.5 text-faint transition-colors hover:text-pink"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ) : (
          <button
            onClick={connect}
            disabled={connecting}
            className="inline-flex items-center gap-2 rounded-full bg-gold px-3.5 py-1.5 text-xs font-semibold text-plum transition-transform hover:scale-[1.04]"
          >
            {hasProvider ? <Wallet className="h-4 w-4" aria-hidden /> : <Plug className="h-4 w-4" aria-hidden />}
            {connecting ? 'Connecting...' : hasProvider ? 'Connect ticket' : 'Get a wallet'}
          </button>
        )}
        <a
          href={FAUCET}
          target="_blank"
          rel="noreferrer"
          className="mono hidden rounded-full border border-edge px-2.5 py-1.5 text-[11px] text-teal transition-colors hover:text-ink sm:inline"
        >
          Faucet
        </a>
      </div>
    </div>
  );
}
