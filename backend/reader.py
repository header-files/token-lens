"""Read local Codex history without modifying the profile or retaining message bodies."""
from __future__ import annotations

import json
import re
import sqlite3
import subprocess
import time
import zlib

from collections import defaultdict
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

from . import inspection


def _stamp(path):
    try:
        s = path.stat()
        return s.st_ino, s.st_size, s.st_mtime_ns
    except FileNotFoundError:
        return None


@contextmanager
def _db(path):
    con = sqlite3.connect(path.as_uri() + '?mode=ro', uri=True, timeout=2)
    try:
        con.execute('PRAGMA query_only = ON')
        con.execute('BEGIN')
        con.row_factory = sqlite3.Row
        yield con
    finally:
        con.close()


def _millis(value):
    if isinstance(value, (int, float)):
        return int(value * 1000)
    if value:
        try:
            return int(datetime.fromisoformat(value.replace('Z', '+00:00')).timestamp() * 1000)
        except (TypeError, ValueError, AttributeError):
            pass
    return None


# Display names only. Do not fall back to threads.title (often the first user message).
_SECRET = re.compile(
    r'(?i)(?:https?://|/Users/|/home/|sk-|gh[pousr]_|github_pat_|xox[baprs]-)\S+|'
    r'(?:password|token|secret|api[-_ ]?key|密码|密钥)\s*[:=：]\s*\S+|'
    r'bearer\s+\S+|\S+@\S+\.\S+|[a-z0-9_./+-]{38,}'
)


def _label(value):
    if not isinstance(value, str):
        return ''
    return _SECRET.sub('•••', ' '.join((value or '').split()))[:96]


def _count(value):
    # JSON booleans are Python integers, but not usable measurements.
    return type(value) is int and 0 <= value <= 2**53 - 1


def _usage(value):
    if value is None:
        return None
    if not isinstance(value, dict) or not _count(value.get('total_tokens')):
        raise ValueError('invalid usage total')
    usage = dict(input=value.get('input_tokens'), cached=value.get('cached_input_tokens'),
                 write=value.get('cache_write_input_tokens'), output=value.get('output_tokens'),
                 reasoning=value.get('reasoning_output_tokens'), total=value['total_tokens'])
    if any(n is not None and not _count(n) for n in usage.values()):
        raise ValueError('invalid usage breakdown')
    return usage


