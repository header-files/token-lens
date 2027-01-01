"""Compare local aggregate counts against a user-created, untracked baseline."""
import argparse
import json
import os
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from sqlite3 import Error as DatabaseError

from backend.reader import Reader


BASELINE = Path(".local/audit.json")


def measure(reader, cutoff_ms):
    turns = [t for t in reader.snapshot()["turns"]
             if t["start"] is not None and t["start"] < cutoff_ms]
    owners = {t["id"]: t["session"] for t in turns}
    counts = Counter(sessions=len(set(owners.values())), threads=len({t["thread"] for t in turns}),
                     turns=len(turns), unique_turns=len(owners), roots=len({t["root"] for t in turns}))
    ids = set()
    for t in turns:
        counts[t["status"]] += 1
        counts["double_id_turns"] += t["projection"] != t["thread"]
        counts["root_session_mismatches"] += owners.get(t["root"]) != t["session"]
        if t["parent"]:
            counts["parent_links"] += 1
            counts["broken_parents"] += t["parent"] not in owners
        counts["duration_ms"] += t["ms"] or 0
        counts["ttft_present"] += t["ttft"] is not None
        counts["activities"] += t["items"]
        for tool in t["tools"]:
            counts["tools"] += tool["count"]
            counts["tool_failures"] += tool["failed"]
            counts["tools_timed"] += tool["timed"]
            counts["tool_ms"] += tool["ms"]
        if t["trigger"] == "guardian_review":
            counts["guardian_reviews"] += 1
            counts["review_tokens"] += (t["usage"] or {}).get("total", 0)
        detail = reader.detail(t["id"])
        usage = Counter()
        for response in detail["responses"]:
            ids.add(response["id"])
            usage.update({k: v for k, v in response["usage"].items() if v is not None})
        counts["responses"] += t["responses"]
        recorded = {k: v for k, v in (t["usage"] or {}).items() if v is not None}
        counts["response_mismatches"] += (
            len(detail["responses"]) != t["responses"]
            or dict(usage) != recorded
        )
        if t["usage"] is not None:
            counts["turns_with_usage"] += 1
            counts.update(recorded)
    counts["unique_responses"] = len(ids)
    return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--record", action="store_true", help="Create a new local baseline")
    args = parser.parse_args()
    if args.record and BASELINE.exists():
        parser.error("Baseline exists. Move it aside before recording another.")
    if not args.record and not BASELINE.exists():
        parser.error("No baseline. Create it first with --record.")
    try:
        home = Path(os.getenv("CODEX_HOME") or "~/.codex").expanduser()
        reference = {} if args.record else json.loads(BASELINE.read_text(encoding="utf-8"))
        before = datetime.now(timezone.utc) if args.record else datetime.fromisoformat(reference["before"])
        actual = measure(Reader(home), int(before.timestamp() * 1000))
        if args.record:
            if not actual["turns"]:
                parser.error("No turns found. Check CODEX_HOME.")
            BASELINE.parent.mkdir(mode=0o700, exist_ok=True)
            with BASELINE.open("x", encoding="utf-8") as out:
                json.dump({"before": before.isoformat(), "counts": actual}, out, indent=2)
            print("Saved aggregate counts to", BASELINE)
            return 0
        expected = Counter(reference["counts"])
    except (DatabaseError, OSError, ValueError, KeyError, TypeError) as exc:
        print("Could not read the profile or baseline:", type(exc).__name__)
        return 2
    changed = [k for k in sorted(expected.keys() | actual.keys()) if expected[k] != actual[k]]
    for key in changed:
        print("Changed:", key)
    print("FAIL" if changed else "PASS", "local aggregate comparison")
    return int(bool(changed))


if __name__ == "__main__":
    raise SystemExit(main())
