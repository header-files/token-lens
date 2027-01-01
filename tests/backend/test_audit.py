"""Audit comparisons must work without a real Codex profile."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend.reader import Reader
from scripts import audit_local
from tests.fixtures import seed


class AuditTests(unittest.TestCase):
    def test_baseline_is_local_and_uses_fixed_cutoff(self):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp)
            seed(home)
            reader = Reader(home)
            start = reader.snapshot()["turns"][0]["start"]
            self.assertEqual(audit_local.measure(reader, start)["turns"], 0)
            counts = audit_local.measure(reader, start + 1)
            self.assertEqual(counts["turns"], 1)
            self.assertEqual(counts["total"], 400)
            self.assertEqual(counts["response_mismatches"], 0)

            path = home / "baseline.json"
            with patch.object(audit_local, 'BASELINE', path), \
                    patch.dict('os.environ', CODEX_HOME=tmp), patch('builtins.print'):
                with patch('sys.argv', ['audit_local', '--record']):
                    self.assertEqual(audit_local.main(), 0)
                baseline = path.read_text(encoding='utf-8')
                self.assertNotIn(str(home), baseline)
                self.assertNotIn("demo-", baseline)
                with patch('sys.argv', ['audit_local']):
                    self.assertEqual(audit_local.main(), 0)
                    changed = json.loads(baseline)
                    changed["counts"]["turns"] += 1
                    path.write_text(json.dumps(changed), encoding='utf-8')
                    self.assertEqual(audit_local.main(), 1)