@dataclass
class Log:
    stamp: tuple | None = None
    offset: int = 0
    checksum: int = 0
    meta: dict = field(default_factory=dict)
    turns: dict = field(default_factory=dict)
    errors: int = 0
    pending: bool = False

    def consume(self, line):
        # Skip potentially multi-megabyte embedded media, responses and history.
        head = line[:256]
        if not any(tag in head for tag in (b'"session_meta"', b'"turn_context"',
                                           b'"token_usage_record"', b'"event_msg"')):
            if b'"type"' in head and line.endswith((b'}\n', b'}\r\n', b'}')):
                return
        if b'"event_msg"' in head and any(tag in head for tag in (
                b'"item_completed"', b'"thread_settings_applied"', b'"token_count"',
                b'"raw_response_completed"')):
            return
        obj = json.loads(line)
        p = obj.get('payload') or {}
        kind = obj.get('type')
        if kind == 'session_meta' and not self.meta and p.get('id'):
            if any(p.get(k) is not None and not isinstance(p[k], str)
                   for k in ('id', 'session_id', 'parent_thread_id', 'forked_from_id', 'cwd')):
                raise ValueError('invalid session metadata')
            self.meta = {k: p.get(k) for k in (
                'id', 'session_id', 'parent_thread_id', 'forked_from_id',
                'agent_nickname', 'timestamp', 'cwd')}
            return
        turn = p.get('turn_id')
        if not turn:
            return
        info = self.turns.setdefault(turn, {})
        if kind == 'turn_context':
            info.update(model=p.get('model'), effort=p.get('effort'))
        elif kind == 'event_msg':
            if p.get('type') == 'task_started':
                attr = p.get('turn_attribution') or {}
                info.update(parent=attr.get('parent_turn_id'), trigger=attr.get('turn_trigger'))
            if p.get('time_to_first_token_ms') is not None:
                if not _count(p['time_to_first_token_ms']):
                    raise ValueError('invalid first token delay')
                info['ttft'] = p['time_to_first_token_ms']
        elif kind == 'token_usage_record':
            # Either side can be valid even when the other measurement is bad.
            try:
                if usage := _usage(p.get('turn_token_usage')):
                    info['usage'] = usage
            except ValueError:
                self.errors += 1
            if p.get('response_id') and (usage := _usage(p.get('usage'))):
                info.setdefault('responses', {})[p['response_id']] = dict(
                    id=p['response_id'], time=_millis(obj.get('timestamp')), model=_label(p.get('model')) or None, usage=usage)

    def matches_prefix(self, path):
        # An in-place rewrite can grow without changing the inode. Check only
        # changed files, without reparsing old JSON or keeping any raw text.
        remaining, checksum = self.offset, 0
        with path.open('rb') as stream:
            while remaining:
                chunk = stream.read(min(remaining, 1024 * 1024))
                if not chunk:
                    return False
                checksum = zlib.crc32(chunk, checksum)
                remaining -= len(chunk)
        return checksum == self.checksum

    def read(self, path, stamp):
        self.pending = False
        if path.suffix == '.zst':
            with subprocess.Popen(['zstd', '-qdc', '--', str(path)],
                                  stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as proc:
                for line in proc.stdout:
                    self.parse(line)
                if proc.wait():
                    raise OSError('zstd')
        else:
            with path.open('rb') as stream:
                stream.seek(self.offset)
                remaining = stamp[1] - self.offset
                while remaining > 0:
                    line = stream.readline(remaining)
                    if not line:
                        raise OSError('log truncated during scan')
                    if not line.endswith(b'\n'):
                        # A valid final JSON object need not be newline-terminated.
                        try:
                            json.loads(line)
                        except ValueError:
                            self.pending = True
                            break
                    if line not in (b'\n', b'\r\n'):
                        self.parse(line)
                    self.checksum = zlib.crc32(line, self.checksum)
                    self.offset += len(line)
                    remaining -= len(line)
        self.stamp = stamp

    def parse(self, line):
        try:
            self.consume(line)
        except (ValueError, AttributeError, TypeError, KeyError):
            self.errors += 1


_BASIC = {'commandExecution', 'fileChange', 'webSearch', 'imageView', 'imageGeneration'}
_KNOWN = frozenset("""
    git gh diff patch ls pwd cd find grep rg sed awk sort uniq cat head tail cut
    zip unzip tar zstd gzip file stat wc du df which echo mkdir cp mv rm touch
    chmod curl wget env date python python3 pip pip3 npm npx pnpm yarn node bun
    swift xcodebuild cargo rustc go java javac ruby gem brew make cmake docker
    open sqlite3 jq ffmpeg ffprobe pytest perl powershell bash sh zsh
""".split())


def _program(command):
    # Codex wraps commands in a login shell. Extract the executable, never its arguments.
    text = re.sub(r'^\s*(?:/\S+/)?(?:ba|z)?sh\s+-l?c\s+', '', (command or '')[:512])
    match = re.match(r'''[\s'"]*(?:/\S+/)?([a-zA-Z0-9_-]+)(?:[\s'"|;&]|$)''', text)
    return match[1] if match and match[1] in _KNOWN else ''


def _item(row):
    typ, start, end, raw = row
    obj = json.loads(raw) if raw else {}
    name = typ if typ in _BASIC else None
    summary = ''
    if typ == 'commandExecution':
        actions = {v.get('type') for v in obj.get('commandActions') or []}
        labels = [label for code, label in (
            ('read', '读取文件'), ('listFiles', '列出文件'), ('search', '查找内容')
        ) if code in actions]
        summary = ' · '.join(filter(None, [_program(obj.get('command')), *labels])) or '终端命令'
    elif typ == 'fileChange':
        summary = f"涉及 {len(obj.get('changes') or [])} 个文件"
    elif typ == 'webSearch':
        summary = f"{len(obj.get('results') or [])} 条结果"
    elif typ in ('mcpToolCall', 'collabAgentToolCall'):
        prefix = 'mcp:' if typ == 'mcpToolCall' else 'agent:'
        tool = str(obj.get('tool') or '')
        name = prefix + (tool if re.fullmatch(r'[\w.:-]{1,120}', tool) else 'unknown')
    elif typ == 'agentMessage':
        summary = {'commentary': '进度消息', 'final_answer': '最终回复'}.get(obj.get('phase'), '')
    elif typ == 'subAgentActivity':
        summary = {'started': '启动', 'completed': '完成', 'interacted': '交互'}.get(obj.get('kind'), '')
    return dict(type=typ, name=name, start=start, end=end, ms=obj.get('durationMs'),
                status=obj.get('status'), exit=obj.get('exitCode'), summary=summary)


def _tools(items):
    tools = {}
    for item in items:
        if not (name := item['name']):
            continue
        entry = tools.setdefault(name, dict(name=name, count=0, failed=0, timed=0, ms=0))
        entry['count'] += 1
        if item['status'] in ('failed', 'error') or item['exit'] not in (None, 0):
            entry['failed'] += 1
        if item['ms'] is not None:
            entry['ms'] += item['ms']
            entry['timed'] += 1
    return list(tools.values())


class Reader:
    def __init__(self, home: Path):
        self.home = Path(home).expanduser().resolve()
        self.state = self.home / 'state_5.sqlite'
        self.index = self.home / 'session_index.jsonl'
        self.history = self.home / 'thread_history_1.sqlite'
        self.logs = {}
        self.item_cache = {}
        self.version = None
        self.last = None
        self.details = {}
        self.turn_sources = {}

    def _load_logs(self, paths, warnings):
        logs = {}
        retry = False
        for path, stamp in paths.items():
            old = self.logs.get(path)
            if old and old.stamp == stamp:
                logs[path] = old
                continue
            # Appends resume at the last newline. Replacements, compaction and
            # truncation require a fresh index.
            append = old and path.suffix == '.jsonl' and old.stamp[0] == stamp[0] and stamp[1] > old.stamp[1]
            try:
                log = old if append and old.matches_prefix(path) else Log()
                log.read(path, stamp)
                logs[path] = log
            except OSError:
                retry = True
                if old:
                    logs[path] = old
                warnings.add('部分日志暂不可读，请检查目录权限和 zstd。')
        if n := sum(log.errors for log in logs.values()):
            warnings.add(f'已跳过 {n} 条格式异常的日志记录。')
        if any(log.pending for log in logs.values()):
            warnings.add('日志末行尚未写完，等待下次同步。')
        self.logs = logs
        return retry

    def _threads(self, warnings):
        info = {}
        spawn = {}
        if self.state.exists():
            with _db(self.state) as db:
                for row in db.execute("""SELECT t.id, t.name, t.cwd, t.created_at_ms,
                                         t.agent_nickname, p.name AS project
                                         FROM threads t LEFT JOIN projects p ON t.project_id=p.id"""):
                    info[row['id']] = dict(row)
                spawn = dict(db.execute('SELECT child_thread_id, parent_thread_id FROM thread_spawn_edges'))
        else:
            warnings.add('缺少 state_5.sqlite，部分线程信息不可用。')
        names = {}
        if self.index.is_file() and not self.index.is_symlink():
            try:
                with self.index.open('rb') as stream:
                    for line in stream:
                        try:
                            entry = json.loads(line)
                            names[entry['id']] = entry['thread_name']
                        except (ValueError, TypeError, KeyError):
                            warnings.add('会话索引有部分记录暂时无法解析。')
            except OSError:
                warnings.add('会话索引不可读，使用状态库的会话名。')
        by_file, metas = {}, {}
        for path, log in self.logs.items():
            if not log.meta:
                continue
            tid = log.meta['id']
            stem = path.name.split('.jsonl')[0]
            match = re.search(r'([a-fA-F0-9-]{36})$', stem)
            projection = match.group(1) if match else tid
            by_file[projection] = log
            if tid not in metas or tid == projection:
                metas[tid] = log.meta
        threads, sessions = {}, {}
        for tid in dict.fromkeys([*info, *metas]):
            meta, row = metas.get(tid, {}), info.get(tid, {})
            sid = meta.get('session_id') or tid
            threads[tid] = dict(id=tid, session=sid, parent=meta.get('parent_thread_id'),
                fork=meta.get('forked_from_id'), agent=_label(row.get('agent_nickname') or meta.get('agent_nickname')) or None,
                spawn=spawn.get(tid), created=row.get('created_at_ms') or _millis(meta.get('timestamp')))
            if sid not in sessions:
                owner = info.get(sid, {})
                folder = Path(owner.get('cwd') or metas.get(sid, {}).get('cwd') or '.').name
                sessions[sid] = dict(id=sid, title=_label(owner.get('name') or names.get(sid)) or f'会话 {sid[-8:]}',
                                     project=_label(owner.get('project') or folder) or '未分组')
        return by_file, threads, sessions

    def _activities(self, db, rows, warnings):
        # Projection revisions invalidate only the threads whose activity changed.
        has_rev = db.execute("SELECT 1 FROM sqlite_master WHERE name='thread_history_projection_state'").fetchone()
        versions = {}
        if has_rev:
            versions = {r[0]: tuple(r)[1:] for r in db.execute('SELECT * FROM thread_history_projection_state')}
        fresh = {}
        for tid in dict.fromkeys(row['thread_id'] for row in rows):
            version = versions.get(tid)
            if version and tid in self.item_cache and self.item_cache[tid][0] == version:
                fresh[tid] = self.item_cache[tid]
                continue
            items = defaultdict(list)
            invalid = False
            for row in db.execute("""SELECT turn_id,rollout_ordinal,item_type,started_at_ms,completed_at_ms,
                CASE WHEN item_type NOT IN ('reasoning','userMessage','imageView','functionCallOutput')
                     THEN item_json END
                FROM thread_items WHERE thread_id=? ORDER BY rollout_ordinal""", (tid,)):
                try:
                    item = _item(row[2:])
                    if item['ms'] is not None and not _count(item['ms']):
                        invalid = True
                        item['ms'] = None
                        warnings.add('部分活动耗时无效，已按缺失值处理。')
                except (ValueError, AttributeError, TypeError, KeyError):
                    invalid = True
                    warnings.add('部分活动详情格式异常，已保留活动类型和时间。')
                    item = _item((*row[2:5], None))
                    item['summary'] = '详情不可用'
                item['ordinal'] = row[1]
                items[row[0]].append(item)
            for group in items.values():
                group.sort(key=lambda x: x['start'] or 0)
            fresh[tid] = None if invalid else version, items
        self.item_cache = fresh

    def _owned_turns(self, rows, by_file, threads, warnings):
        """Select one history row per turn before reading any of its details."""
        def logical_id(projection):
            log = by_file.get(projection)
            return log.meta['id'] if log else projection

        groups = defaultdict(list)
        for row in rows:
            tid = logical_id(row['thread_id'])
            if tid not in threads:
                warnings.add('部分投影尚未匹配到线程，等待同步。')
                continue
            groups[row['turn_id']].append((row, tid))

        # A fork can skip intermediate turns or belong to another session.
        # Traverse only for duplicates, and guard against cyclic metadata.
        lineage = {}

        def ancestors(tid):
            if tid not in lineage:
                seen = {tid}
                pending = [tid]
                while pending:
                    thread = threads[pending.pop()]
                    for link in ('fork', 'parent', 'spawn'):
                        parent = thread[link]
                        if parent and parent not in threads:
                            parent = logical_id(parent)
                        if parent in threads and parent not in seen:
                            seen.add(parent)
                            pending.append(parent)
                lineage[tid] = seen - {tid}
            return lineage[tid]

        def rank(candidate, contenders):
            row, tid = candidate
            projection, rid = row['thread_id'], row['turn_id']
            log = by_file.get(projection)
            rec = log.turns.get(rid, {}) if log else {}
            items = self.item_cache[projection][1].get(rid, ())
            # Provenance takes precedence over how complete a copied log looks.
            return (
                not ancestors(tid).isdisjoint(contenders),
                not any(item['name'] for item in items),
                not items, not rec.get('usage'), not rec.get('responses'),
                projection,
            )

        for group in groups.values():
            if len(group) == 1:
                yield group[0]
                continue
            contenders = {tid for _, tid in group}
            yield min(group, key=lambda candidate: rank(candidate, contenders))

    def snapshot(self):
        paths = {}
        for directory in ('sessions', 'archived_sessions'):
            for path in (self.home / directory).rglob('*.jsonl*'):
                if path.name.endswith(('.jsonl', '.jsonl.zst')) and not path.is_symlink() and (stamp := _stamp(path)):
                    paths[path] = stamp
        version = paths, _stamp(self.index), tuple(
            _stamp(Path(str(p) + s)) for p in (self.state, self.history) for s in ('', '-wal'))
        if version == self.version:
            return self.last
        warnings = set()
        retry = self._load_logs(paths, warnings)
        if not paths:
            warnings.add('未检测到本机 Codex 会话日志。')
        by_file, threads, sessions = self._threads(warnings)
        rows = []
        if self.history.exists():
            with _db(self.history) as db:
                rows = db.execute("""SELECT thread_id,turn_id,status,started_at,completed_at,
                    duration_ms,root_turn_id FROM thread_turns""").fetchall()
                self._activities(db, rows, warnings)
        else:
            warnings.add('缺少 thread_history_1.sqlite，无法读取轮次和活动。')

        details, turns = {}, []
        owners = {id(log):path for path,log in self.logs.items()}
        turn_sources = {}
        mismatches = 0
        for row, tid in self._owned_turns(rows, by_file, threads, warnings):
            projection, rid, status, start, end, ms, root = row
            log = by_file.get(projection)
            sid = threads[tid]['session']
            rec = log.turns.get(rid, {}) if log else {}
            if ms is not None and not _count(ms):
                ms = None
                warnings.add('部分轮次耗时无效，已按缺失值处理。')
            items = self.item_cache[projection][1].get(rid, [])
            responses = list(rec.get('responses', {}).values())
            if rec.get('usage') and sum(r['usage']['total'] for r in responses) != rec['usage']['total']:
                mismatches += 1
            details[rid] = dict(items=items, responses=responses)
            turn_sources[rid] = (projection, owners.get(id(log)))
            turns.append(dict(id=rid, session=sid, thread=tid, projection=projection,
                root=root, parent=rec.get('parent'), start=_millis(start), end=_millis(end),
                ms=ms, ttft=rec.get('ttft'), status=status, trigger=rec.get('trigger'),
                model=rec.get('model'), effort=rec.get('effort'), usage=rec.get('usage'),
                responses=len(responses), tools=_tools(items), items=len(items)))
        # Order by the selected execution, not the first appearance of a copy.
        turns.sort(key=lambda t: (t['start'] is not None, t['start'], t['id']))
        if mismatches:
            warnings.add(f'{mismatches} 轮响应记录之和与轮次用量不一致，按轮次用量统计。')
        revision = self.last['revision'] if self.last else time.time_ns() // 1_000_000
        result = dict(sessions=list(sessions.values()), threads=list(threads.values()),
                      turns=turns, warnings=sorted(warnings), files=len(paths),
                      compressed=sum(p.suffix == '.zst' for p in paths), revision=revision)
        if self.last != result or self.details != details:
            result['revision'] += 1
            self.last, self.details = result, details
        self.turn_sources = turn_sources
        self.version = None if retry else version
        return self.last

    def detail(self, turn_id):
        return self.details.get(turn_id)

    def inspect(self, turn_id, kind, key):
        if turn_id not in self.turn_sources:
            return None
        projection, path = self.turn_sources[turn_id]
        detail = self.details[turn_id]
        if kind == 'response':
            if not any(r['id'] == key for r in detail['responses']):
                return None
            return inspection.exchange(path, turn_id, key)
        if kind != 'item' or not key.isdecimal() or len(key)>15:
            return None
        ordinal = int(key)
        item = next((it for it in detail['items'] if it['ordinal']==ordinal), None)
        if not item or item['type'] in ('reasoning','contextCompaction'):
            return None
        with _db(self.history) as db:
            row = db.execute("""SELECT item_json FROM thread_items WHERE thread_id=?
                AND turn_id=? AND rollout_ordinal=? AND item_type=? LIMIT 1""",
                (projection, turn_id, ordinal, item['type'])).fetchone()
        if not row:
            return None
        return inspection.activity(item['type'], json.loads(row[0]))
