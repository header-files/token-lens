"""Opt-in inspection of one visible activity or one response. Never serve raw log objects."""
import json
import re
import subprocess
from contextlib import contextmanager
from pathlib import Path

LIMIT = 24000
MASK = '[已隐藏]'
SENSITIVE = re.compile(
    r'(?i)(?:^|[_-])(?:authorization|cookie|secret|credentials?|password|passwd|api[_-]?key|'
    r'access[_-]?key|private[_-]?key|token|auth|encrypted_content|raw_content|base_instructions|'
    r'developer_instructions|system_prompt|reasoning|chain_of_thought)(?:$|[_-])'
)
KEY_VALUE = re.compile(
    r'''(?ix)(?<![\w])((?:--)?[\w.-]*(?:token|secret|password|passwd|api[_-]?key|authorization|cookie|private[_-]?key|access[_-]?key|密钥|密码)["']?\s*(?::|=|\s)\s*)'''
    r'''(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^\s,;&}]+)'''
)
TOKEN = re.compile(
    r'(?i)\b(?:bearer\s+\S+|basic\s+[a-z0-9+/=]{10,}|(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-|AKIA)[\w.-]{8,}'
    r'|eyJ[\w-]+\.[\w-]+\.[\w-]+)|(?i:https?://)[^/\s]+:[^/\s]+@|'
    r'-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-]*PRIVATE KEY-----|$)|'
    r'(?i:data:[^\s,]*;base64,)[a-z0-9+/=]+|[a-z0-9+/=]{500,}'
)
PRIVATE_LOG = re.compile(r'(?i)"(?:raw_content|encrypted_content|base_instructions|developer_instructions)"\s*:|<(?:system|developer)(?:\s|>)')


def clean(value, depth=0):
    if depth > 10:
        return '[层级已截断]'
    if isinstance(value, dict):
        result = {}
        for key, part in list(value.items())[:100]:
            key = str(key)
            normalized = re.sub('([a-z])([A-Z])', r'\1_\2', key)
            result[key[:120]] = MASK if SENSITIVE.search(normalized) else clean(part, depth + 1)
        if len(value) > 100:
            result['…'] = '字段已截断'
        return result
    if isinstance(value, list):
        return [clean(part, depth + 1) for part in value[:100]] + (['… 已截断'] if len(value)>100 else [])
    if not isinstance(value, str):
        return value
    if value.lstrip().startswith(('{','[')) and len(value) < 300000:
        try:
            decoded = json.loads(value)
            if isinstance(decoded, (list,dict)):
                return clean(decoded, depth + 1)
        except (ValueError, RecursionError):
            pass
    if PRIVATE_LOG.search(value):
        return '[含内部日志，已隐藏]'
    clipped = value[:LIMIT+1024].replace(str(Path.home())+'/', '~/')
    clipped = TOKEN.sub(MASK, clipped)
    clipped = KEY_VALUE.sub(lambda m: m[1]+MASK, clipped)
    return clipped[:LIMIT] + ('\n… 已截断' if len(value)>LIMIT else '')


def block(label, value):
    if value is None or value == '' or value == [] or value == {}:
        return None
    safe = clean(value)
    text = safe if isinstance(safe, str) else json.dumps(safe, indent=2, ensure_ascii=False)
    return {'label':label, 'text':text[:LIMIT]+('\n… 已截断' if len(text)>LIMIT else '')}


def plain(content):
    if isinstance(content, str):
        return content
    if not isinstance(content,list):
        return None
    return '\n'.join(str(v.get('text') or '') for v in content if isinstance(v,dict)
                     and v.get('type') in ('input_text','output_text','text','Text','textElement',None))


def subset(obj, *keys):
    return {k:obj[k] for k in keys if obj.get(k) is not None}


