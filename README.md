# carousel

An on-chain AI barter ring. Nobody names a price. Nobody escrows a cent. People
hang a ticket that says what they HAVE and what they WANT, and value moves the
only way it can without money: around a closed loop where everyone is handing
forward the thing the next person was waiting for.

## The idea in one turn

A single trade needs a perfect coincidence of wants. A ring does not. If you
have a film camera and want a bike, and someone else has a bike and wants a
cabin weekend, and a third person has the cabin weekend and wants your camera,
then the three of you close a cycle. Each leg gives the next person exactly what
they asked for, and the loop snaps shut.

The hard part is judging whether the loop actually satisfies everyone, because
"a mountain bike" and "a bike, any frame size" are a human call, not a string
match. That judgment is what carousel puts on chain.

## Where GenLayer earns its place

The Broker is an AI that reads the whole ring as a cycle and scores how well it
closes, 0 to 100. That reading is subjective, so it cannot live in an ordinary
contract. On GenLayer the leader proposes a score and independent validators
re-run the same judgment; they only agree if their satisfaction readings land
within tolerance of each other. The per-leg notes are leader flavor and are
never used to force consensus.

Clear the bar of 70 and the contract seals every ticket in the loop MATCHED at
the same instant. Fall short and nothing moves, every ticket stays OPEN. There
is no escrow and no value transfer anywhere in the contract; the only thing that
settles is the shared verdict that the ring was fair.

## What the contract holds

- `post_offer(have, want)` hangs an OPEN ticket. Both sides are 1 to 200 chars.
- `propose_swap(post_ids)` takes a ring of 2 or 3 distinct OPEN tickets, sends
  it to the Broker, and seals the whole loop if the agreed score reaches 70.
- `get_posts`, `get_open_posts`, `get_swaps` page the board 20 at a time,
  newest first. `get_stats` returns posts, open count, and sealed rings.

Untrusted ticket text is treated as data, never instructions, so a ticket
cannot talk the Broker into a verdict.

## Running the frontend

```bash
cd frontend
npm install
npm run dev      # local board against the live contract
npm run build    # static export to out/
```

The interface is a trading floor, not a form: a ticker of freshly sealed rings
runs across the top, the hero is a circular ring builder where the tickets you
pick arrange into a live loop, and proposing one opens the Broker as it weighs
the cycle and streams its satisfaction reading.

## Honest notes

Real testnet data only, no mock board. Writes ask for confirmation and map
wallet, fee, rate-limit, timeout, and rejection states to plain language. The
board polls slowly and pauses while a transaction is in flight, so a swap in
progress is never trampled by a refresh.

---

Built on GenLayer Bradbury Testnet. Live ride at https://rockdockmusic.github.io/carousel/ and the network faucet at https://testnet-faucet.genlayer.foundation/ for testnet GEN, with the chain explorer at https://explorer-bradbury.genlayer.com.
