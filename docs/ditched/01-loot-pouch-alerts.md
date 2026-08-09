# 01 — Sound alert when the Loot Pouch nears full / before auto-sell fires

**Ditched:** 2026-08-08 · **Estimate:** 5

## Idea
Play a sound on this machine when the pouch is about to matter — occupancy past
`state.shared.autoSellPct`, or shortly before `autoSellCdUntil`. Self-scheduling off the server's own
timer, one authenticated request per auto-sell cycle. No frame sent to the game. The point was making
the game interruptible: stop watching, and be told when clicking is worth it.

## Why not
- An alert only pays off while you are at the machine, and that is not how this gets played.
- The whole value was interruptibility. If you are actually away, the sound plays to an empty room and
  auto-sell fires on the server's schedule regardless — the doc conceded this in its own
  *"What this does not solve"*.
- **The away case already has a standing answer that needs no code.** `state.shared.noSellItems` is
  name-keyed protection set by hand in the UI, and the over-inclusive strategy in ditched doc 02
  covers sleeping through a cycle. An alert adds nothing on top of it.
- **Occupancy was never sourced.** It is not in the tRPC API — `state.shared.inventory` is
  `{name: count}` for stackables only, 3 entries against a 38/38 pouch (explorations README, verified
  reference 2026-07-26). The only live percentage comes from the pouch DOM, which means the
  Tampermonkey script in `tools/socket-capture/` running in the game tab for the entire session.
- **It depended on ditched doc 02** for that DOM read, so it cannot survive on its own.

The pouch research itself is kept: the two-source split, the `state.shared` field list and the paid
`protecttiers` unlock are recorded in *Verified reference (2026-07-26)* in
[docs/explorations/README.md](../explorations/README.md).
