from __future__ import annotations

import re

import markdown

REFERENCE_RE = re.compile(r'reference_by_id\("([^"]+)",\s*(\d+)\)')


def _replace_reference(match: re.Match[str]) -> str:
    text = match.group(1)
    chapter_id = int(match.group(2))
    return f'<a href="#" data-chapter-id="{chapter_id}">{text}</a>'


def render_markdown(text: str) -> str:
    with_links = REFERENCE_RE.sub(_replace_reference, text)
    return markdown.markdown(with_links, extensions=["tables", "fenced_code"])
