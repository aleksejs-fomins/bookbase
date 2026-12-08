from __future__ import annotations

import json
import shutil
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

import polars as pl


@dataclass(frozen=True)
class Chapter:
    id: int
    name: str
    tags: list[str]
    body: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "tags": self.tags,
            "body": self.body,
        }


class BookStore:
    def __init__(self, path: Path) -> None:
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)

    def initialize(self) -> None:
        if self.path.exists():
            timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
            backup = self.path.with_name(f"{self.path.stem}.{timestamp}.bak{self.path.suffix}")
            shutil.copy2(self.path, backup)
        else:
            self._write_rows([])

    def list_chapters(self, include_body: bool = True) -> list[dict[str, Any]]:
        rows = sorted(self._read_rows(), key=lambda row: int(row["id"]))
        out: list[dict[str, Any]] = []
        for row in rows:
            item = {
                "id": int(row["id"]),
                "name": str(row["name"]),
                "tags": self._parse_tags(row["tags"]),
            }
            if include_body:
                item["body"] = str(row["body"])
            out.append(item)
        return out

    def get_chapter(self, chapter_id: int) -> dict[str, Any] | None:
        for row in self._read_rows():
            if int(row["id"]) == chapter_id:
                return {
                    "id": int(row["id"]),
                    "name": str(row["name"]),
                    "tags": self._parse_tags(row["tags"]),
                    "body": str(row["body"]),
                }
        return None

    def create_chapter(self, name: str, tags: list[str], body: str = "") -> dict[str, Any]:
        self._validate_meta(name, tags)
        rows = self._read_rows()
        max_id = max((int(row["id"]) for row in rows), default=0)
        chapter = Chapter(
            id=max_id + 1,
            name=name.strip(),
            tags=self._normalize_tags(tags),
            body=body,
        )
        rows.append(self._chapter_row(chapter))
        self._write_rows(rows)
        return chapter.to_dict()

    def update_chapter(self, chapter_id: int, name: str, tags: list[str], body: str | None = None) -> dict[str, Any]:
        self._validate_meta(name, tags)
        rows = self._read_rows()
        found = False
        for row in rows:
            if int(row["id"]) == chapter_id:
                row["name"] = name.strip()
                row["tags"] = json.dumps(self._normalize_tags(tags))
                if body is not None:
                    row["body"] = str(body)
                found = True
                break
        if not found:
            raise KeyError(f"chapter {chapter_id} not found")
        self._write_rows(rows)
        chapter = self.get_chapter(chapter_id)
        assert chapter is not None
        return chapter

    def update_body(self, chapter_id: int, body: str) -> dict[str, Any]:
        rows = self._read_rows()
        found = False
        for row in rows:
            if int(row["id"]) == chapter_id:
                row["body"] = body
                found = True
                break
        if not found:
            raise KeyError(f"chapter {chapter_id} not found")
        self._write_rows(rows)
        chapter = self.get_chapter(chapter_id)
        assert chapter is not None
        return chapter

    def delete_chapter(self, chapter_id: int) -> dict[str, Any]:
        chapter = self.get_chapter(chapter_id)
        if chapter is None:
            raise KeyError(f"chapter {chapter_id} not found")
        rows = [row for row in self._read_rows() if int(row["id"]) != chapter_id]
        self._write_rows(rows)
        return chapter

    def restore_chapter(self, chapter: dict[str, Any]) -> dict[str, Any]:
        chapter_id = int(chapter["id"])
        if self.get_chapter(chapter_id) is not None:
            raise ValueError(f"chapter {chapter_id} already exists")
        self._validate_meta(str(chapter["name"]), list(chapter["tags"]))
        chapter_obj = Chapter(
            id=chapter_id,
            name=str(chapter["name"]).strip(),
            tags=self._normalize_tags(list(chapter["tags"])),
            body=str(chapter.get("body", "")),
        )
        rows = self._read_rows()
        rows.append(self._chapter_row(chapter_obj))
        rows.sort(key=lambda row: int(row["id"]))
        self._write_rows(rows)
        return chapter_obj.to_dict()

    def list_tag_suggestions(self, query: str = "") -> list[str]:
        q = query.strip().lower()
        tags: set[str] = set()
        for chapter in self.list_chapters(include_body=False):
            tags.update(chapter["tags"])
        ordered = sorted(tags, key=lambda tag: tag.lower())
        if not q:
            return ordered[:15]
        return [tag for tag in ordered if q in tag.lower()][:15]

    @staticmethod
    def _normalize_tags(tags: list[str]) -> list[str]:
        seen: set[str] = set()
        result: list[str] = []
        for raw in tags:
            tag = raw.strip()
            if not tag:
                continue
            lower = tag.lower()
            if lower in seen:
                continue
            seen.add(lower)
            result.append(tag)
        return result

    def _validate_meta(self, name: str, tags: list[str]) -> None:
        if not name.strip():
            raise ValueError("name must not be empty")
        if len(self._normalize_tags(tags)) == 0:
            raise ValueError("tags must not be empty")

    @staticmethod
    def _parse_tags(raw_tags: Any) -> list[str]:
        text = str(raw_tags).strip()
        if not text:
            return []
        value = json.loads(text)
        if not isinstance(value, list):
            return []
        return [str(tag) for tag in value]

    @staticmethod
    def _chapter_row(chapter: Chapter) -> dict[str, Any]:
        return {
            "id": chapter.id,
            "name": chapter.name,
            "tags": json.dumps(chapter.tags),
            "body": chapter.body,
        }

    def _read_rows(self) -> list[dict[str, Any]]:
        if not self.path.exists():
            return []
        frame = pl.read_parquet(self.path)
        for col in ("id", "name", "tags", "body"):
            if col not in frame.columns:
                if col == "id":
                    frame = frame.with_columns(pl.lit(None).cast(pl.Int64).alias("id"))
                else:
                    frame = frame.with_columns(pl.lit("").alias(col))
        return frame.select(["id", "name", "tags", "body"]).to_dicts()

    def _write_rows(self, rows: list[dict[str, Any]]) -> None:
        if rows:
            frame = pl.DataFrame(rows).select(
                pl.col("id").cast(pl.Int64),
                pl.col("name").cast(pl.Utf8),
                pl.col("tags").cast(pl.Utf8),
                pl.col("body").cast(pl.Utf8),
            )
        else:
            frame = pl.DataFrame(
                schema={
                    "id": pl.Int64,
                    "name": pl.Utf8,
                    "tags": pl.Utf8,
                    "body": pl.Utf8,
                }
            )
        frame.write_parquet(self.path)
