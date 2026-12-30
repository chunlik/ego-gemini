# ego-gemini

- Code and tests: `skills/ego-gemini/scripts/`; layout and options in `skills/ego-gemini/reference.md`.
- Gates: run `npm run typecheck` and `npm test`. The default backend is the direct Google `gemini-decision-2` Decisions API; key lookup is documented in `skills/ego-gemini/reference.md#backend-and-keys`.
- Benchmark/eval note: `docs/bench/` is retained as upstream ego-jev TypeSafe baseline data and is not the current Gemini backend's release gate.
- Releasing: follow `docs/RELEASING.md`.
