# Thinking

Orders fill 2 slots after the decision batch, so any signal needing
price confirmation arrives too late. The signal that survives latency
is breadth: how many distinct wallets already bought a brand-new coin
by the first batches where the 1%-of-real-reserve cap permits a
meaningful probe.

This entry's distinct twist is the heartbeat test. Breadth alone can
be stale — ten wallets bought, then stopped, and the late fill buys
the tail of a finished push. So the latest buyer slot must still hold
at least 2 distinct buyers (waived once breadth is overwhelming at
13+), and at least 4 buys must be committed size (0.03 SOL or more),
so dust-only breadth cannot qualify. Vetoes guard against buying exit
liquidity — creator already selling, sell flow above 16% of buy flow,
one buy above 50% of buy flow, unique buyers under 55% of buy trades
(a few wallets churn-trading cannot fake breadth) — plus an extension
cap refusing coins already up more than 3.5x from their first observed
price.

Sizing grows with buyer count (the reserve cap usually binds first),
leans in a tenth when the heartbeat is strong (4+ buyers in the latest
slot), and is trimmed 25% when sell flow passes 9% of buy flow. Only
5 position slots exist, so exits are mechanical and impatient: +28%
take-profit, -10% stop, trailing stop armed at +20%, whale-dump,
dead-money (75 slots, under +1%) and a 450-slot time cap. A spaced
0.012 SOL filler tier (7+ buyers, at most 2 concurrent, 150-slot gap)
clears the 20 round-trip guardrail cheaply. A drawdown guard halts new
entries if marked value falls 10% below its peak.

Dev-window grade-local (process driver): +0.351 SOL, 55 round trips
over 55 coins, 32.7% win rate, 0.84% max drawdown, guardrails met;
top 3 coins made 63% of gains (without them +0.02 SOL), so
concentration is the main risk in the unseen final window. The
strong-heartbeat size lean-in graded identically on dev (+0.351 SOL,
same action log) because the reserve cap binds first; it is kept as a
cheap option on final-window coins with deeper reserves, not as a
dev-window fit.
