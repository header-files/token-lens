"""Synthetic Codex profile. No tests access the user's home directory."""
import json
import shutil
import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path
from uuid import UUID

from backend.reader import Reader, _program


A, B, C = (str(UUID(int=i)) for i in range(1, 4))


def line(kind, **payload):
    event = dict(timestamp='2000-01-01T00:00:01.200Z', type=kind, payload=payload)
    return (json.dumps(event) + '\n').encode()


def tokens(turn, response, increment, total):
    return line('token_usage_record', turn_id=turn, response_id=response,
                usage=dict(total_tokens=increment),
                turn_token_usage=dict(input_tokens=total - 2, cached_input_tokens=3,
                    cache_write_input_tokens=1, output_tokens=2,
                    reasoning_output_tokens=1, total_tokens=total),
                thread_token_usage=dict(total_tokens=101010))


class ReaderTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        home = Path(temp.name)
        self.reader = Reader(home)
        self.files = home / 'sessions'
        self.files.mkdir()
        self.log = self.files / f'rollout-{A}.jsonl'
        self.log.write_bytes(
            line('session_meta', id=A, session_id=A, cwd='example/project') +
            line('event_msg', type='task_started', turn_id='r1', turn_attribution={'turn_trigger': 'composer'}) +
            line('turn_context', turn_id='r1', model='model', effort='high') +
            tokens('r1', 'a', 12, 12) + tokens('r1', 'a', 12, 12) +
            tokens('r1', 'b', 3, 15) +
            line('event_msg', type='task_complete', turn_id='r1', time_to_first_token_ms=204))
        self.state = sqlite3.connect(self.reader.state)
        self.addCleanup(self.state.close)
        self.state.executescript("""
            CREATE TABLE threads(id TEXT,name TEXT,cwd TEXT,created_at_ms INTEGER,
                                 agent_nickname TEXT,project_id TEXT);
            CREATE TABLE projects(id TEXT,name TEXT);
            CREATE TABLE thread_spawn_edges(child_thread_id TEXT,parent_thread_id TEXT);
        """)
        self.state.execute("INSERT INTO threads VALUES (?, 'Session password=secret', 'example/project', 1, null, null)", (A,))
        self.state.commit()
        self.db = sqlite3.connect(self.reader.history)
        self.addCleanup(self.db.close)
        self.db.executescript("""
            CREATE TABLE thread_turns(thread_id TEXT,turn_id TEXT,status TEXT,started_at INTEGER,
                                      completed_at INTEGER,duration_ms INTEGER,root_turn_id TEXT);
            CREATE TABLE thread_items(thread_id TEXT,turn_id TEXT,item_type TEXT,started_at_ms INTEGER,
                                      completed_at_ms INTEGER,item_json TEXT,rollout_ordinal INTEGER);
        """)
        self.db.execute("INSERT INTO thread_turns VALUES (?,'r1','completed',123,126,3000,'r1')", (A,))
        for i, (kind, item) in enumerate([
            ('commandExecution', dict(command="/bin/zsh -lc 'git status secret'", status='failed',
                                      durationMs=12, exitCode=1, aggregatedOutput='secret')),
            ('commandExecution', dict(command='secret', status='completed', durationMs=0, exitCode=0)),
            ('userMessage', dict(text='secret')),
            ('reasoning', dict(summary='secret')),
            ('mcpToolCall', dict(tool='search', arguments='secret', durationMs=30)),
            ('fileChange', dict(changes=[dict(path='secret')])),
        ]):
            self.db.execute("INSERT INTO thread_items VALUES (?,'r1',?,123000,124000,?,?)",
                            (A, kind, json.dumps(item), i))
        self.db.commit()

    def test_totals_detail_privacy(self):
        data = self.reader.snapshot()
        self.assertIs(data, self.reader.snapshot())
        self.assertEqual(data['warnings'], [])
        t, = data['turns']
        self.assertEqual((t['start'], t['end'], t['ttft']), (123000, 126000, 204))
        self.assertEqual(t['usage'], dict(input=13, cached=3, write=1, output=2, reasoning=1, total=15))
        self.assertEqual(t['responses'], 2)
        self.assertEqual(t['items'], 6)
        self.assertEqual(t['tools'][0], dict(name='commandExecution', count=2, failed=1, timed=2, ms=12))
        self.assertEqual([item['name'] for item in t['tools']], ['commandExecution', 'mcp:search', 'fileChange'])
        detail = self.reader.detail('r1')
        self.assertNotIn('secret', json.dumps((data, detail)))
        self.assertEqual(detail['items'][0]['summary'], 'git')
        self.assertEqual(sum(r['usage']['total'] for r in detail['responses']), t['usage']['total'])
        self.assertIsNone(self.reader.detail('unknown'))

    def test_partial_append_and_replacement(self):
        before = self.reader.snapshot()
        extra = tokens('r1', 'c', 7, 22)
        with self.log.open('ab') as f:
            f.write(extra[:50])
        pending = self.reader.snapshot()
        self.assertTrue(pending['warnings'])
        self.assertEqual(pending['turns'][0]['usage']['total'], 15)
        with self.log.open('ab') as f:
            f.write(extra[50:])
        live = self.reader.snapshot()
        self.assertEqual(live['warnings'], [])
        self.assertEqual(live['turns'][0]['usage']['total'], 22)
        self.assertEqual(before['turns'][0]['usage']['total'], 15)
        self.assertGreater(live['revision'], before['revision'])
        self.log.write_bytes(line('session_meta', id=A, session_id=A) + b'garbage\n')
        after = self.reader.snapshot()
        self.assertTrue(after['warnings'])
        self.assertIsNone(after['turns'][0]['usage'])

    def test_in_place_rewrite_that_grows(self):
        # Only the middle of the old content changes. Both ends look like
        # an append, and the path and inode stay the same.
        padding = line('response_item', content='x' * 1024)
        original = line('session_meta', id=A, session_id=A) + padding + tokens('r1', 'a', 15, 15) + padding
        self.log.write_bytes(original)
        before = self.reader.snapshot()
        self.log.write_bytes(original.replace(tokens('r1', 'a', 15, 15), tokens('r1', 'b', 30, 30))
                             + line('turn_context', turn_id='r1', model='replacement'))
        after = self.reader.snapshot()
        self.assertEqual(before['turns'][0]['usage']['total'], 15)
        self.assertEqual(after['turns'], Reader(self.reader.home).snapshot()['turns'])
        self.assertEqual(after['turns'][0]['usage']['total'], 30)
        self.assertEqual([r['id'] for r in self.reader.detail('r1')['responses']], ['b'])

    def test_invalid_usage_preserves_last_valid_measurement(self):
        with self.log.open('ab') as f:
            f.write(line('token_usage_record', turn_id='r1', response_id='c',
                         turn_token_usage={'total_tokens': 22}, usage={'total_tokens': 'bad'}))
            f.write(line('token_usage_record', turn_id='r1', response_id='c',
                         turn_token_usage={'total_tokens': -1}, usage={'total_tokens': 7}))
            f.write(line('token_usage_record', turn_id='r1', response_id='d',
                         turn_token_usage={'total_tokens': 55, 'input_tokens': True}))
            f.write(line('event_msg', turn_id='r1', type='task_complete', time_to_first_token_ms='bad'))
        data = self.reader.snapshot()
        self.assertTrue(data['warnings'])
        t, = data['turns']
        self.assertEqual((t['usage']['total'], t['ttft'], t['responses']), (22, 204, 3))
        self.assertEqual(sum(r['usage']['total'] for r in self.reader.detail('r1')['responses']), 22)

    def test_bad_duration_does_not_hide_failed_tool_or_expose_nickname(self):
        self.state.execute("UPDATE threads SET agent_nickname='agent password=secret'")
        self.state.commit()
        item = json.dumps(dict(command='git status', durationMs='bad', status='failed', exitCode=1))
        self.db.execute("UPDATE thread_items SET item_json=? WHERE rollout_ordinal=0", (item,))
        self.db.execute("UPDATE thread_turns SET duration_ms=-1")
        self.db.commit()
        data = self.reader.snapshot()
        self.assertTrue(data['warnings'])
        self.assertNotIn('secret', json.dumps(data))
        t, = data['turns']
        self.assertIsNone(t['ms'])
        self.assertEqual(t['tools'][0], dict(name='commandExecution', count=2, failed=1, timed=1, ms=0))
        self.assertIsNone(self.reader.detail('r1')['items'][0]['ms'])

    def test_inherited_turn_keeps_parent_tools_in_both_insert_orders(self):
        # The child has a different projection ID and a stale copy of the turn.
        branch = self.files / f'rollout-{B}_{C}.jsonl'
        branch.write_bytes(line('session_meta', id=B, session_id=B, forked_from_id=A)
                           + self.log.read_bytes() + tokens('r1', 'extra', 99, 114)
                           + tokens('r2', 'child', 20, 20))
        for order in ((A, C), (C, A)):
            with self.subTest(order=order):
                self.db.execute("DELETE FROM thread_turns")
                self.db.executemany("INSERT INTO thread_turns VALUES (?,'r1','completed',123,126,3000,'r1')",
                                    [(projection,) for projection in order])
                self.db.execute("INSERT INTO thread_turns VALUES (?,'r2','completed',130,131,1000,'r2')", (C,))
                self.db.commit()
                reader = Reader(self.reader.home)
                original, child = reader.snapshot()['turns']
                self.assertEqual((original['thread'], original['projection'], original['session']), (A, A, A))
                self.assertEqual((original['items'], len(original['tools'])), (6, 3))
                self.assertEqual((original['usage']['total'], original['responses']), (15, 2))
                self.assertEqual([r['id'] for r in reader.detail('r1')['responses']], ['a', 'b'])
                self.assertEqual(reader.inspect('r1', 'item', '0')['blocks'][0]['label'], '执行命令')
                self.assertIsNone(reader.inspect('r1', 'response', 'extra'))
                self.assertEqual((child['id'], child['thread'], child['projection'], child['session']),
                                 ('r2', B, C, B))
                self.assertEqual(child['usage']['total'], 20)

    def test_multilevel_inheritance_prefers_source_even_when_copy_has_more_data(self):
        # C owns the turn. B links A to C without containing the turn itself.
        (self.files / f'rollout-{C}.jsonl').write_bytes(
            line('session_meta', id=C, session_id=C) + tokens('r1', 'original', 10, 10))
        (self.files / f'rollout-{B}.jsonl').write_bytes(
            line('session_meta', id=B, session_id=C, parent_thread_id=C))
        self.log.write_bytes(line('session_meta', id=A, session_id=A, forked_from_id=B)
                             + self.log.read_bytes())
        self.db.execute("INSERT INTO thread_turns VALUES (?,'r1','failed',140,141,1000,'r1')", (C,))
        self.db.execute("INSERT INTO thread_turns VALUES (?,'r2','completed',130,131,1000,'r2')", (A,))
        self.db.commit()
        other, original = self.reader.snapshot()['turns']
        self.assertEqual((other['id'], original['id']), ('r2', 'r1'))
        self.assertEqual((original['thread'], original['status'], original['start']), (C, 'failed', 140000))
        self.assertEqual((original['usage']['total'], original['tools']), (10, []))
        self.assertIsNone(self.reader.inspect('r1', 'item', '0'))
        self.assertIsNotNone(self.reader.inspect('r1', 'response', 'original'))

    def test_ambiguous_duplicate_is_stable_and_updates_when_lineage_arrives(self):
        branch = self.files / f'rollout-{B}.jsonl'
        branch.write_bytes(line('session_meta', id=B) + self.log.read_bytes())
        self.db.execute("INSERT INTO thread_turns VALUES (?,'r1','completed',123,126,3000,'r1')", (B,))
        self.db.execute("UPDATE thread_items SET thread_id=?", (B,))
        self.db.commit()
        first = self.reader.snapshot()
        self.assertEqual(first['turns'][0]['thread'], B)
        self.assertEqual(len(first['turns'][0]['tools']), 3)

        # When a spawn edge becomes available, even a richer copy must lose.
        self.state.execute("INSERT INTO thread_spawn_edges VALUES (?,?)", (B, A))
        self.state.commit()
        second = self.reader.snapshot()
        self.assertGreater(second['revision'], first['revision'])
        self.assertEqual(second['turns'][0]['thread'], A)
        self.assertEqual(self.reader.detail('r1')['items'], [])
        self.assertIsNone(self.reader.inspect('r1', 'item', '0'))

    def test_cyclic_metadata_breaks_equal_ties_by_projection(self):
        self.state.executemany("INSERT INTO thread_spawn_edges VALUES (?,?)", [(A, B), (B, A)])
        self.state.commit()
        (self.files / f'rollout-{B}.jsonl').write_bytes(line('session_meta', id=B) + self.log.read_bytes())
        self.db.execute("DELETE FROM thread_items")
        self.db.execute("DELETE FROM thread_turns")
        self.db.executemany("INSERT INTO thread_turns VALUES (?,'r1','completed',123,126,3000,'r1')",
                            [(B,), (A,)])
        self.db.commit()
        turn, = self.reader.snapshot()['turns']
        self.assertEqual(turn['projection'], A)

    @unittest.skipUnless(shutil.which('zstd'), 'zstd required')
    def test_compressed_branch_and_cross_session_inheritance(self):
        raw = line('session_meta', id=B, session_id=A, parent_thread_id=A, forked_from_id=A)
        raw += self.log.read_bytes() + tokens('r1', 'spurious', 999, 999) + tokens('r2', 'd', 18, 18)
        path = self.files / f'rollout-{B}_{C}.jsonl.zst'
        path.write_bytes(subprocess.check_output(['zstd', '-qc'], input=raw))
        self.state.execute('INSERT INTO thread_spawn_edges VALUES (?,?)', (B, A))
        self.state.commit()
        self.db.execute("INSERT INTO thread_turns VALUES (?,'r1','completed',120,122,2000,'r1')", (C,))
        self.db.execute("INSERT INTO thread_turns VALUES (?,'r2','inProgress',123,null,null,'r1')", (C,))
        self.db.commit()
        data = self.reader.snapshot()
        self.assertEqual((len(data['sessions']), len(data['threads']), data['compressed']), (1, 2, 1))
        self.assertEqual([t['projection'] for t in data['turns']], [A, C])
        self.assertEqual(sum(t['usage']['total'] for t in data['turns']), 33)
        branch = next(t for t in data['threads'] if t['id'] == B)
        self.assertEqual((branch['parent'], branch['spawn'], branch['fork']), (A, A, A))
        live = next(t for t in data['turns'] if t['id'] == 'r2')
        self.assertEqual((live['projection'],live['thread'],live['session'],live['root']), (C, B, A, 'r1'))
        self.assertIsNone(live['ms'])

    def test_empty_profile(self):
        data = Reader(self.files / 'no-profile').snapshot()
        self.assertEqual(data['turns'], [])
        self.assertTrue(data['warnings'])

    def test_index_fallback_and_bad_item(self):
        self.state.execute("UPDATE threads SET name=NULL")
        self.state.commit()
        self.reader.index.write_text(json.dumps(dict(id=A, thread_name="Fallback")))
        self.db.execute("UPDATE thread_items SET item_json='oops' WHERE rollout_ordinal=0")
        self.db.commit()
        data = self.reader.snapshot()
        self.assertTrue(data['warnings'])
        self.assertEqual(data['sessions'][0]['title'], 'Fallback')
        self.assertEqual(data['turns'][0]['items'], 6)
        self.assertEqual(self.reader.detail('r1')['items'][0]['summary'], '详情不可用')

    def test_projection_cache_and_db_refresh(self):
        self.db.execute("CREATE TABLE thread_history_projection_state(thread_id TEXT,revision TEXT)")
        self.db.execute("INSERT INTO thread_history_projection_state VALUES (?, 'first')", (A,))
        self.db.commit()
        data = self.reader.snapshot()
        self.db.execute("UPDATE thread_turns SET status='failed'")
        self.db.execute("DELETE FROM thread_items WHERE item_type='commandExecution'")
        self.db.execute("UPDATE thread_history_projection_state SET revision='second'")
        self.db.commit()
        refresh = self.reader.snapshot()
        self.assertGreater(refresh['revision'], data['revision'])
        self.assertEqual(refresh['turns'][0]['items'], 4)
        self.assertEqual(refresh['turns'][0]['status'], 'failed')
        self.assertEqual(data['turns'][0]['status'], 'completed')

    def test_no_terminal_newline_and_inconsistent_total(self):
        with self.log.open('ab') as f:
            f.write(tokens('r1', 'c', 7, 999).rstrip())
        data = self.reader.snapshot()
        self.assertEqual(data['turns'][0]['usage']['total'], 999)
        self.assertIn('不一致', data['warnings'][0])

    def test_command_allowlist(self):
        self.assertEqual(_program("/bin/zsh -lc 'python3 -c hello'"), 'python3')
        self.assertEqual(_program('npm run build'), 'npm')
        self.assertEqual(_program('secret_command ls'), '')
        self.assertEqual(_program('git-credential-private'), '')


if __name__ == '__main__':
    unittest.main()
