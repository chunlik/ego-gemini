# ego-gemini reference

Defaults live in `scripts/jev-loop.ts` (`runJevLoop` destructuring); this file
explains what each knob is for.

## Source layout

TypeScript, loaded as-is by ego's Node 24 runtime through native type
stripping (no build, no emitted JS). Keep to erasable syntax only: no `enum`,
`namespace` or constructor parameter properties, and import siblings with the
`.ts` extension. `npm run typecheck` (`tsc`, strict) and `npm test` (vitest)
gate changes; `scripts/selftest.mjs` stays plain JS because it is piped to
`ego-browser nodejs` on stdin, where types are not stripped.

| file | role |
| --- | --- |
| `scripts/jev-loop.ts` | loop, snapshot parsing, questions, backends, timings |
| `scripts/record.ts` | opt-in network/cookie recorder |
| `scripts/debug-report.ts` | opt-in visual decision report (`debugDir`) |
| `scripts/types.ts` | `Page` (the ego-browser subset in use) and CDP event types |

## Maintenance tests

Ordinary tasks start from the [user's task context](SKILL.md#task-boundary).
Author examples, README/demo content and the selftest are for explicit
test/demo requests, never the default entry or a missing-key fallback.

`npm test` runs Node regression tests with mocked Pages and model/network
responses; `npm run typecheck` checks the TypeScript contract. They do not
prove a live browser or real Google Gemini Decision 2 service works. The
material under [docs/bench](../../docs/bench/README.md) is retained as
**upstream ego-jev original baseline data** (TypeSafe Jev era), not a current
Gemini backend release gate.

For an explicitly requested browser mechanics demo, run from this skill's
directory: `ego-browser nodejs < scripts/selftest.mjs`. The selftest injects
scripted mock decisions, so it needs no Gemini backend key and sends no model
requests. It **does** require ego-browser, creates a TaskSpace, navigates to
`https://httpbin.org/forms/post`, fills demo values and mutates the page DOM.
It depends on that external site and browser connectivity; it is not an
offline test and does not validate real Gemini authentication, decisions or
service latency. Follow `ego-browser`'s ownership and cleanup rules for that
explicit test task.

## Options

| option | default | meaning |
| --- | --- | --- |
| `goal` | required | the user goal, verbatim |
| `values` | `{}` | fill/select values: `{key: "v"}` or `{key: {value, hint}}` |
| `verify` | — | `async (page) => bool`, run when Jev claims done; false → loop continues |
| `verifyRecheckMs` | 400 | grace wait before re-running a failed `verify` once in the same step — absorbs "done claimed while navigation still commits"; `0` disables |
| `maxSteps` | 20 | loop bound |
| `deadlineMs` | 120000 | whole-run wall clock; checked each step and caps every page op and Jev call — past it the run escalates with `reason` `timeout: run exceeded deadlineMs=…` |
| `pageTimeoutMs` | 15000 | cap per page op (snapshot, screenshot, evaluate, the whole action). ego page ops have no timeout and cannot be cancelled: a timed-out op keeps running in the page while the loop moves on. A hung snapshot escalates; a hung action counts as an action error (two → escalate) |
| `debugDir` | off | absolute dir; writes `step-NN.png` + `report.html` (see [Debug report](#debug-report)). Without `screenshot` it still captures shots and bounds for the report, but Jev's input does not change |
| `maxElements` | 120 | candidate cap (a11y refs first, DOM `dN` fills the rest) |
| `snapshotOptions` | viewport | e.g. `{scope:"full_page"}` or `{scope:"subtree", root:"@12"}`; empty viewport auto-falls back to `full_page` |
| `screenshot` | off | Direct Google `gemini-decision-2` has no Box coordinate-locate format, so `screenshot: true` immediately returns `escalate` (clear reason; no Page/recording/network calls) for the caller AI to handle with native ego-browser tools. A box-capable custom `ask` can still opt into the screenshot/locate path; images <280px on a side escalate. `debugDir` captures screenshots locally for the report only and never sends them to Gemini |
| `minOpConfidence` / `minTargetConfidence` | 0.45 / 0.35 | below → escalate. Screenshot-mode exceptions (box-capable custom ask): an `unlabeled` click skips the target gate, and a low-confidence click id with a visible locate box of confidence ≥0.5 follows the box instead of the id |
| `doneThreshold` / `stuckThreshold` | 0.75 / 0.7 | noul triggers for done / blocked |
| `guard` | pay/delete/upload/confirm regex (+ 中文) | matching targets escalate; `null` disables |
| `backend` | `"auto"` | `"auto"` or `"gemini"` — the default backend is directly Google `gemini-decision-2` |
| `ask` | auto backend | inject `(state, questions) => answers` for tests/other backends; no built-in key required. An optional `ask.preflight()` owns that backend's configuration check |
| `apiKey`, `baseUrl`, `model`, `timeout` | — | backend overrides (default endpoint `https://generativelanguage.googleapis.com/v1beta/decisions`, model `gemini-decision-2`) |
| `record` | off | `true` or an object, see [Record](#record-opt-in) |
| `planner` | env-detected | who drives the loop — pass `"harness/model"` (e.g. `"devin/swe-2-high"`) or `{agent, model}`; defaults to env markers (`AI_AGENT`, `CLAUDECODE`, `CODEX_HOME`, …) which only identify the harness, not its model |

## Debug report

`debugDir` makes each decision visible. After every step the loop rewrites
`report.html`; it auto-refreshes every 2 s until the run ends, so it can be
open while the loop runs. Per step it shows the viewport screenshot with
overlays — blue outlines for every candidate's bounds (hover for ref/role/name),
green for the chosen target, red dashed for Jev's `locate` box with a red dot
at its center — next to every question's answer: choice, confidence and the
top-5 probability bars, noul bars, the box, the action taken and phase timings.
`result.report` is the report path. Page text is escaped before rendering.

Each step also writes `step-NN.request.json`, linked from the report: the
exact `state` and `questions` sent to Jev, with image `assets` pointing at the
image files beside it (`step-NN.png`, or `step-NN.sent.jpg` when downscaled).
It is written before the request, so a failing call is on disk too. When a
step misbehaves in the loop but a hand-built request looks fine, diff against
this file first.

`result.trace[i].locate` (screenshot mode, report or not) records
`{box, confidence, visible, point}`; `point` is the CSS-px click center, or
`null` when `locate_visible` was under 0.5.

## Timings

Every result carries `result.timings`, on all exit paths:

| field | shape |
| --- | --- |
| `timings.totalMs` | wall time of the whole loop |
| `timings.model` | the model(s) that served the calls — the served model when reported, else `gemini-decision-2` (the default backend) or `custom` for an injected `ask` |
| `timings.tokens` | summed `{input, output}` tokens across calls, when the backend reports `usage` |
| `timings.planner` | the driving agent — `options.planner` verbatim, else the env-detected harness (model unknown unless passed) |
| `timings.llmMs` / `timings.llmCalls` | summed Jev latency and one `{seq, step, kind, ms, ok, model, backend, usage}` per request — `kind` is `decide`, `decide-retry` or `option_retry` |
| `timings.steps` | per-step `{step, op, snapshotMs, domMs, shotMs, askMs, actMs, verifyMs, stepMs}` (`askMs` sums that step's calls; `shotMs` appears only with `screenshot`) |

Missing credentials in the built-in backend return the same `RunResult`
structure with `status: "escalate"`, configuration guidance in `reason`,
`steps: 0`, empty `snapshot`/`url`, `trace: []` (omitted with `keepTrace: false`)
and empty `timings.steps` / `timings.llmCalls`, `llmMs: 0`. No Page, recording
or network operation runs; configuration checks do not count as model calls.

Served model and token usage ride back on the answers object under the
exported `ASK_META` symbol (`{model, usage:{inputTokens, outputTokens}}`); the
direct Gemini backend fills it from the response `model` and `usage` fields.
`ask.describe()` (`{backend, model}`, attached by `makeAsk`) is the fallback
for backends that report nothing; an injected `ask` may provide the same
function.

`formatTimings(result)` (exported from `jev-loop.ts`) renders a compact
per-step table with per-call latency — print it for the user after the loop.

## Record (opt-in)

`record` is off by default and adds no CDP calls when unset. `record: true`
enables request and cookie **metadata**; an object overrides individual knobs:

| knob | default | meaning |
| --- | --- | --- |
| `network` | true | record requests (`Network.enable`, drained per step through `page.events()`) |
| `cookies` | true | cookie jar of the current URL before and after the loop, plus a diff |
| `resourceTypes` | `["Document","XHR","Fetch"]` | request types kept; `null` keeps all http(s) types. Non-http(s) (e.g. `chrome-extension://`) is always dropped |
| `headers` | false | request/response headers; `authorization`, `cookie`, `set-cookie` and `x-*token/key/secret/auth/csrf*` are replaced by `[redacted]` |
| `bodies` | false | request post data and XHR/fetch response bodies (last `maxBodies`=20, each capped at `maxBodyBytes`=4096). May contain credentials |
| `cookieValues` | false | include cookie values; otherwise only name/domain/path/expiry/flags/size and an 8-hex `valueHash` for change detection |
| `redactQuery` | `/token\|key\|sig\|auth\|secret\|passw\|session\|code\|csrf\|jwt/i` | URL query params whose value becomes `[redacted]` (RegExp or string array) |
| `maxEntries` | 500 | ring buffer; overflow is counted in `record.dropped` |
| `dir` | null | also write `jev-<time>.jsonl` (dir `0700`, file `0600`): one `request` line per entry, one `cookies` line |

`result.record`: `{network, cookies: {before, after, diff}, dropped?, errors?, file?, refsInvalidated}`.
A network entry: `{id, step, type, method, url, status, mime, ms, bytes, cached?, failed?, redirectTo?, at}`.
`step` is the step whose action caused the request (`0` = before the first action).

Constraints, measured on ego lite:

- Any `page.cdp()` call invalidates snapshot refs; `page.events()` and
  `page.evaluate()` do not. The recorder therefore calls CDP only before the
  first snapshot (`Network.enable`, first `Network.getCookies`) and after the
  last action (bodies, second `getCookies`, `Network.disable`), then retakes
  `result.snapshot` so refs from it stay valid.
- `page.events()` returns and clears the buffer, so the recorder is its only
  consumer while the loop runs; `Network.disable` runs when the loop exits.
- Cookies use `Network.getCookies({urls:[page url]})`. `Network.getAllCookies`
  returns the whole profile (thousands of cookies across the user's other
  sites) and is never used.
- Requests that finish after the loop returns are not captured; a CDP failure
  at start disables recording and reports it in `record.errors`.

## Backend and keys

The default backend calls the official Google Gemini Decision 2 REST API
directly using Node's built-in `fetch` (zero extra dependencies):

- `POST https://generativelanguage.googleapis.com/v1beta/decisions`
- headers: `x-goog-api-key: <GEMINI_API_KEY>`, `Content-Type: application/json`
- request body: `{ model: "gemini-decision-2", input: <state JSON string>, questions: { ... } }`
- `choice` questions accept 2–255 options; replies expose `choice`,
  `probabilities` and `confidence`; `noul` questions reply with `noul` and
  `confidence` across the full inclusive `[0, 1]` range (exact `0` and `1` are
  handled without NaN/division/boundary errors).

Safety compatibility rules:

- More than 255 choice options: in-viewport candidates are kept first, then the
  highest-priority leading options; fallback keys (`none`, `page`, `unlabeled`)
  are preserved. A single option gets a safe `none` fallback; fewer than 2
  usable options escalate without sending an illegal request.
- `screenshot` / Box locate is unavailable on the direct API: the loop returns
  `escalate` immediately with a clear reason so the caller AI can use native
  ego-browser tools; direct `askGemini` calls with image assets or a `box`
  question reject safely without `fetch`.
- API keys are never printed: preflight returns only readiness/route, and
  backend error messages replace the resolved key with `[redacted]`.

Key lookup order (checked in the `ego-browser nodejs` runtime that will make
the requests):

1. explicit `opts.apiKey`
2. `process.env.GEMINI_API_KEY`
3. `<home>/.config/ego-gemini/secrets.env`
4. `<home>/.config/ego-jev/secrets.env`

`<home>` comes from Node's `os.homedir()` and paths are joined with
`path.join()`, so Windows `C:\Users\<name>\...` works as well as POSIX
`~/.config/...`. Both files accept UTF-8 BOM, Windows CRLF, comment lines,
optional single/double quotes, inline comments, and both `GEMINI_API_KEY=...`
and `export GEMINI_API_KEY=...`. Files are parsed as simple assignments, never
executed or sourced. An explicit blank `apiKey` fails instead of using
ambient credentials; blank environment values are skipped. The missing-key
error lists every checked source and the runtime home, without any secret.
Configure a key locally through a secure channel, never print it or ask for it
in chat.

### Preflight

Before creating a TaskSpace or navigating, call exported
`preflightJev(backendOptions)` in the same runtime and with the same options
as the intended loop. It only checks whether `GEMINI_API_KEY` is resolvable;
it returns `{ok: true, backend: "gemini"}` or
`{ok: false, backend: "gemini", reason}` (or `"custom"` for an injected
`ask`). It sends no network/model request, takes no Page, creates no
TaskSpace and exposes no credential value. A successful preflight proves a key
resolves, not its validity or provider health.

Handle `ready.ok: false` as a result, as shown in the [Run example](SKILL.md#run):
pause the Jev branch and ask the user once whether they want to configure a
`GEMINI_API_KEY` securely on this machine (environment variable or
`.config/ego-gemini/secrets.env` / `.config/ego-jev/secrets.env`), can
identify an existing configuration location, or prefer plain ego-browser for
the same goal. Never request or print a plaintext key or automatically change
real configuration. While awaiting the answer, create no TaskSpace or Page,
navigate no Page, make no model request and do not poll or retry. If the user
has already explicitly refused configuration or selected the fallback, reuse
that choice without asking again. Continue fallback with the same user goal,
URL/Page, supplied values and any existing TaskSpace and ownership; do not
switch to an author test page.

When the user says a key already exists or is now configured, use the
supported lookup without exposing its value and rerun `preflightJev` with
fresh backend options in the actual `ego-browser nodejs` runtime.
`makeAsk(options).preflight()` uses that ask's privately cached configuration;
recreate the ask after a configuration change. Resume Jev only after
`ready.ok: true`; otherwise keep it paused and report safe guidance without
repeating the question or busy waiting.

`runJevLoop` invokes the built-in preflight before snapshot/DOM collection and
before opt-in recording starts. Its missing-key `escalate` result follows the
same one-time question rule. Missing-key errors stop without the 800ms retry
wait; temporary network failures, 5xx and timeouts retain the existing single
bounded retry. For a custom/mock `ask`, `preflightJev({ask})` skips built-in
credentials and does not call the decision function; if the ask supplies
`preflight`, that hook is used instead.

## Candidate roles

a11y refs are offered when their role (compound ego roles normalized:
`comboboxgrouping` → `combobox`, `listboxoption` → `option`) is in
`ACTIONABLE` in `jev-loop.ts`. DOM `dN` items come from
`collectDomInteractives`: native interactive tags, ARIA roles, onclick /
tabindex / contenteditable, `cursor:pointer`, with ancestor de-dup and
`href`-based de-dup against refs. Main-document `dN` click via
`[data-ego-jev=N]`; iframe `dN` click via recorded viewport coordinates.
