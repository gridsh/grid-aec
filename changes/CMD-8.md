# 2026-12-05: the plugin and its marketplaces are at the repository's top (CMD-8)

## For people

- Grid's repository moved to `gridsh/grid-aec` on GitHub; the old address no longer leads to it.
  The registry name is `io.github.gridsh/grid-aec` from this release on (CMD-8).
- Claude Code, Codex and Cursor add Grid by the repository's name: its top now holds their
  marketplaces and the plugin they list, with Grid's tool server and its five skills. The lines
  are `/plugin marketplace add gridsh/grid-aec`, then `/plugin install grid@grid` (Claude
  Code), and `codex plugin marketplace add gridsh/grid-aec` (Codex) (CMD-8).
- The plugin has a manifest for Cursor too, `.cursor-plugin/plugin.json`, beside the ones for
  Claude Code and Codex (CMD-8).
- The README and `docs/from-code.md` say Grid is on npm as `grid-aec`, and no longer that it is
  not published (CMD-8).

## For agents

- `repositoryFiles(version)` in `listing.ts` makes the files at the top: the marketplaces for
  Claude Code (`.claude-plugin/`), Codex (`.agents/plugins/`) and Cursor (`.cursor-plugin/`), the
  plugin under `plugins/grid/` and the registry's `server.json`. `npm run listing --workspace
  grid-aec` writes them, a test holds the committed files to them, and the release step raises
  the version in each that carries it (`LISTED_FILES`). `GITHUB_REPO` (`gridsh/grid-aec`) is the
  repository the plugin lines name; `REPOSITORY` and `MCP_NAME` follow the owner. No new code in the record.
