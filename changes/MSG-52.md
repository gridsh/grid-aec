# 2026-12-02: door and window marks in the plan's language (MSG-52)

## For people

- A plan written in French marks its doors `P1` and its windows `F1` in the schedules, on the drawings, on the sheet and in the exports; Spanish uses `P` and `V`, German `T` and `F`. English plans are unchanged (MSG-52).

## For agents

- `grid_schedule`, `grid_view marks schedule`, `grid_sheet` and the exports mark a door, window and opening by the letters of the plan's `display.language` (`schedule.mark.door`, `.window`, `.opening` in the message files, or the plan's own words for the language); English `D`, `W`, `O` where a language has no word. No new code in the record.
