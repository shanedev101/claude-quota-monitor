# Claude Quota Monitor

<!-- markdownlint-disable MD033 -->
<p align="center">
  <img src="https://raw.githubusercontent.com/shanedev101/claude-quota-monitor/main/images/icon.png" width="128" alt="Extension Icon">
</p>
<p align="center">
  <strong>Track your Claude Code quota (5h session / 7d weekly) in real-time - in VS Code, and on your OS taskbar.</strong>
</p>

---

## Features

- **VS Code status bar** - live 5h/7d usage %, color-coded, with a refresh countdown.
- **Detailed tooltip** - token breakdown by model, progress bars, reset timers.
- **macOS menu bar** - optional standalone plugin (SwiftBar/xbar), works even without VS Code running.
- **Windows tray** - optional standalone tray icon (PowerShell), same idea, no VS Code needed.
- **Hybrid tracking** - official OAuth usage API + local `.jsonl` log parsing as fallback.

## VS Code

```bash
git clone https://github.com/shanedev101/claude-quota-monitor.git
cd claude-quota-monitor
npm install
npm run deploy   # build, package, and install into your local VS Code
```

Or press `F5` in VS Code to run it in an Extension Development Host.

### Settings

| Setting | Default | Description |
|---|---|---|
| `claudeQuotaMonitor.refreshInterval` | `60` | Auto-refresh interval (seconds) |
| `claudeQuotaMonitor.showIcon` | `true` | Show the API health icon (🤖 ok / 🟡 error) |
| `claudeQuotaMonitor.showColor` | `true` | Color-code the percentages (green/orange/red) |
| `claudeQuotaMonitor.showCountdown` | `true` | Show the mm:ss countdown to the next refresh |

## macOS Menu Bar

A standalone script that reads Claude Code credentials and calls the Anthropic API **directly** - no dependency on VS Code being open, or even installed. Works when VS Code is closed, or running remotely (e.g. a devcontainer).

1. Install [SwiftBar](https://github.com/swiftbar/SwiftBar) or [xbar](https://xbarapp.com/): `brew install --cask swiftbar`
2. Open it once and pick a plugin folder
3. In VS Code, run **`Claude Quota Monitor: Install Standalone macOS Menu Bar Plugin (SwiftBar/xbar)`** and select that folder

Refreshes every 30s. Logs: `~/.claude/quota-monitor-menubar.log`.

## Windows Tray

A standalone PowerShell script - no Node.js, no third-party app, nothing to install beyond what Windows already ships with. It reads Claude Code credentials and calls the Anthropic API **directly**, draws its own colored tray icon (top band = 5h %, bottom band = 7d %, colored by status), and auto-starts on login.

1. In VS Code, run **`Claude Quota Monitor: Install Standalone Windows Tray Icon`**
2. The tray icon appears immediately and stays running independently of VS Code

> Windows may tuck new tray icons into the hidden-icons overflow (the `^` arrow next to the clock) instead of showing them on the taskbar - check there first, then drag the icon out to keep it always visible.

Right-click the icon for **Refresh Now** / **Exit**. Left-click also refreshes. Hover for the full tooltip. Refreshes every 30s. Logs: `%USERPROFILE%\.claude\quota-monitor-tray.log`.

> Built and logic-tested (API calls, JSON cache, token-expiry checks) on PowerShell 7, but the tray icon UI itself hasn't been verified on a real Windows machine yet - please report any issues.

## Project Structure

```
src/
  core/        # platform-agnostic: API client, log parser, usage aggregation, formatting
  vscode/      # VS Code extension host (status bar, tooltip, commands)
  platforms/
    macos/     # SwiftBar/xbar installer + standalone CLI
    windows/   # PowerShell tray script + installer
```

`core/` never imports `vscode`, so its logic is reused as-is by every platform CLI.

## Releasing

1. Bump `version` in `package.json`
2. Commit, then tag and push: `git tag v1.0.1 && git push origin v1.0.1`
3. GitHub Actions builds and drafts a release with the `.vsix`

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

The OAuth usage API approach was adapted from [ClaudeCodeUsage](https://github.com/ClaudeCodeUsage/ClaudeCodeUsage). Thanks!

## License

[MIT](LICENSE)
