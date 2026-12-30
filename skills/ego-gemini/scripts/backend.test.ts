// Exercise the direct Google Gemini Decision 2 backend path with synthetic
// credentials and intercepted fetch only. HOME/USERPROFILE are isolated from
// the user's configuration.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ASK_META, askGemini, buildQuestions, makeAsk, preflightJev, runJevLoop } from "./jev-loop.ts";
import type { Answers, Ask, BackendOptions, Page, Questions } from "./jev-loop.ts";

const state = { goal: "Search", url: "https://example.test/", elements: [], values: {}, history: [] };
const questions: Questions = { done: { type: "noul", instructions: "Is the goal done?" } };
const done: Answers = { op: { choice: "done", confidence: 0.9 }, done: { noul: 0.9 }, stuck: { noul: 0 } };
const geminiResponse = (answers: Record<string, unknown> = {
  op: { type: "choice", choice: "done", confidence: 0.9, probabilities: { done: 0.9 } },
  done: { type: "noul", noul: 0.9, confidence: 0.9 },
  stuck: { type: "noul", noul: 0, confidence: 1 },
}, usage = { total_input_tokens: 120, total_output_tokens: 0 }) => Response.json({ answers, usage });

function mockPage() {
  const methods = {
    snapshot: vi.fn(async () => 'root\n  button [ref=5, loc=css:button.go]\n    text "Search"'),
    evaluate: vi.fn(async () => [] as never),
    url: vi.fn(async () => "https://example.test/"),
    click: vi.fn(async () => {}), fill: vi.fn(async () => {}),
    hover: vi.fn(async () => {}), selectOption: vi.fn(async () => {}),
    waitForTimeout: vi.fn(async (_ms: number) => {}),
    cdp: vi.fn(async () => ({})), events: vi.fn(async () => []),
  };
  const mouseClick = vi.fn(async () => {});
  const insertText = vi.fn(async () => {});
  return {
    page: { ...methods, mouse: { click: mouseClick }, keyboard: { insertText } } satisfies Page,
    spies: [...Object.values(methods), mouseClick, insertText],
  };
}

let configHome: string;
let network: ReturnType<typeof vi.fn<typeof fetch>>;
beforeEach(() => {
  configHome = mkdtempSync(join(tmpdir(), "ego-jev-gemini-"));
  vi.stubEnv("HOME", configHome);
  vi.stubEnv("USERPROFILE", configHome);
  vi.stubEnv("GEMINI_API_KEY", undefined);
  network = vi.fn<typeof fetch>(async () => { throw new Error("unexpected network request"); });
  vi.stubGlobal("fetch", network);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  rmSync(configHome, { recursive: true, force: true });
});

