"""Хранение заявок в SQLite."""
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS requests (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT    NOT NULL,
    topic      TEXT    NOT NULL DEFAULT 'project',  -- project или question
    service    TEXT    NOT NULL,  -- у вопроса пустая строка
    project    TEXT    NOT NULL,
    person     TEXT    NOT NULL,
    email      TEXT    NOT NULL,
    consent    TEXT    NOT NULL,  -- редакция политики, с которой согласился клиент
    notified   INTEGER NOT NULL DEFAULT 0
)
"""


def connect(path):
    connection = sqlite3.connect(path, timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


def init(path):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with closing(connect(path)) as connection, connection:
        connection.execute(SCHEMA)
        # База из версии без темы: добавить столбец, старые заявки — проекты
        columns = {row["name"] for row in connection.execute("PRAGMA table_info(requests)")}
        if "topic" not in columns:
            connection.execute(
                "ALTER TABLE requests ADD COLUMN topic TEXT NOT NULL DEFAULT 'project'"
            )


def add(path, data):
    """Сохраняет заявку и возвращает её номер."""
    created_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with closing(connect(path)) as connection, connection:
        cursor = connection.execute(
            "INSERT INTO requests (created_at, topic, service, project, person, email, consent)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (created_at, data.get("topic", "project"), data["service"], data["project"],
             data["person"], data["email"], data["consent"]),
        )
        return cursor.lastrowid


def mark_notified(path, request_id):
    with closing(connect(path)) as connection, connection:
        connection.execute("UPDATE requests SET notified = 1 WHERE id = ?", (request_id,))


def latest(path, limit):
    with closing(connect(path)) as connection:
        rows = connection.execute(
            "SELECT * FROM requests ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(row) for row in rows]
