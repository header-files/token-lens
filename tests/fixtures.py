"""Synthetic Codex history shared by the browser and audit suites."""
import json
import sqlite3
import time
from contextlib import closing
from uuid import UUID


def seed(home):
    """Exercise pagination, failed turns, tools and multi-response details."""
    logs = home / "sessions"
    logs.mkdir()
    with closing(sqlite3.connect(home / "thread_history_1.sqlite")) as db:
        db.executescript("""
            CREATE TABLE thread_turns(thread_id, turn_id, status, started_at,
                                      completed_at, duration_ms, root_turn_id);
            CREATE TABLE thread_items(thread_id, turn_id, item_type, started_at_ms,
                                      completed_at_ms, item_json, rollout_ordinal);
        """)
        for i in range(16):
            thread = str(UUID(int=i + 1))
            turn = f"demo-{i}"
            start = int(time.time()) - 120 - i * 3600
            status = "failed" if i == 1 else "completed"
            db.execute("INSERT INTO thread_turns VALUES (?,?,?,?,?,?,?)",
                       (thread, turn, status, start, start + 30, 30000, turn))
            item = dict(command="git status", aggregatedOutput="Working tree clean",
                        status="completed", durationMs=500, exitCode=0)
            db.execute("INSERT INTO thread_items VALUES (?,?,?,?,?,?,?)",
                       (thread, turn, "commandExecution", start * 1000,
                        start * 1000 + 500, json.dumps(item), 1))
            records = [
                ("session_meta", dict(id=thread, session_id=thread, cwd="demo")),
                ("event_msg", dict(type="task_started", turn_attribution={"turn_trigger": "composer"})),
                ("turn_context", dict(model="demo-model", effort="medium")),
            ]
            for j in range(4):
                records.append(("event_msg", dict(type="item_completed", item={
                    "type": "AgentMessage", "content": [{"type": "Text", "text": "Example output"}],
                })))
                records.append(("token_usage_record", dict(
                    response_id=f"response-{i}-{j}", usage=dict(total_tokens=100),
                    turn_token_usage=dict(total_tokens=100 * (j + 1)))))
            with (logs / f"rollout-{thread}.jsonl").open("w", encoding="utf-8") as fp:
                for kind, payload in records:
                    print(json.dumps(dict(type=kind, timestamp=start, payload=dict(payload, turn_id=turn))), file=fp)
        db.commit()
