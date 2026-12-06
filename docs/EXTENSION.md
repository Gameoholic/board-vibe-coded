# The browser extension (being built)

> **Scope of this file.** The plan for a Firefox extension that puts the shop between the owner and YouTube. Started 2026-11-14 in a brainstorm; the looks were picked 2026-11-21 and the build handed to the extension session; built 2026-11-23, waiting for the owner to use it. Once a step is built, what it does moves into `PRODUCT.md` / `ARCHITECTURE.md` and its box here is ticked.

## Why (the owner's words, not concrete)

- The shop's timed rewards (YouTube) only work if the owner logs the minutes — "I don't always update the %", and sometimes "just watch YouTube disregarding the shop system and the board completely".
- It's a choice, not forgetting: the owner **chooses to dodge** it.
- "The fact that I can click with zero consequence. It's kind of like opening Instagram reels out of habit."
- "I need a second to confirm that I did indeed want to watch it and see how much % it'd take, and for it to actually take it at the end."
- Saving instead of watching (2026-11-21): "I always get FOMO because I'm like ugh I have to watch it now. NO! I can just save it to watch later… it'd encourage me to not watch videos immediately due to urge but rather give me the option to save it first."
- How they'll judge it: "When you're done I'll just test myself and see if we need to change anything… I'll see best if I like it just by using it."

## Settled

The letters are **Extension Looks** (https://claude.ai/artifact/GWdyviqUdzPVsDFFVjLcQy); the variants were played in **Video Gate Trials** (https://claude.ai/artifact/VMiKENCsm7yaTZP3NdxjKZ).

- **It gets in the way, it doesn't just count** (owner: they dodge on purpose).
- **The door — A4's look, but a wait, not a hold** (owner): opening a video stops on a card saying what a minute costs, and "Watch" can't be pressed for a couple of seconds — "make me wait a couple of seconds before I can actually enter the video". Proposal: 3 seconds by default, a setting.
- **The door offers Save for later** (proposal, from the owner's FOMO point): the moment of urge is exactly where saving it should be one press.
- **Nothing on the page while watching** (B1, owner): "I don't want it to bother me while I'm watching."
- **The bill — C4, the counter taking the hit** (owner). The extension takes the % itself; nobody types it.
- **When the tab is already closed, a page opens to take the bill** (D1's idea in C4's look, owner: "the board opens to take it, just not in that design; the design of C is good").
- **Can't afford it — the door is locked** (E1, owner). Save for later still works from a locked door.
- **The toolbar button — points and today** (F1, owner).
- **Save for later — the extension's own list, not YouTube's Watch later** (owner: "I don't use it"). A save button on every video, and a "Saved for later" section written into YouTube's home page, the way the owner's Panki extension writes its own sections there — and none of Panki's other sections. Panki is only a reference for the look: it runs on Chrome, this on Firefox, and the two never meet (owner: "2 separate things").
- **Settings for the server and signing in** (owner): where the board is, and how the extension proves it's the owner.
- **Proposal — the extension signs in with its own key**, made and revoked in the board's Settings for the account it belongs to, never the account's password or the board's cookie.
- **Proposal — the extension picks which timed reward it charges** in its settings, so the board never names a site (prime directive 1); the charge is the existing timed purchase with `minutes`. No second pricing rule.
- **Proposal — with no server set, it runs on a pretend balance**, so it can be tried before it's connected (the owner earlier: "don't connect to the real API yet").
- **It stays installed by being signed privately by Mozilla** (owner, 2026-11-23): uploaded as unlisted ("on your own") from the owner's own Mozilla account, so release Firefox keeps it across restarts; a temporary add-on vanishes on every restart, which would be a quiet way to dodge it. Developer Edition, reloading by hand and Chrome were the alternatives.
- **Proposal — the saved list lives in the extension** (Firefox's own storage), not on the board, until there's a reason for the board to show it.

## The order (draft)

- [x] The extension on real YouTube, on a pretend balance: the door with its wait, Save for later on the door and on every video, the "Saved for later" home section, the bill, the locked door, the toolbar button. (Built 2026-11-23 in `apps/extension`; checked against a stand-in page, not yet on real YouTube. How it works: `PRODUCT.md` → "In Firefox", `ARCHITECTURE.md` → "The browser extension".)
- [x] Its settings: the server's address and the key; the board makes and revokes a key per account, and accepts it for the few calls the extension needs (the balance, the timed rewards, a purchase). (Built 2026-11-23: Settings → Browser extension, `/api/extension-key`, `/api/extension`.)
- [ ] Signed privately on the owner's Mozilla account, so it stays installed (steps in `apps/extension/README.md`).
- [ ] The owner uses it for real and says what to change.

## Open

- **What "the end" is** — built as the proposed default, for the owner to judge by using it: time counts only while a YouTube tab is in front and a video (or an ad) is playing, and the visit ends when the tab closes or leaves YouTube.
- **Points running out mid-video** — built as: the video stops at the door, locked ("That's all your points buy."), so the bill never asks for more than there is (the board refuses a purchase it can't cover). The engineer's call, extending E1; the owner hasn't seen it.
- **Dodging the dodge-blocker** — the extension can be switched off in two clicks, and it doesn't see the phone or other browsers. Proposed: the board shows when the extension last checked in; the phone is out of scope for now.
- **A 50-second peek is free** — the shop rounds minutes down (`minutesOn`): keep it, or round up for the extension? (Raised by the engineer.)
