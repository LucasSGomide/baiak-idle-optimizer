# Combat capture — step by step

This records the real damage numbers the game server sends your browser, and loads them into the
app, which turns them into a report. No guessing, no reading the chat window.

**It only listens.** It never sends anything to the game, never clicks, never plays for you.

You need to do four things, in this order:

1. Start the recorder on your PC (a small Python program)
2. Install the browser add-on (once, ever)
3. Reload the game and check it says "installed"
4. Hunt, then load the capture and run the report

Steps 1–3 take about five minutes the first time. After that, every capture is just steps 1, 3 and 4.

---

## Step 1 — Start the recorder

Open a terminal in the project folder and run:

```bash
make socket-capture
```

You should see:

```
[sink] listening on http://127.0.0.1:8787/ingest
[sink] writing to /home/.../tools/socket-capture/captures
[sink] will record 15m00s from the first combat frame — reload the game tab now
[sink] ctrl-c to stop
```

**Leave this terminal open.** If you close it, recording stops. Everything else happens in the
browser.

It records a fixed **15-minute window**, and the clock only starts when the first combat frame
arrives — so the time you spend on steps 2 and 3 costs you nothing. When the window closes it drops
an `.ndjson` file in `captures/`; turning that into numbers is Step 4.

```bash
make socket-capture duration=30m  # longer window — better for rare procs
```

> This program does nothing but sit there and write to a file. It is not connected to the game.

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
nothing, which is exactly what "sink is up but no sessions" looks like.

### 2c. Add our script

1. Open the file `tools/socket-capture/baiak-socket-capture.user.js` in any text editor
2. Select **all** of it and copy (`Ctrl+A`, `Ctrl+C`)
3. Click the Tampermonkey icon in Chrome → **Dashboard**
4. Click the **`+`** tab (Create a new script)
5. Select everything already in the editor and delete it, then paste ours
6. **`Ctrl+S`** to save

The script should now show in the dashboard list, named *"Baiak Idle — Colyseus socket capture"*,
with its toggle **enabled** (green).

> **Already have an older copy installed?** Re-paste it (same steps, over the existing script) if
> yours shows a version below **1.3.0** in the dashboard. 1.3.0 is what records your rotation, attack
> speed and mana — an older script still captures damage, but those sections come out empty.

---

## Step 3 — Reload the game and check

Open (or reload) **https://baiakidle.com/jogar/**.

The reload matters: the script has to be watching *before* the game connects. Reloading mid-hunt
interrupts it, so do this between hunts.

Now check it's alive. Press **F12** to open DevTools, click the **Console** tab, and look for:

```
[baiak capture] installed · session 2026-07-25T... · sink http://127.0.0.1:8787/ingest
```

Then look at your Step 1 terminal. Within a few seconds of the game connecting it should print:

```
[sink] capturing session 2026-07-25T... -> /home/.../captures/2026-07-25T....ndjson
[sink] +   2 (total      2) meta=2
```

**If you see both of those, you're recording.** Go hunt. If not, jump to
[Something's wrong](#somethings-wrong).

---

## Step 4 — Load it and get your report

Hunt. When the 15 minutes are up the recorder stops on its own:

```
[sink] window complete — 4108 combat frames
[sink] wrote tools/socket-capture/captures/2026-07-25T00-43-35-484Z.ndjson
```

Load that file into the database, then render it:

```bash
make capture-load file=tools/socket-capture/captures/2026-07-25T00-43-35-484Z.ndjson
make capture-report id=1                        # the capture id the load printed
make capture-report id=1 label=post-respec      # name the run after what changed
```

`capture:report` writes `measurements/{date}-{hunt}[-{label}].md`. The name comes out of the capture
itself — the date you played and the hunt the game named. If a file with that name already exists
(same hunt, same day) it stops rather than overwrite; re-run with `label=` to say what was different.
Measurements are appended to, never rewritten.

The same numbers are on screen at `/captures` in the app, where boss and trash waves are shown side
by side rather than averaged together.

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

1. Capture a hunt on the old build, load it, and report it with `label=pre-respec`
2. Respec, then hunt **the same place** — same window length, so the two are comparable
3. Capture, load and report again with `label=post-respec`
4. Open `/captures/compare` in the app and pick the two captures

The diff compares boss against boss and trash against trash, in rates rather than raw totals, and
warns at the top when the two are not comparable — a different hunt, a different party, a large
duration mismatch, or either capture flagged as spanning a build change.

---

## Something's wrong

Type this in the game tab's DevTools console (F12 → Console) and read what comes back:

```js
__baiakCapture.stats
```

| What you see | What it means | Fix |
|---|---|---|
| `__baiakCapture is not defined` | The script isn't running at all | Step 2b (Developer mode), then check the script is enabled in the dashboard, then reload |
| `sockets: 0`, `ignoredSockets: 0` | Running, but never saw the game connect | You loaded the page before saving the script — reload the game tab |
| `sockets: 0`, `ignoredSockets` above 0 | It saw connections but skipped them all | The game changed its socket address. Read `stats.ignoredUrls` and send it to Claude — one line in the script needs updating |
| `postFailures` above 0 | Recording fine, but can't reach the recorder | Look for a Tampermonkey permission popup asking about `127.0.0.1` and allow it. Also check the recorder from Step 1 is still running |
| `frames` above 0, `posted` above 0, but the terminal is silent | Wrong port | The recorder must be on **8787** (the default). Don't pass `--port` unless you also change `sink` in the script |
| `decodeErrors` above 0 | The game changed its data format | Tell Claude — see `internals.md` |

Nothing is lost while you fix things: the script keeps up to 50,000 events in the page and retries.
Once the recorder is back, run `__baiakCapture.flush()` in the console to push them through — but
**don't reload the tab first**, that throws them away.

Other useful console commands:

```js
__baiakCapture.combatlog(5)   // peek at the last 5 combat messages
__baiakCapture.fx(10, 'cd')   // watch your rotation fire, spell by spell
__baiakCapture.stats.byFx     // what the fx channel is carrying, by subtype
__baiakCapture.flush()        // send everything buffered, right now
```

Check the recorder from a terminal any time:

```bash
curl -s http://127.0.0.1:8787/health
```

`sessions: {}` means it has received nothing yet.

---

## The files here

| File | What it is |
|---|---|
| `baiak-socket-capture.user.js` | The browser add-on script you paste into Tampermonkey |
| `sink.py` | The recorder from Step 1 |
| — | The report itself is the app's: `make capture-load` then `make capture-report` |
| `selftest.mjs` | For developers: `node selftest.mjs` checks the decoder still works |
| `internals.md` | For developers: how the game's data format works |
| `captures/` | Your recordings land here. Not committed to git |

## Rules this respects

- **Listens only.** It never sends a game command, never bids, never buys, never plays for you.
- It never touches your account API or your login token.
- Installing or updating it needs a page reload, which interrupts a hunt — so do it between hunts.
