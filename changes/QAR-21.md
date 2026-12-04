# 2026-12-04: paths written the same way on every system, and a refusal that keeps the project folder's place to itself (QAR-21)

## For people

- On Windows, the files Grid says it wrote are named with `/` between folders, as on macOS and
  Linux (`Wrote exports/plan-areas.csv`). A path refused because it leads outside the project,
  given as a full path inside it, is named by its part inside the project, so the message no
  longer says where the project folder is on the disk. In the preview, quick clicks and
  shift-clicks reach Grid in the order they were made (QAR-21).

## For agents

- Paths in Grid's answers that are relative to the folder Grid runs in use `/` on every system.
  A refusal of an absolute path inside the project names it relative to the project folder. No
  new code in the record.
