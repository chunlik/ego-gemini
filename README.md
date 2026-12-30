<img src="docs/banner-ego-gemini.svg" alt="ego-gemini · ego lite × Google Gemini Decision 2" width="100%" />

# ego-gemini

**English** | [繁體中文](README.zh-TW.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Backend: Gemini Decision 2](https://img.shields.io/badge/backend-gemini--decision--2-4285F4.svg)](https://ai.google.dev/gemini-api/docs)

`ego-gemini` is an open-source agent skill for [ego lite](https://lite.ego.app/) (`ego-browser`). It hands multi-step browser work — filling forms, choosing filters, opening menus, and finding rows, cards, or links by name — to Google's **`gemini-decision-2` Decisions API**: one direct call to Google's official REST API per step selects the operation and target, and ego executes it. Reading, extraction, screenshots, login, and free text remain plain ego-browser calls.

- Calls Google's Gemini Decisions API directly, with support for a Google AI Studio API key and free-tier quota (actual model availability, quota, and billing follow Google's official terms).
- No TypeSafe, ZenMux, or other third-party aggregator in the path.
- No new runtime dependencies; it uses Node's built-in `fetch`.

## How It Works

ego executes; Google Gemini Decision 2 decides. Each step:

1. ego-browser captures a page snapshot.
2. Interactive elements are numbered: accessibility refs (`@N`) plus DOM-discovered `dN` elements.
3. The loop calls `POST https://generativelanguage.googleapis.com/v1beta/decisions` directly with `model: "gemini-decision-2"` and `x-goog-api-key`.
4. One decision chooses both the operation and its target; ego then clicks, fills, or selects.

```text
@2  textbox   "Customer name"
@5  button    "Apply filters"
d1  div       "member card G18655"
```

The `dN` detector fills in clickable `div` cards, `cursor:pointer` widgets, iframe content, and shadow content that snapshots often miss. `done` is only the model's claim; the caller's `verify` callback decides whether the goal was actually reached.

## Credits / Upstream

- This project is a fork of [ZephyrDeng/ego-jev](https://github.com/ZephyrDeng/ego-jev) by [ZephyrDeng](https://github.com/ZephyrDeng). It retains the upstream `ego(lite)` browser-control loop, `dN` element detection, and safety-escalation architecture, adapted to call Google Gemini Decision 2 directly.
- The original project's upstream acknowledgements are preserved here as well:
  - [browser-use/jev-ultrafast](https://github.com/browser-use/jev-ultrafast) — the upstream project that inspired this step-by-step decision loop.
  - [ego lite](https://lite.ego.app/) (Citro Labs) — the browser and `ego-browser` tooling this skill drives.
- The original MIT license and ZephyrDeng copyright notice are preserved unchanged in [LICENSE](LICENSE). Derivative modification details and credits are in [NOTICE](NOTICE).

## Key Differences from Upstream ego-jev

| Area | This fork (`ego-gemini`) |
| --- | --- |
| Decision backend | Calls Google's REST API directly (`gemini-decision-2`), with no third-party aggregator. |
| Dependencies | Uses Node's built-in `fetch`; zero new external runtime dependencies. |
| Option cap | When a choice has more than 255 options, in-viewport candidates are kept first, then higher-priority leading options, while preserving `none` / `page` / `unlabeled` fallbacks. |
| `noul` bounds | Handles the full inclusive `[0, 1]` range, including exact `0` and `1`, without NaN or boundary errors. |
| Screenshot / Box locate | The direct API has no Box coordinate-locate format; `screenshot: true` safely downgrades to `escalate` so the caller AI can use native ego-browser tools. |
| Windows config files | Paths are built with `os.homedir()` and `path.join()`, with full support for Windows paths, UTF-8 BOM, CRLF, comments, quotes, and `export GEMINI_API_KEY=...`. |
| Key compatibility | Reads `GEMINI_API_KEY` and `.config/ego-gemini/secrets.env` as primary sources; the old `.config/ego-jev/secrets.env` remains only as a compatibility fallback. |

## Quick Start

### 1. Prerequisites

- [ego lite](https://lite.ego.app/) installed and onboarded (provides the `ego-browser` command and the `ego-browser` skill).
- A Google AI Studio Gemini API key. Create one at [Google AI Studio API keys](https://aistudio.google.com/app/apikey). Never commit it to version control or paste it into chat.

### 2. Install the Skill

Use any one of these methods:

```bash
# skills CLI
npx skills add chunlik/ego-gemini
```

```bash
# GitHub CLI
gh skill install chunlik/ego-gemini
```

```bash
# skillshare (install into the global source, then sync to agent targets)
skillshare install chunlik/ego-gemini -g
skillshare sync -g
```

### 3. Configure `GEMINI_API_KEY`

The recommended location is `.config/ego-gemini/secrets.env` under your home directory. The file is parsed as simple assignments and is never executed or sourced.

**Windows PowerShell**

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.config\ego-gemini" | Out-Null
@'
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
'@ | Set-Content -Encoding UTF8 "$env:USERPROFILE\.config\ego-gemini\secrets.env"
```

**macOS / Linux**

```bash
mkdir -p ~/.config/ego-gemini
cat > ~/.config/ego-gemini/secrets.env <<'EOF'
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
EOF
chmod 600 ~/.config/ego-gemini/secrets.env
```

You can also set the `GEMINI_API_KEY` environment variable. Key lookup order, evaluated in the actual `ego-browser nodejs` runtime that makes the request:

1. Explicit `opts.apiKey`
2. Environment variable `process.env.GEMINI_API_KEY`
3. `<home>/.config/ego-gemini/secrets.env`
4. `<home>/.config/ego-jev/secrets.env` (compatibility fallback for the upstream layout only)

Both files accept UTF-8 BOM, Windows CRLF, comment lines, single or double quotes, and either `GEMINI_API_KEY=...` or `export GEMINI_API_KEY=...`. Blank environment values are skipped. Keys are never printed; any resolved key in backend error messages is replaced with `[redacted]`.

### 4. Run Preflight Before Browser Work

Before creating a TaskSpace or navigating a Page, check configuration inside the `ego-browser nodejs` runtime. `SKILL_DIR` is the absolute directory containing `SKILL.md`:

```js
const { join } = await import("node:path");
const { pathToFileURL } = await import("node:url");
const { preflightJev } = await import(
  pathToFileURL(join(SKILL_DIR, "scripts", "jev-loop.ts")).href
);
const backendOptions = {}; // reuse any backend options supplied by the task
const ready = await preflightJev(backendOptions);
console.log({ ...ready, next: ready.ok ? "continue_jev" : "pause_jev" });
```

`preflightJev` only reports whether credentials resolve and which backend is selected. It sends no model request and never exposes the key. If `ready.ok === false`, pause the loop and ask the user once whether they want to configure `GEMINI_API_KEY`, identify an existing configuration location, or continue with plain ego-browser for the same goal. While waiting, do not create a TaskSpace, navigate, retry, or poll.

### 5. Run the Decision Loop

```js
const { join } = await import("node:path");
const { pathToFileURL } = await import("node:url");
const { runJevLoop } = await import(
  pathToFileURL(join(SKILL_DIR, "scripts", "jev-loop.ts")).href
);
const result = await runJevLoop(page, {
  ...backendOptions,
  goal: userGoal,
  values: providedValues,
  verify: verifyUserGoal,
});
```

- `result.status` is one of `done`, `escalate`, `blocked`, or `max_steps`.
- `record: true` is opt-in and records only network-request and cookie metadata. Ask the user once before the first loop of a task.
- `debugDir: "/abs/dir"` is opt-in and writes a local `report.html` plus per-step screenshots and candidate overlays. `debugDir` screenshots stay local and are never sent to Gemini.
- Full options, thresholds, and timing details are in [skills/ego-gemini/reference.md](skills/ego-gemini/reference.md).

## Practical Safety Boundaries

- **No automatic login, payment, upload, deletion, or CAPTCHA solving.** Sensitive actions such as pay, delete, upload, or confirm escalate back to the user.
- **Escalate when uncertain.** Low confidence, missing targets, free text, repeated actions, timeouts, missing keys, or unsupported `screenshot` / Box locate requests hand control back.
- **Never auto-modify real configuration or request plaintext keys.** Credentials are configured locally by the user through a secure channel; preflight only checks resolvability, not key validity or Google service health.
- **Verification decides completion.** The model's `done` is only a claim; the caller's `verify` or observed page state determines success.
- **Recording and debugging require explicit consent.** `record` is off by default, and `debugDir` reports stay local.

## Upstream Benchmark Data (Benchmark / Eval)

`docs/bench/` retains **upstream ego-jev original baseline data** from the TypeSafe Jev era, including latency measurements and recorded pages. It is not a measurement of this fork's direct Google Gemini Decision 2 backend. Details, historical commands, and limitations are documented in [docs/bench/README.md](docs/bench/README.md). Actual latency and cost for this fork depend on Google's API, model version, quota, and network conditions.

## Demo (Upstream ego-jev Original Demo)

The animation below is the original upstream ego-jev demo, illustrating the loop: snapshot → number interactive elements → decide operation and target → ego executes. This fork has replaced the decision backend with Google Gemini Decision 2.

<img src="docs/demo.gif" alt="ego-gemini loop: snapshot, number elements, decide operation and target, ego fills and clicks" width="100%" />

([docs/demo.mp4](docs/demo.mp4) is a higher-quality version.)

## FAQ

**Do I need a third-party aggregator?**
No. Use a Google AI Studio `GEMINI_API_KEY` to call Google's official Gemini Decisions API directly.

**What else do I need besides ego lite?**
The installed `ego-browser` skill and a `GEMINI_API_KEY`. ego-gemini starts by running `ego-browser skill` for the guide and replaces only the per-step "which element" decision.

**Will it type free text on its own?**
No. It fills only values supplied in `values`; if no matching value exists, it escalates instead of inventing data. Free text belongs to the planner.

**Does it work with browsers other than ego lite?**
No. It drives ego-browser's TaskSpace/Page API. For a standalone browser agent with a similar loop, see [browser-use/jev-ultrafast](https://github.com/browser-use/jev-ultrafast).

## Maintenance and Tests

`npm run typecheck` and `npm test` are local regression gates using mocked Pages/network and require no API key. The bundled `scripts/selftest.mjs` requires a real ego-browser connection, creates a TaskSpace, and visits an external site; run it only for an explicit test or demo request. See [reference.md](skills/ego-gemini/reference.md#maintenance-tests) for details.

## License

[MIT](LICENSE). The original copyright and license notices are retained from upstream [ZephyrDeng/ego-jev](https://github.com/ZephyrDeng/ego-jev); derivative details and credits are in [NOTICE](NOTICE).
