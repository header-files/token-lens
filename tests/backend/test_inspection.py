"""Only synthetic inputs. Never include recorded user text in fixtures."""
import json
import tempfile
import unittest
from pathlib import Path

from backend.inspection import activity, clean, exchange


class InspectionTests(unittest.TestCase):
    def test_private_fields(self):
        value = clean({'apiKey':'dummy-123','headers':{'Authorization':'Bearer 123'},
                       'nested': {'accessToken': 'foo', 'private_key': 'xyz'}})
        self.assertNotIn('dummy-123', str(value))
        self.assertNotIn('Bearer 123', str(value))
        self.assertNotIn('foo', str(value))
        self.assertNotIn('xyz', str(value))
        self.assertNotIn('dummy123',clean('curl --password dummy123'))
        self.assertNotIn('dummy456',clean('export AUTH_TOKEN=dummy456'))
        self.assertNotIn('dummy789',clean('Authorization: Bearer dummy789'))
        self.assertNotIn('dummyABC',clean('https://u:dummyABC@localhost'))
        self.assertEqual(activity('reasoning', {'content':'secret'})['blocks'], [])

    def test_command(self):
        info=activity('commandExecution',dict(command='git status',cwd='demo',
            aggregatedOutput='line\n'*9000,exitCode=0,encrypted_content='never'))
        self.assertEqual(info['blocks'][0]['text'],'git status')
        self.assertIn('已截断',info['blocks'][-1]['text'])
        self.assertNotIn('never',str(info))

    def test_exchange_boundaries(self):
        def rec(kind,**kw):
            return json.dumps({'type':kind,'payload':kw})+'\n'
        def item(typ,text):
            return rec('event_msg',turn_id='t',type='item_completed',item=dict(type=typ,content=[{'type':'Text','text':text}]))
        def response(key):
            return rec('token_usage_record',turn_id='t',response_id=key,model='m')
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'log.jsonl'
            path.write_text(''.join([
                rec('event_msg',type='task_started',turn_id='t',model_context_window=1000),
                rec('turn_context',turn_id='t',effort='high',developer_instructions='never'),
                item('UserMessage','question'), item('Reasoning','never'),
                rec('response_item',type='message',role='developer',turn_id='t',content='never'),
                rec('response_item',type='function_call',turn_id='t',name='read',call_id='c',
                    arguments='{"n": 3, "password": "never"}'),
                response('first'),
                rec('response_item',type='function_call_output',turn_id='foreign',call_id='c',output='never'),
                rec('response_item',type='function_call_output',turn_id='t',call_id='c',output='result'),
                item('AgentMessage','reply'),response('second')]))
            first=exchange(path,'t','first')
            second=exchange(path,'t','second')
            self.assertIsNone(exchange(path,'t','absent'))
            self.assertNotIn('never',str(first)+str(second))
            self.assertEqual(first['inputs'][0]['text'],'question')
            self.assertEqual(first['calls'][0]['result']['text'],'result')
            self.assertEqual(first['outputs'],[])
            self.assertEqual(second['inputs'][0]['text'],'result')
            self.assertEqual(second['outputs'][0]['text'],'reply')
            self.assertEqual(second['params']['effort'],'high')
            self.assertEqual(second['params']['model_context_window'],1000)
