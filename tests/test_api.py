from pathlib import Path

from bookbase.app import create_app


def build_client(tmp_path: Path):
    app = create_app(tmp_path / "book.parquet")
    app.config.update(TESTING=True)
    return app.test_client()


def test_chapter_endpoints(tmp_path: Path):
    client = build_client(tmp_path)

    created = client.post(
        "/api/chapters",
        json={"name": "Chapter A", "tags": ["alpha"], "body": "Hello"},
    )
    assert created.status_code == 201
    chapter = created.get_json()
    chapter_id = chapter["id"]

    listed = client.get("/api/chapters?include_body=0").get_json()["chapters"]
    assert listed[0]["id"] == chapter_id
    assert "body" not in listed[0]

    detail = client.get(f"/api/chapters/{chapter_id}")
    assert detail.status_code == 200
    assert detail.get_json()["name"] == "Chapter A"

    patched = client.patch(f"/api/chapters/{chapter_id}/body", json={"body": "Changed"})
    assert patched.status_code == 200
    assert patched.get_json()["body"] == "Changed"


def test_render_and_restore(tmp_path: Path):
    client = build_client(tmp_path)
    created = client.post(
        "/api/chapters",
        json={"name": "One", "tags": ["t"], "body": 'Go to reference_by_id("Two", 2)'},
    ).get_json()
    client.post("/api/chapters", json={"name": "Two", "tags": ["t2"], "body": "target"})

    rendered = client.get(f"/api/render/{created['id']}")
    assert rendered.status_code == 200
    assert 'data-chapter-id="2"' in rendered.get_json()["html"]

    deleted = client.delete(f"/api/chapters/{created['id']}")
    assert deleted.status_code == 200
    restored = client.post("/api/chapters/restore", json=deleted.get_json())
    assert restored.status_code == 201