describe("credential failures in the direct Gemini Decision 2 path", () => {
  it.each([undefined, "auto", "gemini"] as const)(
    "missing credentials with backend=%s fail before any page or recording activity", async (backend) => {
      const { page, spies } = mockPage();
      const result = await runJevLoop(page, { goal: "Search", backend, record: true });
      expect(result.status).toBe("escalate");
      expect(result.reason).toContain("GEMINI_API_KEY");
      expect(result.reason).toContain("~/.config/ego-jev/secrets.env");
      expect(result.reason).toContain("preflightJev");
      expect(result.steps).toBe(0);
      expect(result.timings.steps).toEqual([]);
      expect(result.timings.llmCalls).toEqual([]);
      expect(result.timings.llmMs).toBe(0);
      expect(result.trace).toEqual([]);
      expect(result.record).toBeUndefined();
      expect(network).not.toHaveBeenCalled();
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    },
  );

  it("makeAsk gives actionable configuration guidance without sending a request", async () => {
    await expect(makeAsk()(state, questions)).rejects.toThrow("GEMINI_API_KEY");
    expect(network).not.toHaveBeenCalled();
  });

  it("askGemini fails safely before fetch when key is missing", async () => {
    await expect(askGemini(state, questions)).rejects.toMatchObject({ code: "JEV_MISSING_CREDENTIALS" });
    expect(network).not.toHaveBeenCalled();
  });

  it.each(["", "   "])("an explicit blank key fails without using ambient credentials (%j)", async (apiKey) => {
    vi.stubEnv("GEMINI_API_KEY", "synthetic-ambient");
    const { page, spies } = mockPage();
    const result = await runJevLoop(page, { goal: "Search", apiKey });
    expect(result.status).toBe("escalate");
    expect(result.timings.llmCalls).toEqual([]);
    expect(network).not.toHaveBeenCalled();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("a missing key reports checked sources and the runtime HOME", async () => {
    const ready = await preflightJev();
    expect(ready.ok).toBe(false);
    const reason = ready.ok ? "" : ready.reason;
    expect(reason).toContain("GEMINI_API_KEY");
    expect(reason).toContain("~/.config/ego-jev/secrets.env");
    expect(reason).toContain(`HOME=${configHome}`);
    expect(reason).toContain("preflightJev");
  });

  it("an explicit blank key says environment and files were unchecked, without leaking ambient values", async () => {
    vi.stubEnv("GEMINI_API_KEY", "synthetic-secret-must-not-leak");
    const ready = await preflightJev({ apiKey: "  " });
    expect(ready.ok).toBe(false);
    const reason = ready.ok ? "" : ready.reason;
    expect(reason).toMatch(/environment variables and files were not checked/i);
    expect(reason).toContain(`HOME=${configHome}`);
    expect(reason).not.toContain("synthetic-secret-must-not-leak");
  });
});

describe("safe preflight before TaskSpace creation", () => {
  it("reports missing configuration without network or browser calls", async () => {
    const taskSpace = vi.fn(async () => { throw new Error("TaskSpace must not be created"); });
    vi.stubGlobal("taskSpace", taskSpace);
    const ready = await preflightJev();
    expect(ready).toMatchObject({ ok: false, backend: "gemini" });
    expect(ready.ok ? "" : ready.reason).toContain("~/.config/ego-jev/secrets.env");
    expect(taskSpace).not.toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
  });

  it("preflight resolves gemini and exposes only readiness/route", async () => {
    vi.stubEnv("GEMINI_API_KEY", "synthetic-env-preflight");
    const taskSpace = vi.fn();
    vi.stubGlobal("taskSpace", taskSpace);
    const ready = await preflightJev();
    expect(ready).toEqual({ ok: true, backend: "gemini" });
    expect(JSON.stringify(ready)).not.toContain("synthetic");
    expect(network).not.toHaveBeenCalled();
    expect(taskSpace).not.toHaveBeenCalled();
  });

  it("makeAsk's preflight and request use the same privately resolved configuration", async () => {
    vi.stubEnv("GEMINI_API_KEY", "synthetic-resolved");
    const ask = makeAsk();
    expect(await ask.preflight?.()).toEqual({ ok: true, backend: "gemini" });
    expect(network).not.toHaveBeenCalled();
    vi.stubEnv("GEMINI_API_KEY", undefined);
    network.mockResolvedValue(geminiResponse());
    await ask(state, questions);
    expect(network.mock.calls[0][1]?.headers).toMatchObject({
      "x-goog-api-key": "synthetic-resolved",
      "Content-Type": "application/json",
    });
  });

  it("custom ask needs no key, and preflight never invokes its decision function", async () => {
    const ask = vi.fn(async () => done);
    expect(await preflightJev({ ask })).toEqual({ ok: true, backend: "custom" });
    expect(ask).not.toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
  });

  it("an injected ask can refuse configuration through its own preflight hook", async () => {
    const ask: Ask = vi.fn(async () => done);
    ask.preflight = vi.fn(async () => ({ ok: false as const, backend: "custom" as const, reason: "Configure the custom decider" }));
    const { page, spies } = mockPage();
    const result = await runJevLoop(page, { goal: "Search", ask });
    expect(result).toMatchObject({ status: "escalate", reason: "Configure the custom decider", steps: 0 });
    expect(result.timings.llmCalls).toEqual([]);
    expect(ask.preflight).toHaveBeenCalledOnce();
    expect(ask).not.toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("a supplied makeAsk still runs its own credential preflight", async () => {
    const { page, spies } = mockPage();
    const ask = makeAsk();
    expect(await preflightJev({ ask })).toMatchObject({ ok: false, backend: "gemini" });
    const result = await runJevLoop(page, { goal: "Search", ask, keepTrace: false });
    expect(result.status).toBe("escalate");
    expect(result.steps).toBe(0);
    expect(result.trace).toBeUndefined();
    expect(result.timings.llmCalls).toEqual([]);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
  });
});

describe("Gemini Decision 2 direct API and credential lookup", () => {
  it("calls POST https://generativelanguage.googleapis.com/v1beta/decisions with x-goog-api-key and gemini-decision-2", async () => {
    vi.stubEnv("GEMINI_API_KEY", "synthetic-env-key");
    network.mockImplementation(async () => geminiResponse());
    const { page } = mockPage();
    const result = await runJevLoop(page, { goal: "Search" });
    expect(result.status).toBe("done");
    expect(result.timings.model).toBe("gemini-decision-2");
    expect(result.timings.tokens).toEqual({ input: 120, output: 0 });
    expect(result.timings.llmCalls[0].backend).toBe("gemini");
    expect(network).toHaveBeenCalledOnce();
    const [url, init] = network.mock.calls[0]!;
    expect(String(url)).toBe("https://generativelanguage.googleapis.com/v1beta/decisions");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "x-goog-api-key": "synthetic-env-key",
      "Content-Type": "application/json",
    });
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe("gemini-decision-2");
    expect(typeof body.input).toBe("string");
    expect(JSON.parse(body.input)).toMatchObject({ goal: "Search", url: "https://example.test/" });
    expect(body.questions.op.type).toBe("choice");
    expect(body.questions.done.type).toBe("noul");
    expect(result.record).toBeUndefined();
    expect(page.cdp).not.toHaveBeenCalled();
    expect(page.events).not.toHaveBeenCalled();
  });

  it("reads GEMINI_API_KEY=xxx from .config/ego-jev/secrets.env with Windows USERPROFILE, BOM, and CRLF", async () => {
    vi.stubEnv("HOME", undefined);
    vi.stubEnv("USERPROFILE", configHome);
    const secretsPath = join(configHome, ".config", "ego-jev", "secrets.env");
    mkdirSync(join(configHome, ".config", "ego-jev"), { recursive: true });
    writeFileSync(secretsPath, "\uFEFF# Windows secrets\r\nGEMINI_API_KEY=synthetic-win-key\r\n");
    network.mockResolvedValue(geminiResponse());
    const result = await runJevLoop(mockPage().page, { goal: "Search" });
    expect(result.status).toBe("done");
    expect(network.mock.calls[0][1]?.headers).toMatchObject({
      "x-goog-api-key": "synthetic-win-key",
    });
  });

  it("reads Windows ego-gemini secrets.env (CRLF, comments, export, quotes) and prefers it over ego-jev", async () => {
    vi.stubEnv("HOME", undefined);
    vi.stubEnv("USERPROFILE", configHome);
    const geminiDir = join(configHome, ".config", "ego-gemini");
    const jevDir = join(configHome, ".config", "ego-jev");
    mkdirSync(geminiDir, { recursive: true });
    mkdirSync(jevDir, { recursive: true });
    writeFileSync(
      join(geminiDir, "secrets.env"),
      "# comment line\r\n\r\nexport GEMINI_API_KEY='synthetic-ego-gemini-key'\r\n",
    );
    writeFileSync(join(jevDir, "secrets.env"), 'GEMINI_API_KEY="synthetic-ego-jev-key"\r\n');
    network.mockResolvedValue(geminiResponse());
    await makeAsk()(state, questions);
    expect(network.mock.calls[0][1]?.headers).toMatchObject({
      "x-goog-api-key": "synthetic-ego-gemini-key",
    });
  });

  it("falls back to ego-jev secrets.env when ego-gemini has no GEMINI_API_KEY", async () => {
    vi.stubEnv("HOME", undefined);
    vi.stubEnv("USERPROFILE", configHome);
    const geminiDir = join(configHome, ".config", "ego-gemini");
    const jevDir = join(configHome, ".config", "ego-jev");
    mkdirSync(geminiDir, { recursive: true });
    mkdirSync(jevDir, { recursive: true });
    writeFileSync(join(geminiDir, "secrets.env"), "# no key here\r\nOTHER=value\r\n");
    writeFileSync(join(jevDir, "secrets.env"), "GEMINI_API_KEY=synthetic-jev-fallback\r\n");
    network.mockResolvedValue(geminiResponse());
    await makeAsk()(state, questions);
    expect(network.mock.calls[0][1]?.headers).toMatchObject({
      "x-goog-api-key": "synthetic-jev-fallback",
    });
  });

  it("never leaks the API key in request errors or preflight output", async () => {
    const secret = "synthetic-key-must-not-leak";
    vi.stubEnv("GEMINI_API_KEY", secret);
    network.mockImplementation(async () => new Response(`bad key ${secret}`, { status: 401 }));
    await expect(askGemini(state, questions)).rejects.toThrow("gemini decisions 401");
    await expect(askGemini(state, questions)).rejects.not.toThrow(secret);
    const ready = await preflightJev();
    expect(ready).toEqual({ ok: true, backend: "gemini" });
    expect(JSON.stringify(ready)).not.toContain(secret);
  });

  it("prefers GEMINI_API_KEY from process.env over secrets.env", async () => {
    vi.stubEnv("GEMINI_API_KEY", "synthetic-env-priority");
    const secretsDir = join(configHome, ".config", "ego-jev");
    mkdirSync(secretsDir, { recursive: true });
    writeFileSync(join(secretsDir, "secrets.env"), "GEMINI_API_KEY=synthetic-file-key\n");
    network.mockResolvedValue(geminiResponse());
    await makeAsk()(state, questions);
    expect(network.mock.calls[0][1]?.headers).toMatchObject({
      "x-goog-api-key": "synthetic-env-priority",
    });
  });

  it("falls back to secrets.env when process.env.GEMINI_API_KEY is blank", async () => {
    vi.stubEnv("GEMINI_API_KEY", "   ");
    const secretsDir = join(configHome, ".config", "ego-jev");
    mkdirSync(secretsDir, { recursive: true });
    writeFileSync(join(secretsDir, "secrets.env"), 'export GEMINI_API_KEY="synthetic-quoted-key"\r\n');
    network.mockResolvedValue(geminiResponse());
    await makeAsk()(state, questions);
    expect(network.mock.calls[0][1]?.headers).toMatchObject({
      "x-goog-api-key": "synthetic-quoted-key",
    });
  });

  it("explicit apiKey overrides both process.env and secrets.env", async () => {
    vi.stubEnv("GEMINI_API_KEY", "synthetic-ambient");
    network.mockResolvedValue(geminiResponse());
    const ask = makeAsk({ apiKey: "synthetic-explicit" });
    await ask(state, questions);
    expect(network.mock.calls[0][1]?.headers).toMatchObject({
      "x-goog-api-key": "synthetic-explicit",
    });
    expect(ask.describe?.()).toEqual({ backend: "gemini", model: "gemini-decision-2" });
  });
});

describe("three safety protections", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "synthetic-key");
  });

  it("safeguard 1: caps choice options at 255 while keeping the first priority items and fallback keys", async () => {
    network.mockResolvedValue(geminiResponse());
    const bigCriteria: Record<string, string> = {};
    for (let i = 1; i <= 300; i++) bigCriteria[String(i)] = `button "Item ${i}"`;
    bigCriteria.none = "no offered element fits";

    const plainCriteria: Record<string, string> = {};
    for (let i = 1; i <= 280; i++) plainCriteria[`k${i}`] = `option ${i}`;

    await askGemini(state, {
      target_click: { type: "choice", instructions: "Pick one", criteria: bigCriteria },
      custom_pick: { type: "choice", instructions: "Pick one", criteria: plainCriteria },
    });

    const body = JSON.parse(String(network.mock.calls[0][1]?.body));
    const clickKeys = Object.keys(body.questions.target_click.criteria);
    expect(clickKeys).toHaveLength(255);
    expect(clickKeys[0]).toBe("1");
    expect(clickKeys[253]).toBe("254");
    expect(clickKeys[254]).toBe("none");
    expect(body.questions.target_click.criteria["255"]).toBeUndefined();

    const plainKeys = Object.keys(body.questions.custom_pick.criteria);
    expect(plainKeys).toHaveLength(255);
    expect(plainKeys[0]).toBe("k1");
    expect(plainKeys[254]).toBe("k255");
  });

  it("safeguard 1: keeps in-viewport candidates when more than 255 are offered", async () => {
    network.mockResolvedValue(geminiResponse());
    const candidates = Array.from({ length: 300 }, (_, i) => ({
      ref: i + 1,
      role: "button",
      name: `Button ${i + 1}`,
      context: "",
      actionable: true,
      inViewport: i >= 200, // refs 201..300 are in the viewport
    }));
    const qs = buildQuestions(candidates, {});
    await askGemini(state, qs);
    const body = JSON.parse(String(network.mock.calls[0][1]?.body));
    const keys = new Set(Object.keys(body.questions.target_click.criteria));
    expect(keys.size).toBe(255);
    for (let i = 201; i <= 300; i++) expect(keys.has(String(i))).toBe(true);
    expect(keys.has("none")).toBe(true);
    expect(keys.has("155")).toBe(false);
  });

  it("safeguard 1: choice with one option gets a safe fallback; zero options or only a fallback escalates without fetch", async () => {
    vi.stubEnv("GEMINI_API_KEY", "synthetic-key");
    network.mockResolvedValue(geminiResponse());
    await askGemini(state, {
      single: { type: "choice", instructions: "Pick", criteria: { only: "the only button" } },
    });
    const body = JSON.parse(String(network.mock.calls[0][1]?.body));
    expect(Object.keys(body.questions.single.criteria).sort()).toEqual(["none", "only"]);

    network.mockClear();
    await expect(askGemini(state, {
      empty: { type: "choice", instructions: "Pick", criteria: {} },
    })).rejects.toMatchObject({ code: "JEV_INVALID_CHOICE" });
    await expect(askGemini(state, {
      only_fallback: { type: "choice", instructions: "Pick", criteria: { none: "nothing fits" } },
    })).rejects.toMatchObject({ code: "JEV_INVALID_CHOICE" });
    expect(network).not.toHaveBeenCalled();
  });

  it("safeguard 2: handles noul values across [0, 1] inclusive (exact 0 and exact 1) without errors", async () => {
    network
      .mockResolvedValueOnce(geminiResponse({
        op: { type: "choice", choice: "click", confidence: 0.9 },
        target_click: { type: "choice", choice: "5", confidence: 0.9 },
        done: { type: "noul", noul: 0, confidence: 1 },
        stuck: { type: "noul", noul: 0, confidence: 1 },
      }))
      .mockResolvedValueOnce(geminiResponse({
        op: { type: "choice", choice: "done", confidence: 1 },
        done: { type: "noul", noul: 1, confidence: 1 },
        stuck: { type: "noul", noul: 0, confidence: 1 },
      }));

    const { page } = mockPage();
    const result = await runJevLoop(page, { goal: "Search", verify: async () => true });
    expect(result.status).toBe("done");
    expect(result.steps).toBe(2);
    expect(page.click).toHaveBeenCalledOnce();

    // Direct call check for exact 0 and 1 preservation.
    network.mockResolvedValueOnce(geminiResponse({
      zero_q: { type: "noul", noul: 0, confidence: 1 },
      one_q: { type: "noul", noul: 1, confidence: 1 },
    }));
    const direct = await askGemini(state, {
      zero_q: { type: "noul", instructions: "False?" },
      one_q: { type: "noul", instructions: "True?" },
    });
    expect(direct.zero_q?.noul).toBe(0);
    expect(direct.one_q?.noul).toBe(1);
    expect(direct[ASK_META]?.model).toBe("gemini-decision-2");
  });

  it("safeguard 3: screenshot mode immediately escalates safely to the main AI without page or network calls", async () => {
    const { page, spies } = mockPage();
    const result = await runJevLoop(page, { goal: "Click map pin", screenshot: true, record: true });
    expect(result.status).toBe("escalate");
    expect(result.reason).toMatch(/screenshot|box/i);
    expect(result.steps).toBe(0);
    expect(result.timings.llmCalls).toEqual([]);
    expect(result.record).toBeUndefined();
    expect(network).not.toHaveBeenCalled();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("safeguard 3: direct box locate question or image assets fail safely without calling fetch", async () => {
    const shot = { s1: { image: { format: "png" as const, data_base64: "AAAA" } } };
    await expect(
      askGemini(state, { ...questions, locate: { type: "box", instructions: "find button" } }),
    ).rejects.toMatchObject({ code: "JEV_UNSUPPORTED_SCREENSHOT" });
    await expect(
      makeAsk()(state, questions, shot),
    ).rejects.toMatchObject({ code: "JEV_UNSUPPORTED_SCREENSHOT" });
    expect(network).not.toHaveBeenCalled();
  });
});

