from pathlib import Path

from bookbase.store import BookStore


def test_create_update_delete_restore(tmp_path: Path):
    book_path = tmp_path / "book.parquet"
    store = BookStore(book_path)
    store.initialize()

    ch1 = store.create_chapter(name="Intro", tags=["start", "guide"], body="# Hello")
    assert ch1["id"] == 1
    assert ch1["name"] == "Intro"

    updated = store.update_chapter(ch1["id"], name="Introduction", tags=["guide"], body="Updated")
    assert updated["name"] == "Introduction"
    assert updated["tags"] == ["guide"]

    deleted = store.delete_chapter(ch1["id"])
    assert deleted["id"] == ch1["id"]
    assert store.get_chapter(ch1["id"]) is None

    restored = store.restore_chapter(deleted)
    assert restored["id"] == ch1["id"]
    assert store.get_chapter(ch1["id"]) is not None


def test_initialize_creates_backup(tmp_path: Path):
    book_path = tmp_path / "book.parquet"
    store = BookStore(book_path)
    store.initialize()
    store.create_chapter(name="One", tags=["x"], body="")

    store_2 = BookStore(book_path)
    store_2.initialize()

    backups = list(tmp_path.glob("book.*.bak.parquet"))
    assert len(backups) == 1
