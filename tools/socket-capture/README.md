# Combat capture — step by step

This records the real damage numbers the game server sends your browser, and loads them into the
app, which turns them into a report. No guessing, no reading the chat window.

**It only listens.** It never sends anything to the game, never clicks, never plays for you.

You need to do three things, in this order:

1. Start the app on your PC
2. Install the browser add-on (once, ever)
3. Reload the game, press **▶**, and hunt

Steps 1–2 take about five minutes the first time. After that, every capture is one button press.

---

## Step 1 — Start the app

Open a terminal in the project folder and run:

```bash
make dev
```

That brings up Postgres, the API on `http://127.0.0.1:3000` and the app on `http://localhost:5173`.
**Leave this terminal open** — the API is what holds the recording and writes the capture.

There is no separate recorder process any more, and no file to load by hand afterwards. Pressing
**■** ends with the capture already in the database.

---

## Step 2 — Install the browser add-on (once)

### 2a. Install Tampermonkey

If you don't already have it: [Tampermonkey on the Chrome Web Store](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) → **Add to Chrome**.

Tampermonkey is a manager for small scripts that run on specific websites. Ours runs only on
`baiakidle.com`.

### 2b. Turn on Developer mode ⚠️

**This is the step everyone misses, and nothing works without it.**

1. Go to `chrome://extensions`
2. Top-right, flip **Developer mode** to ON
3. Reload the game tab afterwards

Chrome silently refuses to run user scripts without this. No error, no warning — it just does
nothing, which looks exactly like the script not being installed.

### 2c. Add our script — pick **one** of two installs

There are two ways to install it, for two different machines. **Only one may be enabled at a time.**
Both match `https://baiakidle.com/*`, so two enabled copies both run: two panels, two recorders, two
posts per frame. If you set up the second, switch the first off in the dashboard.

#### Track `main` — for hunting

Install once and never think about it again. Updates arrive on their own.

