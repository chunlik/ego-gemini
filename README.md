<img src="docs/banner.svg" alt="ego-gemini · ego lite × Google Gemini Decision 2" width="100%" />

# ego-gemini

[![skills.sh](https://skills.sh/b/ZephyrDeng/ego-jev)](https://skills.sh/ZephyrDeng/ego-jev)
[![release](https://img.shields.io/github/v/release/ZephyrDeng/ego-jev)](https://github.com/ZephyrDeng/ego-jev/releases)
[![license](https://img.shields.io/github/license/ZephyrDeng/ego-jev)](LICENSE)

Every step your agent takes on a page costs a full LLM turn — seconds of
reasoning before each click.

When I drive multi-step tasks in ego lite — filling a form, setting filters,
clicking through menus — the agent pauses before every step: read the
snapshot, reason, then act. A ten-step task means ten LLM turns. Then I saw
[jev-ultrafast](https://github.com/browser-use/jev-ultrafast) run the same
kind of loop standalone — Zürich → London on Google Flights in 7.1 s — and
ported that inner loop into ego lite, so the agent keeps your real browser,
your sessions and your logins.

## How it works

ego executes; Google Gemini Decision 2 decides. Each step: snapshot → number
the interactive elements → one direct Google Decisions API call
(`POST https://generativelanguage.googleapis.com/v1beta/decisions`, model
`gemini-decision-2`) picks the operation *and* its target in the same request
→ ego clicks, fills or selects.

```text
@2  textbox   "Customer name"
@5  button    "Apply filters"
d1  div       "member card G18655"
```

Per step: ~300–550 ms for the decision, ~11K input tokens ≈ $0.0005. The
alternative is a full LLM turn — seconds of reasoning plus a screenshot.

Measured on a 7-step form task (3 runs, all verified, ~5.5 s wall): Jev
decides in a median ~270 ms. One bare LLM call over the same snapshot takes
~1.0 s (Haiku 4.5), ~1.4 s (Sonnet 4.5) or ~2.8 s (GPT-5 mini), before any
agent overhead. Method and raw data: [`docs/bench`](docs/bench/README.md).

What it also does:

- **Finds elements the snapshot misses.** `dN` entries cover `div` cards,
  `cursor:pointer` widgets, iframe and shadow content that never get a11y
  refs — the clickables that usually make a loop give up.
- **Escalates instead of guessing.** Pay, delete, upload, confirm, login
  pages, free text, low confidence and repeated actions all hand control back
  to you, in English and 中文. `done` is a claim; your `verify` decides.
- **Checks configuration before browser work.** A safe preflight resolves
  credentials without a model request. Missing credentials pause Jev before
  browser work; the agent asks once about secure local setup, an existing
  configuration location or plain ego-browser for the same user goal.
- **Records what happened, only if you ask.** Opt-in `record` captures the
  XHR/fetch requests each step triggered plus a cookie before/after diff, with
  headers, bodies and cookie values off and query tokens redacted by default.
  The agent asks before the first run; off unless you say yes.
- **Shows why it chose what it did.** Opt-in `debugDir` writes a live,
  auto-refreshing `report.html`: each step's screenshot with candidate,
  target and locate-box overlays next to every answer's probabilities.
- **Never hangs.** A whole-run `deadlineMs` (120 s) and a per-operation
  `pageTimeoutMs` (15 s) turn a stuck page or backend into an `escalate`
  with a timeout reason.

What it never does: Jev does not type free text and does not touch login,
payment or captcha. The direct Google Gemini Decision 2 API has no Box
coordinate-locate format, so `screenshot: true` safely returns `escalate`
with a clear reason for the caller AI to handle with native ego-browser tools.
Everything else comes back to the agent that called it.

## Demo

This author demo illustrates the mechanics. Ordinary tasks use the user's
goal, URL/existing Page and supplied values; ask a minimal clarification if
the goal or starting target is missing. Run examples or demos only when the
user explicitly requests a test/demo, including when no backend key is set.

Four Jev decisions on a live form — each step numbers the elements, picks an
operation and target in one call, then ego executes it:

<img src="docs/demo.gif" alt="ego-gemini loop: snapshot, number elements, Jev picks op and target, ego fills and clicks" width="100%" />

([`docs/demo.mp4`](docs/demo.mp4) for a crisper version.)

## Use

1. Install the skill:

   ```bash
   npx skills add ZephyrDeng/ego-jev
   ```

   Claude Code plugin and `gh skill install ZephyrDeng/ego-jev` work too.

2. Put `GEMINI_API_KEY` from Google AI Studio in the runtime environment,
   or in `~/.config/ego-gemini/secrets.env` (preferred) / 
   `~/.config/ego-jev/secrets.env` (`GEMINI_API_KEY=xxx` or
   `export GEMINI_API_KEY=xxx`; quotes, comments and Windows CRLF are
   supported). On Windows this is `<USERPROFILE>\.config\ego-gemini\secrets.env`
   first, then `<USERPROFILE>\.config\ego-jev\secrets.env`.

3. In `ego-browser nodejs`, run preflight **before** creating a TaskSpace or
   navigating a Page. It uses the same credential lookup as the real backend
   and returns only readiness, route and safe guidance, never the key:

   ```js
   const { join } = await import("node:path");
   const { pathToFileURL } = await import("node:url");
   const { preflightJev } = await import(
     pathToFileURL(join(SKILL_DIR, "scripts", "jev-loop.ts")).href
   );
   const backendOptions = {}; // use the task's supplied options, if any
   const ready = await preflightJev(backendOptions);
   if (ready.ok) {
     console.log({ ...ready, next: "continue_jev" });
   } else {
     console.log({ ...ready, next: "pause_jev" });
   }
   ```

   Handle `ready.ok: false` by pausing the Jev branch and asking the user once
   whether they want to configure a `GEMINI_API_KEY` securely on this
   machine, can identify an existing configuration location, or prefer plain
   ego-browser. Never request or print a plaintext key or automatically
   change real configuration. While awaiting the answer, create no TaskSpace
   or Page, navigate no Page, make no model request and do not poll or retry.
   If the user has already explicitly refused configuration or selected the
   fallback, reuse that choice without asking again. Continue fallback with
   the same user goal, URL/Page, supplied values and any existing TaskSpace
   and ownership; do not switch to an author test page.

   When the user says a key already exists or is now configured, use the
   supported [lookup](skills/ego-gemini/reference.md#backend-and-keys) without
   exposing its value. Recreate any cached `makeAsk` instance or use fresh
   backend options, then rerun preflight in the actual `ego-browser nodejs`
   runtime; shell configuration alone may not reach it. Continue to step 4
   only after `ready.ok: true`; otherwise keep Jev paused and report safe
   guidance without repeating the question or busy waiting. Preflight only
   checks whether `GEMINI_API_KEY` resolves, not its validity or Google API
   availability.

4. Create/resume the task's one TaskSpace and starting Page under the
   `ego-browser` ownership rules, using the user's target. Bind `userGoal`,
   `providedValues` and `verifyUserGoal` from that task, then call the loop:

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

   Add `record: true` to also get `result.record` (requests per step, cookie
   diff); see [Record](skills/ego-gemini/reference.md#record-opt-in). Add
   `debugDir: "/abs/dir"` for a visual decision report; see
   [Debug report](skills/ego-gemini/reference.md#debug-report). A `screenshot:
   true` request escalates safely so the caller can use native ego-browser
   screenshot/coordinate tools.

   `result.status` is `done`, `escalate`, `blocked` or `max_steps` — the loop
   fails loud and names the reason. Options, thresholds, backends and latency
   numbers: [`skills/ego-gemini/reference.md`](skills/ego-gemini/reference.md).

   The loop also preflights before any Page/recording operation. Unresolved
   credentials return `escalate`, `steps: 0` and no model calls or retry wait.
   Handle that result with step 3's one-time question rule.
   On task success, follow `ego-browser`'s `finish({ keep })` cleanup rules.

## Maintenance tests

Run tests or author demos only for an explicit test/demo request; they are
never a default task or a fallback for missing credentials. `npm test` and
`npm run typecheck` are local regression gates using mocked Pages/network.

The bundled selftest uses scripted mock decisions and needs no Jev key, but
requires a real ego-browser connection, creates a TaskSpace, visits
`https://httpbin.org/forms/post` and changes that page. It is not offline and
does not validate real Jev credentials, service availability or latency.
For that explicitly requested browser test only:

```bash
cd skills/ego-gemini && ego-browser nodejs < scripts/selftest.mjs
```

See [maintenance test boundaries](skills/ego-gemini/reference.md#maintenance-tests).

## FAQ

**Do I need anything besides ego lite?**
One key, and the `ego-browser` skill installed. Your agent loads ego-gemini
instead of it: ego-gemini starts by running `ego-browser skill`, the guide that
skill points to, and replaces only the per-step "which element" judgment.
Reading, extraction, screenshots and login stay plain ego calls.

**Does it work on a browser other than ego lite?**
No. It drives ego-browser's TaskSpace/Page API. For a standalone browser
agent with the same loop, see
[jev-ultrafast](https://github.com/browser-use/jev-ultrafast).

**Will it type my search query / reply text?**
It fills only values you pass in via `values`, picking fields by your hints.
A fill with no matching value escalates instead of inventing data. Free text
is planner work.

**What does a step cost?**
One direct Google Gemini Decision 2 API call per step; check Google AI
pricing for `gemini-decision-2` token rates.

## Related

- [browser-use/jev-ultrafast](https://github.com/browser-use/jev-ultrafast) —
  the standalone browser agent this loop is ported from
- [Google Gemini API docs](https://ai.google.dev/gemini-api/docs) — the
  Gemini Decisions API
- [ego lite](https://lite.ego.app/) — the Chromium browser for humans and
  agents this skill drives

## License

[MIT](LICENSE)
