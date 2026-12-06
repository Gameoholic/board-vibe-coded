# The Board, in Firefox

Puts the board's shop between you and YouTube. Every video stops at a door that says what a minute costs and
what you have, with Watch locked for a few seconds, Save for later, and Not now. Time counts while a video
plays in the tab in front. When the tab closes or leaves YouTube, the whole minutes are bought from the board,
and a page opens where you watch your points take the hit. Saved videos are in "Saved for later" at the top of
YouTube's home page. The toolbar button shows your points, this visit and today.

Until it's connected to a board, it runs on pretend points (4.2%, at 0.05% a minute), set in its settings.

## Build it

From the repo root:

```bash
pnpm install
pnpm build
```

The extension is `apps/extension/dist/`. Its tests: `pnpm --filter extension run test`.

## Try it now (until Firefox restarts)

1. Open `about:debugging` in Firefox → **This Firefox** → **Load Temporary Add-on…**
2. Pick `apps/extension/dist/manifest.json`.

A temporary add-on is gone the next time Firefox starts, which is why it gets signed.

## Keep it installed: sign it privately with Mozilla

Release Firefox only keeps an add-on Mozilla has signed. Signing it "on your own" (unlisted) is free, private
(nobody can find it), and checked automatically, usually within minutes.

1. Make a free account at https://addons.mozilla.org (Log in → Sign up).
2. Zip what's inside `apps/extension/dist/`, so `manifest.json` sits at the top of the zip and not inside a folder:
   select everything in `dist`, right-click → **Send to** → **Compressed (zipped) folder**.
3. Go to https://addons.mozilla.org/developers/addon/submit/distribution, choose **On your own**, and upload the zip.
4. When it's signed, download the `.xpi` it gives you, and open it in Firefox (or `about:addons` → the gear →
   **Install Add-on From File…**). It stays installed from then on.

Each new version needs signing again: raise `version` in `static/manifest.json`, build, zip, and upload it as a
new version of the same add-on (Developer Hub → the add-on → **Upload New Version**).

## Connect it to the board

1. On the board: **Settings → Browser extension → Make a key**, and copy it. You only see it once.
2. In the extension: the toolbar button → **Settings**. Put in the board's address and the key, and press
   **Connect**. Firefox asks once to let it reach that address.
3. Pick which timed reward videos are bought as. The board needs one: a repeatable reward in its shop, paid
   **Per minute**.

Revoking the key in the board's Settings stops the extension at once. Making a new key replaces the old one.

## What it keeps

Everything is in Firefox's storage for the extension: the settings, the saved list, the visit in progress and
the last two weeks of bills. It only ever talks to YouTube's page and the board's address you give it.
