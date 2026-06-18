import { createClient } from 'genlayer-js';
import { testnetBradbury } from 'genlayer-js/chains';

// carousel intelligent contract on GenLayer Bradbury Testnet.
// PARENT: overwrite CONTRACT_ADDRESS (and optionally DEPLOY_TX) after deploy.
export const CONTRACT_ADDRESS = '0xe79532010f05876108D3fC1Bfd5eEBCDB0503FE8';
// PARENT: optionally set the deploy tx hash here (typed string, not a literal).
export const DEPLOY_TX: string = '0x80a1081403abfa2f98d53ca75740b263d8d3299e1c9136ea87ef29c3f7fdfcb4';

// A string-typed zero so the literal comparison below never trips TS2367.
const ZERO: string = '0x0000000000000000000000000000000000000000';
export const IS_DEPLOYED: boolean = CONTRACT_ADDRESS !== ZERO;

export const EXPLORER = 'https://explorer-bradbury.genlayer.com';
export const FAUCET = 'https://testnet-faucet.genlayer.foundation/';

export const BRADBURY_PARAMS = {
  chainId: '0x107D', // 4221
  chainName: 'GenLayer Bradbury Testnet',
  nativeCurrency: { name: 'GEN', symbol: 'GEN', decimals: 18 },
  rpcUrls: ['https://rpc-bradbury.genlayer.com'],
  blockExplorerUrls: ['https://explorer-bradbury.genlayer.com/'],
};

export const readClient = createClient({ chain: testnetBradbury });

export const makeWalletClient = (account: `0x${string}`) =>
  createClient({ chain: testnetBradbury, account });

export type WalletClient = ReturnType<typeof makeWalletClient>;

const ADDRESS = CONTRACT_ADDRESS as `0x${string}`;

export const shortAddr = (a: string, lead = 6, tail = 4): string => {
  const s = String(a ?? '');
  if (s.length <= lead + tail + 1) return s;
  return `${s.slice(0, lead)}\u2026${s.slice(-tail)}`;
};

// ---- bounds mirrored from the contract -----------------------------------

export const LIMITS = {
  text: { min: 1, max: 200 },
} as const;

// The satisfaction bar the broker must clear to seal a ring.
export const SAT_BAR = 70;

export type Status = 'OPEN' | 'MATCHED' | '';

export interface Post {
  id: string;
  have: string;
  want: string;
  owner: string;
  status: Status;
  created: string;
}

export interface SwapLeg {
  from: string;
  to: string;
  note: string;
}

export interface Swap {
  id: string;
  post_ids: string[];
  satisfaction: number;
  legs: SwapLeg[];
  created: string;
  by: string;
}

export interface Stats {
  posts: number;
  open: number;
  swaps: number;
}

// ---- resilient reads -----------------------------------------------------

export async function withRpcRetry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      // "not found" is included: a freshly deployed contract or a just-sent tx
      // can briefly read as missing while the node catches up.
      if (!/rate limit|429|timeout|network|fetch|too many|not found/i.test(String(e))) throw e;
      // backoff: 2.5s, 5s, 10s, 20s
      await new Promise((r) => setTimeout(r, 2500 * 2 ** i));
    }
  }
  throw last;
}

function toRecord<T>(value: unknown): T {
  if (value instanceof Map) {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of value.entries()) obj[String(k)] = normalize(v);
    return obj as T;
  }
  return value as T;
}

function normalize(value: unknown): unknown {
  if (value instanceof Map) return toRecord(value);
  if (Array.isArray(value)) return value.map(normalize);
  if (typeof value === 'bigint') return value.toString();
  return value;
}

function num(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'bigint') return Number(v);
  const n = Number(String(v ?? '0'));
  return Number.isFinite(n) ? n : 0;
}

function str(v: unknown): string {
  return String(v ?? '');
}

function asStatus(v: unknown): Status {
  const s = str(v).toUpperCase();
  return s === 'OPEN' || s === 'MATCHED' ? (s as Status) : '';
}

export function asPost(raw: unknown): Post {
  const r = toRecord<Record<string, unknown>>(raw);
  return {
    id: str(r.id),
    have: str(r.have),
    want: str(r.want),
    owner: str(r.owner),
    status: asStatus(r.status),
    created: str(r.created),
  };
}

function asLeg(raw: unknown): SwapLeg {
  const r = toRecord<Record<string, unknown>>(raw);
  return {
    from: str(r.from),
    to: str(r.to),
    note: str(r.note),
  };
}

export function asSwap(raw: unknown): Swap {
  const r = toRecord<Record<string, unknown>>(raw);
  const postIds = Array.isArray(r.post_ids) ? (normalize(r.post_ids) as unknown[]).map(str) : [];
  const legs = Array.isArray(r.legs) ? (normalize(r.legs) as unknown[]).map(asLeg) : [];
  return {
    id: str(r.id),
    post_ids: postIds,
    satisfaction: num(r.satisfaction),
    legs,
    created: str(r.created),
    by: str(r.by),
  };
}

export async function fetchPosts(start = 0): Promise<Post[]> {
  const raw = await withRpcRetry(() =>
    readClient.readContract({ address: ADDRESS, functionName: 'get_posts', args: [BigInt(start)] }),
  );
  const arr = (normalize(raw) as unknown[]) ?? [];
  return arr.map(asPost);
}

export async function fetchOpenPosts(start = 0): Promise<Post[]> {
  const raw = await withRpcRetry(() =>
    readClient.readContract({
      address: ADDRESS,
      functionName: 'get_open_posts',
      args: [BigInt(start)],
    }),
  );
  const arr = (normalize(raw) as unknown[]) ?? [];
  return arr.map(asPost);
}

