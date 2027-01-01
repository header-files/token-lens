import gzip
import unittest
from types import SimpleNamespace
from backend.server import Handler, Store


class Source:
    def snapshot(self):
        return dict(revision=1, turns=[dict(id='t')])

    def detail(self, key):
        return dict(items=[], responses=[])


class TestServer(unittest.TestCase):
    def setUp(self):
        self.store = Store(Source())

    def get(self, path, **values):
        handler = object.__new__(Handler)
        handler.path = path
        handler.headers = {'Host': '127.0.0.1:8765', 'X-TokenLens': '1', **values}
        handler.server = SimpleNamespace(server_port=8765, store=self.store)
        result = []
        handler.reply = lambda status, body=b'', **kw: result.append((status, body, kw))
        handler.serve()
        return result[0]

    def test_host_and_origin(self):
        for headers in ({'Origin':'https://example.org'}, {'Host':'example.org'},
                        {'Sec-Fetch-Site':'cross-site'}, {'X-TokenLens':''}):
            self.assertEqual(self.get('/api/snapshot', **headers)[0], 403)

    def test_allowlist(self):
        for path in ('/../reader.py','/assets/../../reader.py','/backend/server.py', '/.local/export.html',
                     '/api/turn/no-such-id','/.git/config','/assets/%2e%2e/config.js'):
            self.assertEqual(self.get(path)[0], 404)

    def test_incremental_and_detail(self):
        status, data, headers = self.get('/api/snapshot', **{'Accept-Encoding':'gzip'})
        self.assertEqual(status, 200)
        self.assertIn(b'"id":"t"', gzip.decompress(data))
        self.assertEqual(self.get('/api/snapshot', **{'If-None-Match':headers['ETag']})[0],304)
        self.assertEqual(self.get('/api/turn/t')[0],200)
