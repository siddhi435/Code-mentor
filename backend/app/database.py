from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4


DB_PATH = Path(__file__).resolve().parent.parent / "data" / "answerwise.sqlite3"


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database() -> None:
    with _connect() as connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS code_reviews (
                id TEXT PRIMARY KEY,
                task TEXT NOT NULL,
                language TEXT NOT NULL,
                code TEXT NOT NULL,
                overview TEXT NOT NULL,
                strengths_json TEXT NOT NULL,
                findings_json TEXT NOT NULL,
                next_step TEXT NOT NULL,
                asked_at TEXT NOT NULL,
                demo INTEGER NOT NULL
            )"""
        )


def save_review(task: str, language: str, code: str, review: dict) -> dict:
    record = {
        "id": uuid4().hex,
        "task": task,
        "language": language,
        "code": code,
        "overview": review["overview"],
        "strengths_json": json.dumps(review["strengths"], ensure_ascii=False),
        "findings_json": json.dumps(review["findings"], ensure_ascii=False),
        "next_step": review["next_step"],
        "asked_at": datetime.now(timezone.utc).isoformat(),
        "demo": int(review.get("demo", False)),
    }
    with _connect() as connection:
        connection.execute(
            """INSERT INTO code_reviews
            (id, task, language, code, overview, strengths_json, findings_json, next_step, asked_at, demo)
            VALUES (:id, :task, :language, :code, :overview, :strengths_json, :findings_json, :next_step, :asked_at, :demo)""",
            record,
        )
    return _deserialize(record)


def list_reviews(limit: int = 30) -> list[dict]:
    with _connect() as connection:
        rows = connection.execute(
            "SELECT * FROM code_reviews ORDER BY asked_at DESC LIMIT ?", (limit,)
        ).fetchall()
    return [_deserialize(dict(row)) for row in rows]


def _deserialize(record: dict) -> dict:
    return {
        "id": record["id"],
        "task": record["task"],
        "language": record["language"],
        "code": record["code"],
        "overview": record["overview"],
        "strengths": json.loads(record["strengths_json"]),
        "findings": json.loads(record["findings_json"]),
        "next_step": record["next_step"],
        "asked_at": record["asked_at"],
        "demo": bool(record["demo"]),
    }
