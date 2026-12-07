# Releasing Grid

This is the one way Grid is released (QAR-10). One step cuts a version, writes both changelogs,
runs every gate, packs the package with its provenance settings and stops. Publishing is a
separate job in the release workflow, and it waits on the owner's approval.

**Grid 0.1.0 is published**: `grid-aec` on npm under `latest`, built from the tag `v0.1.0`
(2026-12-05). The package is named like the repository, so an agent that guesses the package
from the repository's name finds Grid. `ongrid` is the parent package on npm and points to
`grid-aec`; it is not Grid's package. Every outward step (a published package, a registry entry, a tag
pushed, a new account, money, or anything the public can see) needs the owner's yes, one step at
a time, recorded at the end of this file before it happens (CMD-8). The workspace's own
`package.json` files keep `"private": true`, and a test checks it: the one package published is
`grid-aec`, whose manifest `packages/cli/src/distribution/listing.ts` writes when it is packed.

## Versions

All the packages carry one version, written by the release step: the workspace, `@ongrid/floorplan`,
`@ongrid/rules`, `@ongrid/viewer` and `grid-aec`. A version is three numbers, `MAJOR.MINOR.PATCH`,
with an optional preview part, as in `0.1.0-preview.1`.

The numbers keep the promise of the result contract ([docs/result-contract.md](docs/result-contract.md),
"What may change"): tool names, codes, field names and kinds keep their meaning within a major
version.

- **The breaking number** is the major, or the minor while the major is 0. Raise it when a code
  or a field changes meaning or is taken away, when a tool is renamed or taken away, or when
  a plan file that was read is now refused.
- **The minor** (the patch while the major is 0): a new tool, code, field, kind, command or
  option.
- **The patch**: a fix, or a better wording. Agents match on `code`, never on a message.
- **A preview** (`-preview.N`) is published under the npm tag `preview`, never `latest`.

Two versions are kept apart from the packages', and the release records both:

- **The result version**, `resultVersion` in every record (`RESULT_VERSION` in
  `packages/rules/src/result/types.ts`). It rises only when a field changes meaning or is taken
  away.
- **The plan format version**, `version` in every plan file (the plan schema in
  `packages/floorplan/src/types/floorplan.ts`, CNT-1). It rises only when a plan written before
  would be read differently.

When either has risen since the last release, the release step refuses any version that does
not raise the breaking number, and names the one to use.

## The two changelogs

- [CHANGELOG.md](CHANGELOG.md) is for people. The release step refuses to cut a version while
  "Unreleased" is empty, after the fragments are in it.
- The changelog for agents is the last section of [docs/result-contract.md](docs/result-contract.md),
  each entry under a heading with the day, what changed and the feature, such as
  `### 2026-11-22: a first layout from the brief (BRF-6)`.

Neither is edited by a change. Each change writes its own fragment, `changes/<ID>.md`
([changes/README.md](changes/README.md) has the form): its line for people, its entry for
agents and the code table's row for any new code. Features built at the same time then never
edit the same lines. The release step combines the fragments first: each line for people goes
at the top of "Unreleased", each entry for agents at the top of their changelog under the
fragment's heading, newest first, and each code row into the contract's code table after the
last code of its kind. Then it deletes the fragments. A fragment it cannot read stops the
release before anything is written, naming the file and the fault; `npm test` reads every
fragment the same way, so that is found before a release.

Then it updates both in the same run: "Unreleased" becomes `## <version> (<day>)`,
which says the result and plan format versions it carries, and the changelog for agents gets
`### Release <version> (<day>): result version <n>` above the entries written since the last
release (or a line saying there were none).

## Provenance

A user can tell a package came from this repository in two ways.

- **npm provenance.** The packed `package.json` holds `publishConfig: { "access": "public",
  "provenance": true }` and `repository` pointing at this repository (written by
  `packages/cli/src/distribution/listing.ts`). Published from the release workflow on GitHub,
  npm signs a statement naming the repository, the workflow run and the commit, and shows it on
  the package's page; `npm audit signatures` checks it. npm signs only from a CI run, so the
  package is never published from a laptop.
