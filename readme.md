# Bookbase

Local browser-based Python app for building hyperlink-based books, powered by Flask.

## System requirements

- Python 3.11+
- `uv`

## Setup

```bash
uv sync
```

## Run

```bash
uv run web.py path_to_book.parquet
```

If `path_to_book.parquet` does not exist, a new book is created.  
Then open http://127.0.0.1:5000 in your browser.

## Functional requirements

### Book model

1. A book is a database stored as a single Parquet file (`one book = one file`).
2. Chapter content is authored in Markdown.
3. Each chapter is one database row.
4. Each chapter stores: `id`, `name`, `tags`, and `body`.
5. Chapters can reference each other from Markdown using a special token such as `reference_by_id("Some Text", id)`. During rendering, this token is converted into a hyperlink that uses the target chapter URL and the provided link text.

### Editor application

1. The editor is a website.
2. It starts from terminal with `uv run web.py path_to_book.parquet`.
3. Edits are autosaved.
4. On startup, the previous book file is backed up in the same folder.
5. The app has multiple tabs.
6. The **Contents** tab shows all chapter rows except the `body` column.
7. The **Chapter** tab is split into **Editor** and **Render** panes.
8. **Render** shows HTML output of the currently open chapter.
9. **Editor** is a browser text editor for writing Markdown directly.
10. Clicking a hyperlink in the rendered chapter opens the referenced chapter in both panes.
11. Above render, **Back** and **Forward** buttons navigate per-session chapter history (browser-like behavior).
12. Typing in editor updates render in real time.
13. Editor supports standard shortcuts (`Ctrl/Cmd+C`, `V`, `Z`, `Y`) and basic Markdown formatting (`Ctrl/Cmd+B`, etc.), plus:
    - `Ctrl/Cmd+T`: insert an empty 3×3 table
    - `Ctrl/Cmd+U`: create a URL/reference
14. With selected text + `Ctrl/Cmd+U`, show a small suggestion menu of likely chapter targets:
    - initial suggestions are based on similarity between selected text and chapter names
    - typing in the menu refines suggestions
    - choosing an entry inserts a reference token using the selected chapter `id`
15. Reference tokens are visually highlighted in editor (for example, blue text).
16. The **Chapter** tab cannot be opened unless a chapter is active.
17. Double-clicking a row in **Contents** opens that chapter in **Chapter** tab.
18. `Ctrl/Cmd+N` opens a popup to create new chapter metadata.
19. Chapter metadata form includes all non-body fields; `id` is auto-incremented, shown, and read-only.
20. Tag input behavior:
    - tags are shown as colored boxes/chips
    - suggestions come from existing tags
    - `Esc` closes suggestions
    - `Enter` confirms a tag
21. Chapter creation is blocked if required fields are empty (`body` may be empty initially).
22. A chapter is created only after clicking **Create**; if popup is closed, no chapter is created.
23. In **Contents**, left-clicking a chapter opens a dropdown with:
    - **Delete**
    - **Edit meta fields** (opens the same popup pre-filled, with **Save changes** instead of **Create**)
24. Deleting a chapter can be undone with `Ctrl/Cmd+Z` in the same local session.
