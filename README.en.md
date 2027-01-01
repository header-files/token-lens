<img src="frontend/public/assets/tokenlens.svg" alt="TokenLens" width="64" align="right">

# TokenLens

[简体中文](README.md) · [User guide](docs/GUIDE.en.md) · [Setup and troubleshooting](docs/SETUP.en.md)

TokenLens is a local dashboard for Codex usage. It reads existing session history in read-only mode and requires no API key.

- **Compare usage** across projects, dates and models using token counts, cache hit rates and time to first token.
- **Trace a task** through branches, turns and model requests. Inspect tool arguments, duration and results.
- **Explore the data** with custom columns, filters and CSV exports. Switch between English and Chinese or light and dark mode.

## Quick start

Install Node.js 22.13+, npm and Python 3.11+. You need local Codex history and the `zstd` command for compressed logs.

```sh
npm ci
npm run build
npm start
```

`npm start` starts the local server without opening a browser. Keep the terminal running and enter the URL below in your browser’s address bar.

**Default URL** `http://127.0.0.1:8765/` · [Open dashboard](http://127.0.0.1:8765/)

On subsequent runs, use `npm start` and visit the same URL.

**On macOS**, you can also double-click [启动 TokenLens.command](scripts/启动%20TokenLens.command). The launcher opens the dashboard in your system’s default browser once the server is ready.

**Use a different data directory (optional)**

TokenLens reads `~/.codex` by default. In Bash or zsh, replace the `npm start` step with the command below. Set the path to the directory containing `sessions/` and `thread_history_1.sqlite`.

```sh
CODEX_HOME="$HOME/codex-work" npm start
```

This setting applies to one run. If the server is already running, press Ctrl+C before restarting with the new path.

TokenLens processes all data locally on your computer. It never uploads any data to external servers.

## Development

Run `npm test` for unit tests. After building, run `npm run test:browser` for Chrome interaction tests. Both use synthetic data.

[Agent guide](AGENTS.md) · [Requirements and metric definitions (Chinese)](docs/REQUIREMENTS.md)

## License

TokenLens uses [MITNC 1.1 (MIT + No Capture)](LICENSE). Subject to its terms, anyone outside the excluded groups may use, modify, distribute and sell the software. Keep the copyright notice and full license when redistributing it.
