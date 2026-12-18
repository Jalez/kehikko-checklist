# Checklist — notes for agents

## Behaviour is tested end to end

- What the module does is tested by end-to-end scenarios against the real module. There are no unit or
  integration tests: new behaviour comes with its scenario.
- The use cases are `docs/use-cases.md` (`UC-CHECKLIST-n`; an id is for good). The scenarios are
  `behaviour/*.feature`, hand-written Gherkin, each tagged with the use cases it walks; their sentences are bound in
  `behaviour/steps-*.ts` and played by the protocol's runner (`runFeatures`, `behaviour/features.test.ts`) against
  the real module in a temporary project (`behaviour/world.ts`): the MCP door and the page's routes through
  `answer` (`doors.ts`), the page's writes with its ticket, and the route another module's server answers through
  (`forRef.ts`). Kehikot is the protocol's stand-in (`fakeKehikot`, `kehikot-module-protocol/testing`), held to
  Checklist's manifest: it vouches for the project and answers the tracker. `bunfig.toml` preloads
  `behaviour/setup.ts` (the shared test preload and a module registry of the run's own). Steps say what the person
  or the agent can tell, never layout.
- A use case no scenario walks is in `behaviour/uncovered.json` with the reason, and that file only shrinks.
- What only a browser shows (sizes, fitting, the glance) is the probes' in `dev/`. What a big folder costs is
  `bun run check:budget` (`dev/budget.ts`), which CI runs. There is no `test/` folder.

```
bun run typecheck      # before every commit
bun run test           # the scenarios in behaviour/, end to end
bun run check:budget   # a list held against fifty thousand refs stays fast
```

## Releasing

Kehikot installs and updates this module from its GitHub releases, not from `main`.
Nobody tags by hand: merging the version bump is the release.

1. Bump `version` in `package.json` (semver). It is the only place the version
   is written: the manifest reads it.
2. Write `notes/<version>.md`: what a person notices (see `notes/README.md`).
3. Open a PR with both; merge it.
4. On that push to `main`, `.github/workflows/release.yml` (the shared
   `module-release.yml` in Jalez/kehikko-desktop) sees that `package.json`'s
   version is newer than the latest `v*` tag and that the notes exist, creates
   the annotated tag `v<version>` on the merge commit, checks the notes,
   typechecks and tests, then publishes the release "Checklist <version>" in the
   same run. A push that keeps the version releases nothing; a newer version
   without notes fails the run. If a check fails nothing is published: fix it
   in a PR with a newer version.
