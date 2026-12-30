# Releasing ego-gemini

Each step ends on the check in its last sentence.

1. **Gates.** `npm run typecheck` and `npm test` pass. The material under
   `docs/bench/` is retained as upstream ego-jev (TypeSafe) historical baseline
   data and is not a release gate for the current Gemini backend.
2. **Version.** Bump `skills/ego-gemini/SKILL.md` `metadata.version`,
   `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`;
   `test/release.test.ts` fails until all three agree. Minor for new options or
   behavior changes, patch for fixes.
3. **Docs.** README, SKILL.md and `skills/ego-gemini/reference.md` describe every
   changed behavior. Check claims about Google Gemini Decisions API behavior
   (endpoint, model, headers, question types, response fields) against Google's
   current Gemini API documentation before writing them.
4. **Notes.** Draft release notes with Added / Changed / Fixed, the test count
   and any current Gemini verification results. Do not present the upstream
   ego-jev benchmark table as a measurement of this fork.
5. **Publish.** Commit with a clear message, fast-forward `main` (it may be
   checked out in another worktree; leave its untracked files alone), tag
   `vX.Y.Z` on that commit, `git push origin main vX.Y.Z`, then
   `gh release create vX.Y.Z --notes-file <notes> --verify-tag`. CI on `main`
   is green.
6. **Read back.** `gh release view vX.Y.Z` is Latest and not a draft; the
   version at the tag reads back through `gh api .../contents/...?ref=vX.Y.Z`.
7. **Local install.** `npx skills update ego-gemini -g`, then
   `diff -r ~/.agents/skills/ego-gemini skills/ego-gemini` shows no difference.
   Already-open agent sessions keep the old SKILL.md until restarted.
