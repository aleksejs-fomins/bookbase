from __future__ import annotations

import argparse
from pathlib import Path

from bookbase.app import create_app


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run the Bookbase editor.")
    parser.add_argument("book_path", help="Path to the book parquet file.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=5000)
    parser.add_argument("--debug", action="store_true")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    app = create_app(Path(args.book_path))
    app.run(host=args.host, port=args.port, debug=args.debug)


if __name__ == "__main__":
    main()