1. Open the raw file:
   [`baiak-socket-capture.user.js`](https://raw.githubusercontent.com/LucasSGomide/baiak-idle-optimizer/main/tools/socket-capture/baiak-socket-capture.user.js)
2. Tampermonkey recognises it and offers an install page → **Install**
3. Reload the game tab

That's it. The script carries `@updateURL`/`@downloadURL` pointing at that same raw file, so
Tampermonkey re-checks it periodically and pulls anything newer. Updates land on the next page
reload, never mid-hunt.

#### Local file — for editing the script

Point Tampermonkey at your working copy so a one-line change is live on reload, with nothing pasted
into the dashboard.

1. `chrome://extensions` → Tampermonkey → **Details** → turn on **Allow access to file URLs**
2. Tampermonkey → **Dashboard** → **`+`** tab
3. Replace everything in the editor with a header-only stub — no body, just this, with the path
   changed to your checkout:

   ```js
   // ==UserScript==
   // @name         Baiak Idle — capture (LOCAL)
   // @namespace    tibia-idle
   // @version      0.0.0
   // @match        https://baiakidle.com/*
   // @match        http://baiakidle.com/*
   // @run-at       document-start
   // @grant        GM_xmlhttpRequest
   // @connect      127.0.0.1
   // @connect      localhost
   // @require      file:///home/you/dev/tibia-idle/tools/socket-capture/baiak-socket-capture.user.js
   // ==/UserScript==
   ```

4. **`Ctrl+S`** to save, then reload the game tab

The body is read from disk on every page load, so editing the file *is* deploying it. The `@require`
path is absolute and different on every machine, which is why it lives here and never in the
committed header.

This has to be a **separate** script from the tracking one: Chrome refuses *Allow access to file
URLs* for scripts installed **from a URL**, so a `@require file://` added to the auto-updating copy
would silently do nothing.

<details>
<summary>Why not TamperDAV or the Tampermonkey Editors extension?</summary>

Both work and both cost more than they save here. **TamperDAV** is a WebDAV daemon you have to keep
running just to sync one file. The **Tampermonkey Editors** extension moves editing to vscode.dev,
which is a step sideways when the file is already open in the repo. `@require file://` needs no
process and no second editor.
</details>

> **Already have an older copy installed?** Check the version in the Tampermonkey dashboard. If it
> is below **2.3.0**, the tracking install above replaces it — install from the raw URL and delete
> the old pasted script.
>
> Below 2.3.0 there is no `@updateURL`: those copies never update themselves, whatever you do, and
> the panel is the wider two-row layout with separate Record and Stop buttons. Below 2.2.0 there is
> no name field: runs record fine, but they arrive unnamed and have to be labelled afterwards on the
> captures screen. Below 2.0.0 there is no Record button at all — those versions post to a Python
> sink that no longer exists in this repo. 2.0.0 itself stops recording whenever you leave the tab.

---

## Step 3 — Reload the game, press ▶, and hunt

Open (or reload) **https://baiakidle.com/jogar/**.

The reload matters: the script has to be watching *before* the game connects. Reloading mid-hunt
interrupts it, so do this between hunts.

A small **Baiak capture** panel appears in the bottom-left corner of the page:

```
Baiak capture
[10]    —    [▶]
[name (optional)]
idle
```

- The number is the window length in **minutes**. 10 is the default.
- The middle is the countdown — `—` when nothing is running.
- The **name** is what this run is for — "tactics on", "respec A". Optional, and editable later on
  the captures screen, but naming it here is worth the two seconds: two runs of the same hunt ten
  minutes apart are otherwise indistinguishable in any listing.
- **▶ starts it.** The countdown then ticks down, the button becomes **■**, and the panel says how
  many frames it has sent.
- **■ ends it early.** Either way, when the window closes the API stores the capture, parses it and
  writes it to the database.

The button shows what the *API* says the window is doing, not what you last clicked — so if it still
reads ■, a window really is open somewhere.

The first time you press ▶, Tampermonkey may ask permission to talk to `127.0.0.1` — allow it.

**Nothing is recorded before you press ▶.** Whatever the script saw while you were setting up is
thrown away, so the capture starts at the button press.

**You can alt-tab, switch windows, or close the tab mid-hunt.** The deadline is the API's, not the
browser's. Leaving the tab does not stop the recording — the panel may briefly say
`API unreachable` while the browser has the tab asleep, and it keeps holding frames until it can
send them.

When it closes, the panel goes back to `idle` and the console prints what it turned into:

```
[baiak capture] window closed { uuid: '…', captureId: 12, alreadyLoaded: false }
```

Open `/captures` in the app to read it. Boss and trash waves are shown side by side rather than
averaged together.

You get:

- how much damage each character did, and each one's share of the party
- the split by element per character — i.e. how much is auto-attack vs spells
- your **real** crit rate, flagged as disputed because the game's bonuses panel disagrees with it
- what's hurting you, by element → which `Protect` imbuement to run
- healing done and received per character, and **mana restored** — whether your mana keeps up
- **xp/h and gold/h**, computed from time actually spent in waves rather than wall clock
- all of it split into **boss** and **trash**, because boss waves are 15.7% of combat events and
  averaging them in hides both

### Before and after a respec

This is the whole point: prove a build change actually helped.

1. Record a hunt on the old build
2. Respec, then hunt **the same place** — same window length, so the two are comparable
3. Record again
4. Open `/captures/compare` in the app and pick the two captures

The diff compares boss against boss and trash against trash, in rates rather than raw totals, and
warns at the top when the two are not comparable — a different hunt, a different party, a large
duration mismatch, or either capture flagged as spanning a build change.

---

## Something's wrong

### The panel says "API offline" or "API unreachable"

The script cannot reach `http://127.0.0.1:3000`. Check `make dev` is still running in Step 1's
terminal, and look for a Tampermonkey permission popup about `127.0.0.1`.

**If it was recording, it still is.** The API holds the window, not the page — being unable to ask
it means "don't know", not "it closed". Frames keep piling up in the page and go out as soon as it
can reach the API again.

### There is no panel at all

The script isn't running. Do Step 2b (Developer mode), check the script is enabled in the
Tampermonkey dashboard, then reload the game tab.

### It stopped recording while I was in another tab

Come back to the tab and read this in its console:

```js
__baiakCapture.stats
// { …, lastFrame: '2s ago', lastPost: '2s ago', awayGaps: [ … ] }
```

`lastFrame` and `lastPost` are the two clocks. If both are recent, nothing stalled. `awayGaps` has
one entry per trip away — leaving for another tab *or* another application both count:

```js
[{ awaySeconds: 240, framesWhileAway: 3812, bufferedOnReturn: 0, stillBuffered: 0,
   postedWhileAway: 3622, hidden: false }]
```

- **`framesWhileAway` above 0** — the game kept feeding us and nothing was missed. Read
  `bufferedOnReturn` next: that is how much was still waiting when you got back, and
  `stillBuffered` is how much is waiting a few seconds later. **Both near zero is the healthy
  case** — it means the frames went out while you were away rather than piling up. Every frame
  carries its own timestamp anyway, so even a late batch lands in the right place.
- **`framesWhileAway` is 0** — the game stopped sending while you were away. Nothing in this script
  can change that; keep the game in a visible, focused window for the length of the capture.

Ignore `postedWhileAway` on its own — a batch sent on the way out has not been acknowledged yet at
the moment you return, so it reads low even when nothing went wrong.

Either way, check the console for:

```
[baiak capture] the window closed with N frames still buffered
```

That is the one way this loses data: the window's deadline expired while the tab was asleep, so the
capture was finalised without the tail. Use a shorter window than the time you plan to be away, or
stay on the tab.

### The panel is there, but the counter never moves

Type this in the game tab's DevTools console (F12 → Console) and read what comes back:

```js
__baiakCapture.stats
```

| What you see | What it means | Fix |
|---|---|---|
| `sockets: 0`, `ignoredSockets: 0` | Running, but never saw the game connect | You loaded the page before saving the script — reload the game tab |
| `sockets: 0`, `ignoredSockets` above 0 | It saw connections but skipped them all | The game changed its socket address. Read `stats.ignoredUrls` and send it to Claude — one line in the script needs updating |
| `postFailures` above 0 | Recording fine, but can't reach the API | As "API offline" above |
| `decodeErrors` above 0 | The game changed its data format | Tell Claude — see `internals.md` |

Nothing is lost while you fix a brief outage: the script keeps up to 50,000 events and retries.
**Don't reload the tab** while the window is open, though — that throws away whatever has not been
sent yet, and the window keeps running without you. Leaving the tab is fine; reloading it is not.

Other useful console commands:

```js
__baiakCapture.window        // what the API says the window is doing
__baiakCapture.combatlog(5)  // peek at the last 5 combat messages
__baiakCapture.fx(10, 'cd')  // watch your rotation fire, spell by spell
__baiakCapture.stats.byFx    // what the fx channel is carrying, by subtype
__baiakCapture.flush()       // send everything buffered, right now
```

Check the API from a terminal any time:

```bash
curl -s http://127.0.0.1:3000/captures/recording
```

---

## The files here

| File | What it is |
|---|---|
| `baiak-socket-capture.user.js` | The browser add-on script — installed from the raw URL, or read from disk via `@require` |
| — | The recording, storage and report are the app's — there is no local recorder process |
| `selftest.mjs` | For developers: `node selftest.mjs` checks the decoder and the recorder gate |
| `version-guard.sh` | For developers: the pre-commit hook that refuses a change with a stale `@version` |
| `internals.md` | For developers: how the game's data format works |
| `captures/` | Only `selftest.mjs`'s sample lands here. Not committed to git |

## What stands between a push and your browser

The tracking install follows `main` directly. There is no release step and no review step: a merged
change reaches every hunting machine on its next page reload. Two things keep that honest, and both
are in the local gate —

- `node tools/socket-capture/selftest.mjs` runs in `make check-fast`. It loads this exact file,
  feeds it real frame shapes and asserts the recorder posts nothing outside a window.
- `version-guard.sh` runs as a lefthook pre-commit job and refuses a commit that changes the script
  without raising `@version`. Without it, a change ships to nobody and fails silently — which is
  precisely what happened when the name field went out at 2.1.2.

An auto-updated script can still be *ahead of your API*: fields it sends that the API does not know
are stripped by `ValidationPipe({ whitelist: true })` without an error, so the symptom is a missing
value rather than a failure. If something the panel offers does not show up in a capture, pull the
repo and restart `make dev`.

## Rules this respects

- **Listens only.** It never sends a game command, never bids, never buys, never plays for you.
- The only thing it talks to is the tibia-idle API on your own machine.
- It never touches your account API or your login token.
- Installing or updating it needs a page reload, which interrupts a hunt — so do it between hunts.
  Auto-update never swaps the script out from under a running capture.