export async function fetchSwaps(start = 0): Promise<Swap[]> {
  const raw = await withRpcRetry(() =>
    readClient.readContract({ address: ADDRESS, functionName: 'get_swaps', args: [BigInt(start)] }),
  );
  const arr = (normalize(raw) as unknown[]) ?? [];
  return arr.map(asSwap);
}

export async function fetchStats(): Promise<Stats> {
  const raw = await withRpcRetry(() =>
    readClient.readContract({ address: ADDRESS, functionName: 'get_stats', args: [] }),
  );
  const r = toRecord<Record<string, unknown>>(normalize(raw));
  return {
    posts: num(r.posts),
    open: num(r.open),
    swaps: num(r.swaps),
  };
}

// ---- writes --------------------------------------------------------------

export function postOffer(client: WalletClient, have: string, want: string) {
  return client.writeContract({
    address: ADDRESS,
    functionName: 'post_offer',
    args: [have, want],
    value: 0n,
  });
}

export function proposeSwap(client: WalletClient, postIds: string[]) {
  // propose_swap takes a single list argument: pass the ring as [[id1,id2,id3]].
  return client.writeContract({
    address: ADDRESS,
    functionName: 'propose_swap',
    args: [postIds],
    value: 0n,
  });
}

// ---- transaction polling -------------------------------------------------

const STATUS_NAME: Record<string, string> = {
  '1': 'PENDING',
  '2': 'PROPOSING',
  '3': 'COMMITTING',
  '4': 'REVEALING',
  '5': 'ACCEPTED',
  '6': 'UNDETERMINED',
  '7': 'FINALIZED',
  '8': 'CANCELED',
  '12': 'VALIDATORS_TIMEOUT',
  '13': 'LEADER_TIMEOUT',
};

export const statusName = (s: unknown): string =>
  STATUS_NAME[String(s)] ?? String(s ?? 'PENDING').toUpperCase();

// LEADER_TIMEOUT / VALIDATORS_TIMEOUT are intentionally absent: the network
// rotates the leader and retries, so keep polling through them.
const TERMINAL = new Set(['ACCEPTED', 'FINALIZED', 'UNDETERMINED', 'CANCELED']);

export interface LeaderDraft {
  satisfaction?: number;
  notes: string[];
}

function pick(obj: unknown, key: string): unknown {
  if (obj instanceof Map) return obj.get(key);
  if (obj && typeof obj === 'object') return (obj as Record<string, unknown>)[key];
  return undefined;
}

export function extractLeaderDraft(tx: unknown): LeaderDraft | null {
  try {
    const receipts = pick(pick(tx, 'consensus_data'), 'leader_receipt');
    const first = Array.isArray(receipts) ? receipts[0] : receipts;
    const b64 = pick(pick(first, 'eq_outputs'), '0');
    if (typeof b64 !== 'string' || b64.length === 0) return null;
    const text = atob(b64);
    for (let i = text.length - 1; i >= 0; i--) {
      if (text[i] !== '{') continue;
      try {
        const obj = JSON.parse(text.slice(i)) as Record<string, unknown>;
        if (obj && typeof obj === 'object' && ('satisfaction' in obj || 'legs' in obj)) {
          // The broker streams per-leg objects shaped {"note": "..."}; pull the
          // notes out for the live consensus peek.
          const rawlegs = Array.isArray(obj.legs) ? obj.legs : [];
          const notes = rawlegs
            .map((leg) => {
              if (leg && typeof leg === 'object') return str((leg as Record<string, unknown>).note);
              return str(leg);
            })
            .filter((s) => s.length > 0);
          return {
            satisfaction: obj.satisfaction !== undefined ? num(obj.satisfaction) : undefined,
            notes,
          };
        }
      } catch {
        /* keep scanning toward the start for a parseable object */
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function pollUntilDecided(
  client: WalletClient,
  hash: `0x${string}`,
  onUpdate?: (status: string, draft: LeaderDraft | null) => void,
): Promise<{ status: string; draft: LeaderDraft | null }> {
  let draft: LeaderDraft | null = null;
  for (let i = 0; i < 150; i++) {
    const tx = await client
      .getTransaction({ hash } as Parameters<typeof client.getTransaction>[0])
      .catch(() => null);
    const status = statusName(tx ? (tx as { status?: unknown }).status : 'PENDING');
    draft = extractLeaderDraft(tx) ?? draft;
    onUpdate?.(status, draft);
    if (TERMINAL.has(status)) return { status, draft };
    await new Promise((r) => setTimeout(r, 8000));
  }
  return { status: 'TIMEOUT', draft };
}

// ---- friendly error mapping ----------------------------------------------

export function friendlyError(e: unknown): string {
  const msg = String((e as { message?: string })?.message ?? e ?? '');
  if (/LackOfFundForMaxFee|insufficient funds|max fee/i.test(msg))
    return 'Not enough GEN to cover network fees. Claim testnet GEN from the faucet and retry.';
  if (/reject|denied|4001|user rejected/i.test(msg))
    return 'You waved the ticket-taker off. Nothing was submitted.';
  if (/rate limit|429|too many/i.test(msg))
    return 'The carousel is spinning fast right now. Wait a moment and retry.';
  if (/timeout/i.test(msg))
    return 'The ride is still turning. The swap may yet settle; check again shortly.';
  if (/not found/i.test(msg))
    return 'Contract not found at this address yet. It may still be propagating.';
  if (/execution reverted|reverted/i.test(msg))
    return 'The broker turned this ring away. Check the loop closes and every ticket is still OPEN.';
  return msg.slice(0, 200) || 'Something jammed the gears. Please retry.';
}