def activity(typ, obj):
    """Strict per-kind allowlists keep model-private fields out of the API."""
    parts = []
    if typ == 'commandExecution':
        parts = [('执行命令',obj.get('command')),('运行参数',subset(obj,'cwd','processId','scriptPath','source','commandActions')),
                 ('合并输出',obj.get('aggregatedOutput'))]
    elif typ == 'mcpToolCall':
        raw = obj.get('result')
        if isinstance(raw,dict):
            raw = subset(raw,'content','structuredContent','isError')
        parts = [('工具信息',subset(obj,'server','tool','pluginId','readOnlyHint')),('调用参数',obj.get('arguments')),
                 ('返回结果',raw),('错误',obj.get('error'))]
    elif typ == 'fileChange':
        parts = [('文件与变更内容',obj.get('changes'))]
    elif typ == 'webSearch':
        parts = [('查询参数',subset(obj,'query','action')),('搜索结果',obj.get('results'))]
    elif typ in ('collabAgentToolCall','subAgentActivity'):
        parts = [('协作参数',subset(obj,'kind','tool','model','reasoningEffort','agentPath','agentThreadId',
                                      'senderThreadId','receiverThreadIds','prompt')),('协作结果',obj.get('agentsStates'))]
    elif typ == 'agentMessage':
        parts = [('助手输出',obj.get('text')),('问题',obj.get('questions'))]
    elif typ == 'userMessage':
        parts = [('用户输入',plain(obj.get('content')) or obj.get('text'))]
    elif typ == 'imageGeneration':
        parts = [('生成参数',subset(obj,'revisedPrompt','transparentBackground','inputImages')),
                 ('生成结果',subset(obj,'savedPath','failure','generationId'))]
    elif typ == 'imageView':
        parts = [('图片路径',obj.get('path'))]
    elif typ == 'functionCallOutput':
        parts = [('工具信息',subset(obj,'name','namespace','kind')),('返回结果',obj.get('output'))]
    return {'blocks':[b for label,value in parts if (b:=block(label,value))]}


@contextmanager
def stream(path):
    if path.suffix=='.zst':
        with subprocess.Popen(['zstd','-qdc','--',str(path)], stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL) as proc:
            try:
                yield proc.stdout
            finally:
                proc.stdout.close()
    else:
        with path.open('rb') as fp:
            yield fp


def exchange(path, turn, response):
    """Use only events belonging to the turn, bounded by successive usage records."""
    if not path or path.is_symlink():
        return None
    params, inputs, outputs, calls, pending = {}, [], [], {}, []
    selected = False
    active = False
    previous = None
    settings = {}
    review = False
    with stream(path) as fp:
        for line in fp:
            if not any(k in line[:256] for k in (b'"response_item"',b'"event_msg"',b'"turn_context"',b'"token_usage_record"')):
                continue
            try:
                row=json.loads(line)
            except ValueError:
                continue
            if not isinstance(row, dict) or not isinstance(p:=row.get('payload'),dict):
                continue
            kind, sub = row.get('type'), p.get('type')
            meta = p.get('internal_chat_message_metadata_passthrough') or {}
            rid = p.get('turn_id') or (meta.get('turn_id') if isinstance(meta,dict) else None)
            if kind=='event_msg' and sub=='thread_settings_applied':
                settings=subset(p.get('thread_settings') or {},'model_provider_id','service_tier','model','reasoning_effort')
                if active and not selected:
                    params.update(settings)
                continue
            if kind=='event_msg' and sub=='task_started':
                active = rid==turn
                if active:
                    params.update(settings)
                    params.update(subset(p,'model_context_window','collaboration_mode_kind'))
                    attr=p.get('turn_attribution') or {}
                    review=attr.get('turn_trigger')=='guardian_review'
                continue
            if rid!=turn:
                continue
            if kind=='turn_context':
                params.update(subset(p,'model','effort','approval_policy','realtime_active'))
            if kind=='event_msg' and sub in ('turn_aborted','task_complete'):
                if selected:
                    break
                active=False
            if kind=='token_usage_record':
                if selected:
                    break
                if p.get('response_id')==response:
                    selected=True
                    params.update(subset(p,'model'))
                    if not any(call.get('id') for call in pending):
                        break
                else:
                    inputs, outputs, pending=[],[],[]
                    previous=p.get('response_id')
                continue
            if kind=='event_msg' and sub=='item_completed' and not selected:
                item=p.get('item') or {}
                if item.get('type')=='UserMessage' and not review:
                    if b:=block('用户输入',plain(item.get('content'))):
                        inputs.append(b)
                elif item.get('type')=='AgentMessage':
                    if b:=block('助手输出',plain(item.get('content'))):
                        outputs.append(b)
                continue
            if kind!='response_item' or review:
                continue
            call_id=p.get('call_id')
            if sub in ('function_call','custom_tool_call') and not selected:
                name='.'.join(str(s) for s in (p.get('namespace'),p.get('name')) if s)
                call={'id':call_id, 'name':name or '工具调用', 'time':row.get('timestamp'),
                      'args':block('调用参数',p.get('arguments',p.get('input')))}
                if call_id:
                    calls[call_id]=call
                pending.append(call)
            elif sub in ('function_call_output','custom_tool_call_output') and call_id in calls:
                call=calls[call_id]
                output=p.get('output')
                result=block('工具返回 · '+call['name'], plain(output) if isinstance(output,list) else output)
                call.update(result=result, returned=row.get('timestamp'))
                if not selected and result and call not in pending:
                    inputs.append(result)
                if selected and all('returned' in q for q in pending):
                    break
    if not selected:
        return None
    return dict(params=clean(params), inputs=inputs, outputs=outputs, calls=pending, previous=previous,
                review=review)
