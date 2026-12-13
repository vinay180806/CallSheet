# 🎬 Call Sheet

A tiny call sheet for one shoot day. Enter the date, location and general call, add scenes and cast, and get a clean, phone-friendly sheet in time order that you can share as a link or print.

**Live:** _add your GitHub Pages / Netlify URL here_

## What it does

- **Shoot day:** production name, date, location, general call time, notes.
- **Scenes:** scene number, short description, time.
- **Cast:** name, character, call time. A blank call time means "as per general call".
- **Call sheet view:** general call and location up top, then a *running order* (every call and scene in one time-ordered list), then scene and cast tables, each sorted by time. Location links to maps.
- **Saves in the browser** (`localStorage`) as you type. No sign-in, no server.
- **Share:** "Share link" puts the whole sheet in the URL (`#s=…`), so anyone can open it on their phone without an account and without your browser's storage. Uses the native share sheet on phones and copies the link on desktop. A person opening a link can "Copy to my editor" to make their own edits.
- **Print / PDF:** a print stylesheet hides the controls and gives a black-and-white sheet.
- **Paste a scene list:** paste plain text, one scene per line, and it fills in the scenes:

  ```
  Sc 4 - INT. KITCHEN - Maya finds the letter - 9:30am
  12A | Rooftop chase | 14:00
  Scene 7: Car interior, night 6 p.m.
  ```

## Run it

No build step and no dependencies. Any static file server works (ES modules don't load over `file://`):

```bash
python -m http.server 5173     # then open http://localhost:5173
```

Tests (Node 20+, built-in test runner, nothing to install):

```bash
npm test
```

## Code tour

| File | What's in it |
| --- | --- |
| `index.html` | The two views: editor and call sheet. |
| `src/core.js` | Pure logic with no DOM: time parsing/formatting, sorting, building the sheet view, the scene-list parser, share-link encode/decode, and `sanitizeSheet`, which cleans anything loaded from storage or a link. |
| `src/app.js` | UI: state, autosave, rendering, hash routing (`#edit`, `#sheet`, `#s=…`), share and print. |
| `styles.css` | Layout, phone breakpoint, print styles. |
| `tests/core.test.js` | 10 unit tests for `core.js`. |

Design choices:

- **Vanilla JS, no framework.** It's two screens and a few lists; a framework would add more setup than it saves, and it deploys anywhere as static files.
- **Logic separate from the DOM**, so the parts most likely to break (time parsing, ordering, links) are unit-tested in Node.
- **Times are stored as `HH:MM`** (what `<input type="time">` gives) and shown as `7:30 AM`. Items without a time sort last and show "TBC".
- **Shared data is untrusted:** everything is rendered with `textContent` (never `innerHTML`), and links go through `sanitizeSheet`.
- **Share via URL, not a backend:** keeps "no sign-in, no server" while still letting a whole crew open the sheet. The trade-off is that a link is a snapshot: edits after sharing need a new link.

## Deploy

It's static files, so any of these work:

- **GitHub Pages:** push to GitHub → Settings → Pages → Deploy from branch → `main` / root.
- **Netlify / Vercel:** import the repo; no build command, publish directory `.`.

## Submission notes

- **AI tools used:** _fill in: e.g. Claude Code for scaffolding the app, writing the parser and tests, and checking the layout in a browser at phone size._
- **One thing fixed by hand:** _fill in._
- **What I cut:** a real LLM for the paste helper (it's a rule-based parser, so it needs no API key and can't leak one from a public static site); multiple shoot days; crew departments; live-updating shared sheets (links are snapshots); drag-to-reorder.
- **What I'd do next:** a small serverless function calling an LLM for messy scene lists (with the rule-based parser as fallback); a short read-only link stored server-side so edits reach everyone; crew list by department; weather and sunrise/sunset for the date and location; nearest hospital on the sheet.
- **Hours:** _fill in._