describe("transient failure retries", () => {
  it.each(["503", "timeout", "connection"])("a real makeAsk %s failure retries once after 800ms", async (failure) => {
    const opts: BackendOptions = { apiKey: "synthetic-key" };
    if (failure === "503") network.mockResolvedValueOnce(new Response("unavailable", { status: 503 }));
    else network.mockRejectedValueOnce(failure === "timeout" ? new DOMException("timeout", "TimeoutError") : new TypeError("fetch failed"));
    network.mockImplementation(async () => geminiResponse());
    const { page } = mockPage();
    const result = await runJevLoop(page, { goal: "Search", ...opts });
    expect(result.status).toBe("done");
    expect(network).toHaveBeenCalledTimes(2);
    expect(page.waitForTimeout).toHaveBeenCalledExactlyOnceWith(800);
    expect(result.timings.llmCalls.map((call) => [call.kind, call.ok])).toEqual([["decide", false], ["decide-retry", true]]);
  });

  it("two transient failures still stop after the bounded retry", async () => {
    network.mockImplementation(async () => new Response("unavailable", { status: 503 }));
    const { page } = mockPage();
    const result = await runJevLoop(page, { goal: "Search", apiKey: "synthetic-key" });
    expect(result.status).toBe("escalate");
    expect(result.reason).toContain("gemini decisions 503");
    expect(network).toHaveBeenCalledTimes(2);
    expect(page.waitForTimeout).toHaveBeenCalledExactlyOnceWith(800);
    expect(result.timings.llmCalls).toHaveLength(2);
    expect(page.click).not.toHaveBeenCalled();
  });
});