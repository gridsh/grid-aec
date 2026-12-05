# 2026-12-05: Grid's repository is ongrid-labs/grid-aec, and its package is grid-aec (CMD-8)

## For people

- Grid's repository moved to `ongrid-labs/grid-aec` on GitHub. The plugin lines are now
  `/plugin marketplace add ongrid-labs/grid-aec` (Claude Code) and
  `codex plugin marketplace add ongrid-labs/grid-aec` (Codex) (CMD-8).
- Grid's npm package is `grid-aec`, the same name as its repository: agents start Grid with
  `npx -y grid-aec mcp`, and a program imports it with `import { checkPlan } from 'grid-aec'`.
  The commands are `grid` and `grid-aec`; `ongrid` is no longer one of them (CMD-8).

## For agents

- The package's `repository` and `homepage`, the plugins' `author` and `repository` and the
  registry's `server.json` name `https://github.com/ongrid-labs/grid-aec`. The package is
  `grid-aec`, and the registry name (`mcpName`) is `io.github.ongrid-labs/grid-aec`. No new code
  in the record.
