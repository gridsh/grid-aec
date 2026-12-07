# 2026-12-07: the plan's JSON Schema reads from the installed package again (CMD-7)

## For people

- An agent that reads the plan's JSON Schema (`grid://schema/plan`) gets it: in 0.1.1 it ended
  Grid's tool server, and every Grid tool with it (CMD-7).

## For agents

- `resources/read` of `grid://schema/plan` answers with the schema; the built command in 0.1.1
  stopped with `NAME_MAX is not defined`. A resource that fails to read now answers with JSON-RPC
  error -32603 and the server goes on. No new code in the record.
