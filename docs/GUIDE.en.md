# TokenLens guide to pages and metrics

[中文](GUIDE.md) · [Installation](../README.en.md#quick-start) · [Quick start](#quick-start) · [Overview](#overview) · [Tokens and caching](#tokens-and-caching) · [Time and latency](#time-and-latency) · [Sessions](#sessions) · [Turns](#turns) · [Branches](#branches) · [Tools](#tools) · [Models](#models) · [Data guide](#data-guide) · [Appearance and language](#appearance-and-language)

Check the date range and filters in the upper right before comparing figures. The examples below use illustrative values.

## Quick start

Choose a session you recognize and trace the token usage of a single task.

| Goal | Steps |
| --- | --- |
| Open the dashboard | Run npm ci and npm run build from the project root on first use. Run npm start to start the local server. Keep the terminal running and open http://127.0.0.1:8765/ in your browser. On macOS, double-click scripts/启动 TokenLens.command to open the dashboard automatically in your system’s default browser. |
| Use a different data directory | The default is ~/.codex. In Bash or zsh, run CODEX_HOME="$HOME/codex-work" npm start with the path to the directory containing sessions/ and thread_history_1.sqlite. Press Ctrl+C to stop any running server before switching. |
| Find a session | In Sessions, search for its title or project. The default range covers the last 30 days including today. Try All time for older sessions. |
| Check a task’s total | Open a session, choose Root turn summary and sort by Total tokens in descending order. Check how many turns have usage records before comparing totals. |
| Find the slowest turn | In Individual turns, click Duration. A downward arrow puts the longest turn first. Open that turn to check time to first token and the activity timeline. |
| Inspect each request | In Turn details, open Requests and responses. Expand a request to see new input, model settings, the reply and tool calls. |
| Find a missing column | Choose Customize metrics, select the columns you want, then click Apply metrics. Scroll sideways in wide tables. On small screens, open the upper-left menu to switch pages. |

## Overview

All four cards use the same dates, filters and search terms. The small charts show changes over time. Check the main chart or open a record for exact values.

| Metric or chart | How to read it |
| --- | --- |
| Total tokens | The sum of recorded token totals across matching turns. Each turn counts once. Turns without usage data still count toward the number of turns. |
| Active sessions | Sessions with at least one matching turn, including sessions that have ended. A session used on three days counts once across the period, so daily counts can add up to more. |
| Turns | The number of distinct turn IDs. A single prompt can start subtasks and automatic reviews, each with its own turn. |
| Tool calls | The number of identifiable tool executions across matching turns. A turn can call several tools. Returning a result adds no extra call. |
| Change from previous period | The same filters apply to the immediately preceding period of equal length in calendar days. Change = (current − previous) ÷ previous × 100%. An increase from 80 to 100 is 25%. The arrow shows direction. Today’s figures can still grow. |
| Card footnotes | For All time, a previous period before the first record, a zero baseline or an unavailable comparison, cards show turns with usage data, threads, root turns or failed calls instead. |
| Usage trend | Select total, input, output or cached tokens, cumulative duration, tool calls or turns. Switch between days and hours. For a range spanning multiple days, click a point to see that day’s turns. |
| Usage coverage | 18 / 20 turns means 18 turns have usage records. The total covers those 18. Usage for the other two is unknown. |
| Model distribution | The ring shows each model’s share of tokens or turns. Its center counts groups with a positive value for the selected metric. Click a legend entry to explore the associated turns. |
| Recent sessions | Up to six sessions, sorted by latest activity by default. View all opens Sessions with your current filters. |

## Tokens and caching

Tokens measure the content a model processes. One turn can involve several model requests, each of which can count prior context as input. The dashboard does not convert tokens into charges or subscription usage.

| Metric | Meaning and calculation |
| --- | --- |
| K, M, B | Thousand, million and billion. For example, 12.5K is about 12,500, 1.2M is about 1,200,000 and 1B is 1,000,000,000. Abbreviated values are rounded. Use details or the CSV for exact counts. |
| 0 and — | A zero means the count or recorded value is zero. A dash means the value is missing, inapplicable or has a zero denominator. Partial totals include only the values available. |
| Total tokens | Each turn uses its last valid cumulative total. Earlier snapshots are skipped. The recorded total usually equals input plus output and takes precedence if the figures differ. |
| Input tokens | Content processed by the model, including the current input, prior context and tool results. Input includes cache reads, so a short prompt can have a large input count. |
| Cache reads | Input tokens reused from the cache. In Session details, the pair of cache figures shows reads on the left and writes on the right. |
| Cache writes | Tokens the log reports as written to the cache. Writes appear separately and add nothing to the displayed total. A request with zero writes can still read earlier cached content. |
| Uncached input | Input minus cache reads. Both values are required. |
| Cache hit rate | Total cache reads ÷ total input × 100%, using only turns that record both values. Zero total input produces a dash. This measures input reuse. Actual cost savings may differ. |
| Output tokens | Content generated by the model, including replies, tool calls and reasoning. The text you see may account for only part of the output. |
| Reasoning tokens | Tokens used for reasoning are included in output. The count cannot reveal the underlying reasoning text. |
| Example 1 · Avoid double counting | With 10,000 input tokens including 8,000 cache reads, and 2,000 output tokens including 500 reasoning tokens, the usual total is 12,000. Uncached input is 2,000 and the hit rate is 80%. |
| Example 2 · Combine hit rates | One turn reads 900 cached tokens out of 1,000 input tokens. Another reads 0 out of 100. The combined rate is 900 ÷ 1,100 ≈ 81.82%. Averaging 90% and 0% would give an incorrect 45%. |

## Time and latency

Check a turn’s start and end times to see how long you waited. Use cumulative duration to compare execution time across tasks.

| Metric | Meaning and calculation |
| --- | --- |
| Start and end | Times use your browser’s local time zone. A turn that passes midnight counts entirely toward its start date. The activity timeline can show milliseconds. |
| Duration | The dashboard uses the recorded duration in milliseconds when available. 1,000 ms equals one second. Open Exact timing and IDs for milliseconds. Start and end times may have lower precision. |
| Elapsed time | For a running turn without a recorded duration, the dashboard subtracts its start time from the current time. The timer keeps running when sync is paused. |
| Cumulative duration | The sum of durations across matching turns. If two tasks run simultaneously for 30 seconds each, you wait about 30 seconds while cumulative duration is 60 seconds. |
| Time to first token, TTFT | The recorded interval from turn start to the first token. It can end before the final reply begins. It does not separate network, queue and model time. |
| Average TTFT | The sum of recorded first-token delays divided by the number of turns with that measurement. Missing delays are excluded. |
| Tool duration | The sum of recorded tool durations in the turn. Calls may overlap or lack timing data, so subtracting this from turn duration cannot reliably estimate model time. |
| Usage timestamp | When the local log recorded a response’s usage. The gap between two records can include tool execution and waiting, so it gives no precise request latency. |

## Sessions

Each row represents one session. Sort by token usage or cumulative duration, then open a session to inspect its turns.

| Column or symbol | Meaning |
| --- | --- |
| Session name and project | The title comes from the local session name or index. If the project name is missing, the last folder in the working directory is used. Folders with identical names can share a filter option. |
| +1 or +2 next to a model | The table prefers the most recent named model outside automatic reviews. Otherwise it uses the model from the turn that determines session status. +2 means two other models appeared in range, possibly including a review model. |
| Turns and threads | A turn is one execution. A thread holds a history of executions and can contain many turns. The table counts distinct threads with matching turns. |
| Token usage and blue bar | The number is the session’s known total in the current range. The longest bar marks the highest usage among matching sessions. The bar gives no indication of quota remaining. |
| Input, output and cache hit rate | These summarize matching turns in the session. Open Individual turns to inspect each component. |
| Status | Any running turn in the current selection makes the session In progress. Otherwise the turn with the latest start determines status. A completed session can contain earlier failures. |
| Latest activity | Running sessions show Just now. Otherwise the most recent matching end time is used, with start time as a fallback for turns without an end time. |

## Session details

Use Individual turns to investigate one execution. Use Root turn summary to see how much a whole task consumed.

| Control or metric | How to use it |
| --- | --- |
| Current filters and Full session | The panel starts with the page’s dates and filters. Full session temporarily includes the session’s entire history. Source and thread selections in the panel still apply. Switch back to Current filters to restore the page’s scope. |
| Individual turns | The number counts matching turns, which may include reviews and subtasks. The usage, duration, hit rate and average TTFT above the table reflect the panel’s current selection. |
| Root turn summary | The number counts groups of turns with the same root turn ID. A turn without a root ID uses its own ID. For example, five turns could form two groups of three and two turns. |
| Task start and descendants only | The group shows the root turn’s start time when available. If filters exclude the root, it shows the first matching turn’s start and indicates that only descendants are included. |
| Root tokens | Usage for the top-level turn alone. A missing root turn or usage record produces a dash. |
| Descendant and total tokens | Descendants are all matching turns in the group except its root. The total includes all known usage in the group. A 6K root, 3K subtask and 1K review total 10K, or 9K with reviews excluded. |
| Turn coverage | The left number counts turns with usage data. The right number counts all matching turns in the group. A value of 2 / 3 indicates an incomplete total. |
| Customize metrics | The time column stays visible. Select other columns and apply your changes, or show all, restore defaults or choose Token analysis. This browser saves separate preferences for individual turns, root groups and the cross-session Turns table. |

## Turns

This page lists matching turns across sessions. Use the source filter to separate manual requests, background tasks and reviews.

| Metric or source | Meaning |
| --- | --- |
| Turn N | A turn’s chronological position in the full session. Filtering by date or excluding reviews can leave gaps in the sequence. |
| Manual | A top-level turn you submitted directly. Edits, automatic reviews and scheduled tasks have separate categories. |
| Automatic review and subtask | Automatic reviews take priority. Other turns with a parent or a different root ID count as subtasks. You can exclude subtasks and reviews independently. |
| Edited message, scheduled task, resumed task and unknown source | These correspond to editing an earlier input, running on a schedule, resuming an interrupted task or having no usable trigger information. |
| In progress, completed, failed and interrupted | The turn is running, finished normally, failed or stopped early. A successful turn may include failed calls that were retried. |
| Model and effort | The model name appears above the configured reasoning effort, such as high. Check reasoning tokens for actual usage. |
| Responses, tools and activities | Responses count distinct response IDs with usage data. Tools count executions. Activities also include messages, reasoning records and context compaction. These counts overlap. |
| Failed calls and tool duration | The number of failed calls and the sum of recorded tool durations in this turn. Open the timeline and filter for failures to locate individual calls. |
| Thread ID and turn ID | A thread ID identifies an execution history. A turn ID identifies one execution. The table shows the last few characters. Copy full IDs from Exact timing and IDs. |

## Turn details

The usage figures at the top belong to this turn alone. Check related turns separately for totals that include descendants.

| Section | What it shows |
| --- | --- |
| Token breakdown | The bar shows uncached input, cache reads and output from left to right. Output includes reasoning. Cache writes appear separately. |
| Exact timing and IDs | Duration and TTFT in milliseconds, the trigger and related IDs. The session ID groups records, the thread ID identifies the branch and the log projection ID links to the local history database. |
| Dual-ID history | The log projection ID can differ from the thread ID. For files with two IDs, the last ID in the filename links to the history record. The pair alone cannot establish an older version or a separate session. |
| Activity timeline | Each row represents a recorded activity. Filter by type, tools or failures and choose the time order. Expand an activity to inspect timestamps, arguments, output and exit code when available. |
| Requests and responses | Each row corresponds to a response with recorded usage. Expand it to inspect settings, new input, assistant output and tool results. |
| Related turns | The root starts the group. The parent directly initiated this turn. This section uses the entire history of the turn and its descendants, which can extend beyond the list’s dates and filters. |

## Requests and responses

A turn can make several model requests. For example, the first request can generate a tool call and the second can use the tool result to answer you.

| Field | What to check |
| --- | --- |
| Request N and response ID | Numbers follow the order of usage records within this turn. Click the ID to copy it. Requests without usage records cannot be counted from this list alone. |
| Response total | The sum of distinct response totals is compared with the last valid cumulative turn total. Missing or delayed records can cause a difference. Overview uses the turn total. |
| Model, provider and service tier | The response’s model takes precedence, with turn settings as a fallback. Provider and service tier reflect the recorded configuration. They cannot establish a price. |
| Context window | The recorded context limit in tokens. Each request can include history, so cumulative input across a task can greatly exceed a single window. |
| Collaboration mode, approval policy and real-time mode | Settings in effect during execution. Real-time mode belongs to the turn and is independent of the dashboard’s five-second sync interval. |
| Request settings and new input | The dashboard groups user input and earlier tool results by the interval between usage events in a turn. Inherited history, parallel events or internal review input may be missing, so the full network request cannot be reconstructed. |
| Model response, call arguments and tool results | Recorded assistant output, tool calls and results matched by call ID. A result can also appear as input to the next request. Its call still counts once. |
| No visible content | A record may contain only usage, review or reasoning activity. Internal instructions and private reasoning text stay hidden. A redaction label marks hidden content and a truncation label marks a partial excerpt. |

## Branches

The session picker includes sessions with no matching turns so you can still trace historical branches.

| Label | Meaning |
| --- | --- |
| Threads, forks and subagents | Counts at the top cover all relationships in the session. A fork inherits history. A subagent runs at another thread’s request. A thread can meet both conditions, so the three counts overlap. |
| Indentation and parentheses | Indentation shows parent and child threads within the session. The number in parentheses counts direct children. Use the arrow to expand or collapse them. |
| Forked from | The thread that supplied the inherited history. It can belong to another session or differ from the thread that started the subagent. |
| Turns, tokens and duration per row | Each row counts only that thread’s matching turns. Child totals stay separate. Use Root turn summary for a whole task. |
| Inherited turns | Each turn ID counts once, under the earliest ancestor that recorded it. If the source is unclear, records with tool calls, activity, usage and responses take priority, in that order. The lowest projection ID breaks any remaining tie. Usage and details come from the same record. |
| No matching turns | The relationship exists but no executions match the current conditions. Try All time and clear the filters. Click a thread with data to open its turns. |

## Tools

Click a tool name to see complete turns that used it. Click a nonzero failure count to limit the list to turns where that tool failed.

| Metric | Meaning and calculation |
| --- | --- |
| Tool calls and tool types | Calls include terminal commands, file changes, MCP tools, agent collaboration, image viewing and generation, and web searches. Types count distinct tool names in the table. All terminal commands share one category. |
| Calls and blue bar | The number of executions for each tool. Bar length is relative to the most frequently called tool, regardless of duration. |
| Failures and exit codes | A call counts as one failure if its status is failed or error, or its exit code is nonzero. A nonzero code can simply mean a search found no matches. Expand the activity for context. |
| Failure rate | Failures ÷ calls × 100%. The overall rate uses totals across all tools. Two failures in 20 calls give a 10% rate. |
| Timed calls | Calls with a recorded duration. A recorded 0 ms counts as timed. Missing values are excluded. |
| Average and cumulative duration | If four of ten calls have timing data totaling 12 seconds, cumulative duration is 12 seconds and the average is 12 ÷ 4 = 3 seconds. Check the number of timed calls when comparing tools. |
| Tokens after filtering by tool | The filter selects whole turns, including other calls in each turn. Several tools may match the same turn. Their filtered totals overlap and cannot measure the tokens used by any single tool. |

## Models

Compare each model’s share of tokens with its share of turns in Model distribution. Click a model in the table to investigate individual turns.

| Metric | Meaning and calculation |
| --- | --- |
| By tokens | The model group’s known tokens divided by all known tokens. Turns without usage data contribute no value. |
| By turns | Matching turns for this model divided by all matching turns, including turns without usage records. This share can differ from the token share. |
| Models used and other models | The center counts groups with a positive value for the selected metric. With more than six groups, the top five appear individually and the rest form Other models. Rounding can shift the sum slightly above or below 100%. |
| Model comparison | Turns are grouped by their recorded model, with missing names under Unknown model. Individual responses may give a more specific name. Cache hit rate is weighted by input. Average TTFT uses turns with a recorded delay. |
| Example | A model with 20% of turns and 50% of tokens has high recorded usage per turn. Check context length, subtasks and coverage before comparing similar tasks. |

## Data filters and exports

Check the dates and turn count at the bottom of the page. Global filters stay in effect across pages. Changing the dates and clearing filters are separate actions.

| Control | Scope |
| --- | --- |
| Date range | Today, Last 7 days and Last 30 days include today. Custom ranges include both endpoints. The browser’s local time zone and each turn’s start time determine its date. |
| Search | Matches session titles, projects, models and session, thread, turn or log projection IDs. Message text and command contents are excluded. |
| Number next to Filters | The number of active conditions, including search terms and exclusions but excluding dates. A turn must meet every selected condition for project, model, status, source, tool and other filters. |
| Clear all | Clears the search and global filters while keeping the dates. Choose All time as well to include the entire history. |
| Export data | Downloads a UTF-8 CSV with one row per matching turn across all pages. The filename includes TokenLens and the date range. Global dates and filters determine the export. Pagination, visible columns, the branch picker, temporary panel filters and Full session leave the export unchanged. |
| CSV times, statuses and tool details | Start and end times use the browser’s local time zone. Duration and TTFT are in milliseconds. Status and trigger retain their original codes. In tool details, count, failed, timed and ms give calls, failures, timed calls and cumulative milliseconds. |
| CSV privacy | The file contains actual session, thread, turn and related IDs. It excludes titles, project names, messages, command arguments and tool results. Review the file before sharing it. |

## Data guide

The file and session counts at the top cover the local index. The turn counts and coverage figures below reflect the current global selection.

| Metric or message | How to read it |
| --- | --- |
| Local logs and compressed logs | Local logs include plain JSONL files and compressed JSONL.ZST files. Compressed logs are a subset. One session can have several files. |
| All sessions and all threads | Counts of distinct sessions and threads in the local index. They can include records without matching turns and often exceed the counts for the selected dates. |
| Current selection and root turns | The selection counts distinct turn IDs. Root turns count distinct root IDs. A group counts even when only one descendant matches. |
| Usage and TTFT coverage | The numbers of turns with token usage and first-token timing respectively. The measurements can come from separate records, so their coverage can differ. |
| Live sync and last update | A foreground tab normally checks every five seconds. Last update shows the most recent successful check even when no data changed. Browsers may slow checks in background tabs. |
| Sync paused and disconnected | Pausing stops automatic checks. Click refresh to check manually. If the connection drops, the last successful results stay visible. Check that the local service is running and retry. |
| Data sources and privacy | The dashboard reads local Codex logs and history in read-only mode. It loads text on demand as you expand details. Content blocks may be shortened after about 24,000 characters. Basic redaction can miss private information. Review content before copying or sharing. |

## Appearance and language

Use the controls next to the page title or the title in Session details and Turn details. This browser saves both preferences locally.

| Control | What changes |
| --- | --- |
| Moon or sun | Click the moon for dark mode or the sun for light mode. The dashboard follows your system appearance until you choose a mode manually. |
| EN or 中文 | The dashboard starts in Chinese. Select EN for English or 中文 for Chinese. CSV headers and the source category follow your language choice. Original logs, model names, tool IDs and user text stay in their original form. |