- **`release.json`.** The release step writes it beside the tarball: the commit it was built
  from and whether the working tree was clean, the Node version, the tarball's `sha512`
  integrity (the figure npm records), the gates passed, and the publish command that waits.

## The release step

```bash
npm run release -- 0.1.0 --dry-run
```

`scripts/release.mjs <version>` does, in order:

1. checks the version against the rule above, and that every package carries the same one;
2. combines the fragments in `changes/` into both changelogs and deletes them, updates both
   changelogs for the release, and writes the version into every `package.json` and the lock
   file;
3. runs the gates in `scripts/release/gates.mjs`, in order: build, type check, lint, the label
   test (`packages/cli/src/__tests__/label.test.ts`), the licence check, the data check, the full
   tests and the scoreboard gate. The first that fails stops the release by name, and every
   file the release wrote is put back;
4. packs the package with `packages/cli/pack.mjs` into `dist/release/<version>/pack/`, which git
   ignores, and checks that the tarball holds the version, is not private (npm would refuse
   it), and has its provenance settings;
5. writes `dist/release/<version>/release.json`, and stops. Nothing is published, pushed or
   tagged.

With `--dry-run` it also puts back every file it wrote, the fragments it deleted among them, and
leaves copies of both changelogs beside the tarball to read, so you can check how the fragments
were combined. Without it, the working tree must be clean, and the changes stay
for you to commit. `--date YYYY-MM-DD` sets the release's day (default today, UTC);
`--out <folder>` packs elsewhere; `--max-workers <n>` runs the tests on fewer cores.

The release workflow, [.github/workflows/release.yml](.github/workflows/release.yml), runs the
same step as a dry run on GitHub. It starts only by hand (Actions, "Release", Run workflow, with
the version). On a branch it only checks and packs. Run on the tag `v<version>` with "publish"
ticked, a second job then stages the tarball the dry run packed on npm, once the owner approves
it in the `npm` environment. That job runs nothing from the repository: it installs npm 11
(staged publishing needs 11.15.0 or later), downloads the tarball and `release.json`, and runs
`npm stage publish <tarball> --provenance --access public --tag <tag>`, with `latest` for a
version and `preview` for a preview. A staged version is not public: it goes out only when the
owner approves it on npm, in the package's Staged Packages tab, with their own two-step sign-in.
The trusted publisher allows staging only (neither "Allow npm publish" nor "Allow npm dist-tag"
is ticked), so the workflow cannot publish on its own. No token is stored: npm trusts this
workflow by name (trusted publishing), and the job asks GitHub for a short-lived identity
(`id-token: write`) that npm checks and signs into the provenance. `scripts/__tests__/release.test.ts` holds the workflow to
this.

## The MCP Registry

Once a version is public on npm, the registry workflow,
[.github/workflows/registry.yml](.github/workflows/registry.yml), lists it in the official MCP
Registry as `io.github.gridsh/grid-aec` (CMD-8). Start it by hand on `main` (Actions, "Registry",
Run workflow, with the version). It sets that version in `server.json`, stops unless npm serves
the version under the same registry name (`mcpName`), and publishes with GitHub's short-lived
identity, which the registry trusts for the `gridsh` organisation: no token is stored. The
browser sign-in of `mcp-publisher` cannot publish under an organisation, because it cannot read
the owner's role there.

## The checks on GitHub

Every pull request, and every push to `main`, runs one workflow (QAR-4),
[.github/workflows/ci.yml](.github/workflows/ci.yml), on Linux and on Windows, on Node 22 (the
version in `.nvmrc`). It installs with `npm ci` and runs, each as its own step:
`npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run check:licenses`,
`npm run check:data` and `npm run scoreboard`. Any step that fails turns the pull request's check
red; the two systems run apart, so a failure on one still lets the other finish.

