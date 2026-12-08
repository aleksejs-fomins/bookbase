from __future__ import annotations

from pathlib import Path

from flask import Flask, jsonify, render_template, request

from .rendering import render_markdown
from .store import BookStore


def create_app(book_path: Path) -> Flask:
    app = Flask(__name__)
    store = BookStore(book_path)
    store.initialize()
    app.config["BOOK_STORE"] = store

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/api/chapters")
    def list_chapters():
        include_body = request.args.get("include_body", "0") == "1"
        chapters = store.list_chapters(include_body=include_body)
        return jsonify({"chapters": chapters})

    @app.get("/api/chapters/<int:chapter_id>")
    def get_chapter(chapter_id: int):
        chapter = store.get_chapter(chapter_id)
        if chapter is None:
            return jsonify({"error": "chapter not found"}), 404
        return jsonify(chapter)

    @app.post("/api/chapters")
    def create_chapter():
        payload = request.get_json(force=True, silent=False)
        try:
            chapter = store.create_chapter(
                name=str(payload.get("name", "")),
                tags=list(payload.get("tags", [])),
                body=str(payload.get("body", "")),
            )
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        return jsonify(chapter), 201

    @app.put("/api/chapters/<int:chapter_id>")
    def update_chapter(chapter_id: int):
        payload = request.get_json(force=True, silent=False)
        try:
            chapter = store.update_chapter(
                chapter_id=chapter_id,
                name=str(payload.get("name", "")),
                tags=list(payload.get("tags", [])),
                body=payload.get("body"),
            )
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        except KeyError:
            return jsonify({"error": "chapter not found"}), 404
        return jsonify(chapter)

    @app.patch("/api/chapters/<int:chapter_id>/body")
    def update_body(chapter_id: int):
        payload = request.get_json(force=True, silent=False)
        try:
            chapter = store.update_body(chapter_id=chapter_id, body=str(payload.get("body", "")))
        except KeyError:
            return jsonify({"error": "chapter not found"}), 404
        return jsonify(chapter)

    @app.delete("/api/chapters/<int:chapter_id>")
    def delete_chapter(chapter_id: int):
        try:
            chapter = store.delete_chapter(chapter_id)
        except KeyError:
            return jsonify({"error": "chapter not found"}), 404
        return jsonify(chapter)

    @app.post("/api/chapters/restore")
    def restore_chapter():
        payload = request.get_json(force=True, silent=False)
        try:
            chapter = store.restore_chapter(payload)
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        return jsonify(chapter), 201

    @app.get("/api/tags")
    def list_tags():
        q = request.args.get("q", "")
        return jsonify({"tags": store.list_tag_suggestions(q)})

    @app.post("/api/render")
    def render_preview():
        payload = request.get_json(force=True, silent=False)
        html = render_markdown(str(payload.get("body", "")))
        return jsonify({"html": html})

    @app.get("/api/render/<int:chapter_id>")
    def render_chapter(chapter_id: int):
        chapter = store.get_chapter(chapter_id)
        if chapter is None:
            return jsonify({"error": "chapter not found"}), 404
        return jsonify({"html": render_markdown(chapter["body"])})

    return app
