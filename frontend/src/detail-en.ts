/** English labels used by turn details and the local inspection endpoints. */
export const detailEnglish: Record<string, string> = {
  开始: 'Start',
  结束: 'End',
  退出码: 'Exit code',
  类型: 'Type',
  全部类型: 'All types',
  只看工具: 'Tools only',
  只看失败: 'Failures only',
  最新在前: 'Newest first',
  最早在前: 'Oldest first',
  '请求 / 响应': 'Request / response',
  时间: 'Time',
  总量: 'Total',
  缓存读: 'Cache reads',
  缓存写: 'Cache writes',
  推理: 'Reasoning',
  根轮次: 'Root turn',
  '上级 · 根轮次': 'Parent · Root',
  上级轮次: 'Parent turn',
  直接下级: 'Child turn',
  下属轮次: 'Descendant',
  记录缺失: 'Record unavailable',
  会话: 'Session',
  日志投影: 'Log projection',
  '本轮 Token': 'Turn tokens',
  已运行: 'Elapsed time',
  本轮耗时: 'Duration',
  '首 Token 延迟': 'Time to first token',
  精确耗时与标识: 'Exact timing and IDs',
  已复制: 'Copied',
  请手动选择文本: 'Select the text to copy it',
  复制: 'Copy',
  提供方: 'Provider',
  服务层级: 'Service tier',
  上下文窗口: 'Context window',
  协作模式: 'Collaboration mode',
  审批策略: 'Approval policy',
  实时模式: 'Real-time mode',
  执行命令: 'Command',
  运行参数: 'Execution settings',
  合并输出: 'Combined output',
  工具信息: 'Tool details',
  调用参数: 'Arguments',
  返回结果: 'Result',
  文件与变更内容: 'Files and changes',
  查询参数: 'Search parameters',
  搜索结果: 'Search results',
  协作参数: 'Collaboration settings',
  协作结果: 'Collaboration results',
  助手输出: 'Assistant output',
  问题: 'Questions',
  用户输入: 'User input',
  生成参数: 'Generation settings',
  生成结果: 'Generation result',
  图片路径: 'Image path',
  工具返回: 'Tool result',
  模型响应: 'Model response',
  读取文件: 'Read file',
  列出文件: 'List files',
  查找内容: 'Search contents',
  进度消息: 'Progress update',
  最终回复: 'Final answer',
  启动: 'Started',
  完成: 'Completed',
  交互: 'Interaction',
  详情不可用: 'Details unavailable',
  '部分日志暂不可读，请检查目录权限和 zstd。':
    'Some logs are unavailable. Check folder permissions and the zstd installation.',
  '日志末行尚未写完，等待下次同步。':
    'A log entry is still being written. It will be checked again on the next sync.',
  '缺少 state_5.sqlite，部分线程信息不可用。': 'Missing state_5.sqlite. Some thread details are unavailable.',
  '会话索引有部分记录暂时无法解析。': 'Some session index entries could not be read.',
  '会话索引不可读，使用状态库的会话名。':
    'The session index is unavailable. Session names come from the state database.',
  '部分活动耗时无效，已按缺失值处理。': 'Some activity durations are invalid and appear as missing.',
  '部分活动详情格式异常，已保留活动类型和时间。':
    'Some activity details could not be read. Activity types and timestamps are still available.',
  '未检测到本机 Codex 会话日志。': 'No local Codex session logs found.',
  '缺少 thread_history_1.sqlite，无法读取轮次和活动。':
    'Missing thread_history_1.sqlite. Turns and activities are unavailable.',
  '部分投影尚未匹配到线程，等待同步。':
    'Some log projections have no matching thread yet. They will be checked on the next sync.',
  '部分轮次耗时无效，已按缺失值处理。': 'Some turn durations are invalid and appear as missing.',
}

/** Match only generated text. User messages, command arguments and results bypass the dictionary. */
export function detailDynamic(text: string): string | undefined {
  let m = /^已跳过 (\d+) 条格式异常的日志记录。$/.exec(text)
  if (m) return `Skipped ${m[1]} malformed log ${m[1] === '1' ? 'entry' : 'entries'}.`
  m = /^(\d+) 轮响应记录之和与轮次用量不一致，按轮次用量统计。$/.exec(text)
  if (m)
    return `Response totals differ from recorded usage in ${m[1]} ${m[1] === '1' ? 'turn' : 'turns'}. The dashboard uses the recorded turn totals.`
  m = /^涉及 (\d+) 个文件$/.exec(text)
  if (m) return `${m[1]} ${m[1] === '1' ? 'file' : 'files'} changed`
  m = /^(\d+) 条结果$/.exec(text)
  if (m) return `${m[1]} ${m[1] === '1' ? 'result' : 'results'}`
  m = /^会话 ([a-f0-9]{8})$/i.exec(text)
  if (m) return 'Session ' + m[1]
}