The workflow can read the repository and nothing else (`contents: read`). It uses no secret,
keeps no git credentials on the runner, and pins every action to a commit, with its release in a
comment beside it. Every text file is checked out with LF line endings, Windows too
(`.gitattributes`), so the tests read the same bytes everywhere. `scripts/__tests__/ci-workflow.test.ts`
holds the workflow to all of this.

Windows is where the file-name rules are real (`CON`, `NUL`, a name ending in a dot, `\`
between folders); tests that need a symbolic link to a file, or Unix file modes, are skipped
there and say why.

To run what the workflow runs, on your own computer:

```bash
npm ci
npm run build
npm run typecheck
npm run lint
npm test
npm run check:licenses
npm run check:data
npm run scoreboard
```

A red check only stops a merge when the repository requires it: that is a branch protection
setting on GitHub (require the two `Typecheck, lint and test` checks to pass before merging into
`main`), and it is the owner's to set.

## The checklist

Each release, in order. Tick each line in the release's issue or pull request.

1. [ ] The owner's yes for this release is recorded below: the day, the version and the steps
   it covers.
2. [ ] The fragments in `changes/`, with "Unreleased" in CHANGELOG.md, say what changed for
   people, and there is an entry for agents for each change to what a tool answers. The dry
   run's copies of both changelogs show them combined.
3. [ ] `npm run release -- <version> --dry-run` passes on a clean checkout of `main`: every gate,
   the scoreboard gate, the label test and the licence check among them.
4. [ ] The release workflow's dry run passes on `main` for the same version.
5. [ ] Tag that commit of `main` `v<version>` and push the tag: an outward step, only with the
   owner's yes for it. The tag marks the commit the package is built from, before the cut: the
   release step refuses a commit whose fragments are already in the changelogs.
6. [ ] Run the release workflow on the tag with "publish" ticked, read the dry run's
   `release.json`, approve the publish job in the `npm` environment, then approve the staged
   version on npm (the package's Staged Packages tab): an outward step, only with the owner's
   yes for it.
7. [ ] Check the package's page shows the provenance and the version, and `npm audit signatures`
   passes in an empty folder that installed it.
8. [ ] `npm run release -- <version>` on a clean checkout of the tag; read the diff, the deleted
   fragments among it; commit it on `main` as `chore(release): <version>` and push it, with the
   owner's yes.

## When publishing is approved (CMD-8)

Done: the npm account `ongrid_labs` and the organisation `ongrid-labs`, whose developers team
can publish `grid-aec` (2026-12-04 and 2026-12-05); the name `grid-aec` claimed with the
placeholders 0.0.1 and 0.0.2 (2026-12-05); `"private": true` taken out of the packed manifest; the publish
job in the release workflow; the `npm` environment on GitHub, with the owner as its only reviewer
and only `v*` tags (2026-12-05); the trusted publisher on `grid-aec` for `release.yml` in that
environment, allowed `npm stage publish` only, and its Publishing access set as on `ongrid`
(2026-12-05, to be used within two days or set again); the review of the four MPL-2.0 parts
inside `@napi-rs/canvas` (`ACCEPTED_BUNDLED` in `scripts/check-licenses.mjs`, named in `NOTICE`):
the owner keeps the canvas, with `NOTICE` and the licence texts of every part inside it, which
travel in the `.mcpb` bundle as `canvas-licenses.txt` (CMD-144, 2026-12-05). Ask for legal advice
again before Grid's licence or the way it is distributed changes. After the first release: the placeholders
`grid-aec@"<0.1.0"` deprecated (2026-12-05); the first version, 0.0.1, of the other Grid
modules unpublished, leaving 0.0.2; and the trusted publisher on `ongrid`,
set before the package was renamed, deleted (2026-12-06). The repository moved to `gridsh/grid-aec` on GitHub (2026-12-06),
and the trusted publisher on `grid-aec` was set again for it, with the same workflow, environment
and staging only (2026-12-06). The npm organisation `gridsh` was created to match it (2026-12-06);
`ongrid-labs` on npm keeps publishing access, since npm cannot rename an organisation.

These wait on the owner:

- check that `grid-aec`'s Publishing access on npm reads "Require two-factor authentication and
  disallow bypass 2fa tokens", so no stored key can publish (trusted publishing still works).

## The owner's yes

One row per outward step, written before the step happens. A step with no row does not happen.

| Day | Version | Step | Recorded by |
|---|---|---|---|
| 2026-12-04 | none | Created the npm account `ongrid_labs` and the organisation `ongrid-labs`, by the owner | Claude, after the step, from the owner's words in chat |
| 2026-12-05 | 0.0.1 | Published the placeholder `ongrid` 0.0.1 by hand from the owner's account, and gave the `ongrid-labs` developers team read and write | Claude, after the step, from the owner's words in chat ("help me with number 1") |
| 2026-12-05 | 0.0.1 | Published the placeholder `grid-aec` 0.0.1, and other Grid modules, by hand from the owner's account; gave the `ongrid-labs` developers team read and write on `grid-aec`; set its trusted publisher (staging only) and its Publishing access | Claude, after the step, from the owner's words in chat ("Published them", "done") |
| 2026-12-05 | none | Published `ongrid` 0.0.2 by hand from the owner's account: the parent package, pointing to `grid-aec` | Claude, after the step, from the owner's words in chat ("done") |
| 2026-12-05 | 0.0.2 | Published `grid-aec` 0.0.2 (the line without "not released"), `ongrid` 0.0.3 ("parent package for grid") and new wording for the other Grid modules, by hand from the owner's account | Claude, after the step, from the owner's words in chat ("remove the not released, we will release it", "parent package for grid") |
| 2026-12-05 | 0.1.0 | The first release, `grid-aec` 0.1.0 under `latest`: push `main`; tag the release commit `v0.1.0` and push the tag; run the release workflow on the tag with "publish" ticked; the owner approves the publish job in the `npm` environment and then the staged version on npm; commit the cut as `chore(release): 0.1.0` and push it | Claude, before the steps, from the owner's words in chat ("Yes, release 0.1.0") |
| 2026-12-06 | none | Unpublished 0.0.1 of the other Grid modules, leaving 0.0.2, and deleted the trusted publisher on `ongrid`, from the owner's account in the owner's terminal | Claude, before the steps, from the owner's words in chat ("lets do n1 and n2") |
| 2026-12-06 | none | Renamed the GitHub organisation `ongrid-labs` to `gridsh`, with Grid's repository in it, and created empty organisations `ongrid-labs` and `grid-sh` to hold those names, by the owner | Claude, after the step, from the owner's words in chat ("ok lets go with gridsh", "the rename is done") |
| 2026-12-06 | 0.1.1 | Set the trusted publisher on `grid-aec` again for `gridsh/grid-aec`, from the owner's account in the owner's terminal; then release `grid-aec` 0.1.1 under `latest` as 0.1.0 was: tag `main` `v0.1.1` and push the tag, run the release workflow on the tag with "publish" ticked, the owner approves the publish job and then the staged version on npm, commit the cut as `chore(release): 0.1.1` and push it; then publish `server.json` to the MCP Registry as `io.github.gridsh/grid-aec` with the owner's GitHub sign-in | Claude, before the steps, from the owner's words in chat ("lets continue, lets do it all today") |
| 2026-12-07 | 0.1.2 | Release `grid-aec` 0.1.2 under `latest`, the fix for `grid://schema/plan`, as 0.1.1 was: push `main`; tag it `v0.1.2` and push the tag; run the release workflow on the tag with "publish" ticked; the owner approves the publish job and then the staged version on npm; commit the cut as `chore(release): 0.1.2` and push it; then list it in the MCP Registry | Claude, before the steps, from the owner's words in chat ("ok fix both", of the npm release and the website) |
