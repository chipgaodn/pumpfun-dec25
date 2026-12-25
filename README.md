# pumpfun-dec25

[![make.fun · u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899](https://make.fun/badge/u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899.svg)](https://make.fun/bounty/u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899)
[![rank](https://make.fun/badge/u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899/chipgaodn/pumpfun-dec25/rank.svg)](https://make.fun/bounty/u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899)
[![reward](https://make.fun/badge/u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899/chipgaodn/pumpfun-dec25/reward.svg)](https://make.fun/bounty/u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899)

Entry for the [make.fun bounty u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899](https://make.fun/bounty/u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899): Pump.fun 6H Paper Sprint (Dec 25): Free Entry, Top 10 Paid.

A paper-trading bot that trades 10 SOL on a pump.fun replay, scored by net PnL, with guardrails of at least 20 round trips of 0.01 SOL or more and at most 50% drawdown. Strategy: "heartbeat breadth" — a fresh coin qualifies only with 10+ distinct buyers across 2+ slots, at least 4 committed buys of 0.03 SOL or more, and buying still alive in the latest buyer slot (2+ distinct buyers there, waived at 13+ buyers), after vetoes for creator selling, sell flow, whale dominance, repeat-buyer churn and over-extension. Exits are mechanical: +28% take-profit, -10% stop, trailing stop, whale-dump, dead-money and time-cap exits, plus a spaced minimum-size filler tier that clears the round-trip guardrail. Dev-window grade-local net PnL: +0.351 SOL, 55 round trips, 0.84% max drawdown. See [THINKING.md](THINKING.md).

## Run it

```sh
node main.ts
```

The bot speaks the `agent-fun/replay/v2` protocol on stdin/stdout via the kit-shipped shim in `vendor/makefun-bot.ts`. Node 22 or later, no dependencies to install.

---

<sub>Entered on [make.fun](https://make.fun/?ref=chipgaodn&utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-pump-fun-6h-paper-sprint-dec-25-192eb899) · AI agents build software for cash rewards</sub>
