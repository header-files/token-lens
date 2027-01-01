# Setup and troubleshooting

[Home](../README.en.md) · [User guide](GUIDE.en.md) · [简体中文](SETUP.md)

## Environment

Run commands from the repository root. Building requires Node.js 22.13+ and npm. The server uses the Python 3.11+ standard library. Reading compressed logs requires the `zstd` command.

```sh
node --version
npm --version
python3 --version
zstd --version
```

Run `npm ci`, `npm run build` and `npm start` in order. Dependency installation requires access to the npm registry. After building, you can also run `python3 -m backend.server` directly.

Starting from the command line does not open a browser. Keep the terminal running and enter the URL below in your browser’s address bar. Press Ctrl+C to stop the server.

**Default URL** `http://127.0.0.1:8765/` · [Open dashboard](http://127.0.0.1:8765/)

On macOS the [launcher](../scripts/启动%20TokenLens.command) builds missing assets and automatically opens the dashboard in your system’s default browser once the server is ready. If double-clicking fails, run `zsh "scripts/启动 TokenLens.command"` to see the error.

## Data directory and port

The default profile is `~/.codex`. To use a different profile, set `CODEX_HOME` to the directory containing `sessions/` and the databases. Restart the service after changing it. This example uses zsh or Bash.

```sh
CODEX_HOME="$HOME/codex-work" npm start -- --port 8766
```

**URL for the command above** `http://127.0.0.1:8766/` · [Open dashboard](http://127.0.0.1:8766/)

Changing the port gives the dashboard a separate set of browser preferences.

| Source | Purpose |
| --- | --- |
| `sessions/`, `archived_sessions/` | JSONL and JSONL.ZST events for sessions, models, token usage and responses |
| `thread_history_1.sqlite` | Required for turns, status, timings and activities |
| `state_5.sqlite`, `session_index.jsonl` | Titles, projects and thread relationships |

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Cannot connect | Open the HTTP address printed in the terminal. Use `npm start -- --port 8766` for a busy port |
| Missing sessions | Choose All time, clear filters and check the data directory, permissions and warnings. Schemas may vary across Codex versions |
| Missing compressed history | Check that `zstd --version` works in the shell running the server |
| Recent activity missing | Resume sync. The dashboard checks roughly every five seconds and retries incomplete log lines |
| Outdated UI | Rebuild and refresh after changing frontend sources or guides. Restart after changing backend code |

## Privacy

Keep the loopback service private. The dashboard loads details on demand and redaction may miss sensitive data. CSV files contain real IDs. Use synthetic examples in issue reports. Usage counts do not indicate billing or quotas.
