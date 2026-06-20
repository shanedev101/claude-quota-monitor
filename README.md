# Claude Quota Monitor

<!-- markdownlint-disable MD033 -->
<p align="center">
  <img src="https://raw.githubusercontent.com/shanedev101/claude-quota-monitor/main/images/icon.png" width="128" alt="Extension Icon">
</p>
<p align="center">
  <strong>A VS Code extension to track your Claude Code API quota percentage and token usage in real-time.</strong>
</p>

---

## Features

- **Live Status Bar:** Displays your current session's and weekly quota percentage in real-time.
- **Detailed Tooltip:** Hover over the status bar for a breakdown of tokens by model and progress bars.
- **Hybrid Tracking:** Reads official API usage via OAuth and parses local `.jsonl` logs for token counting.
- **Configurable:** Customize refresh intervals, icons, and color coding.

## Quick Install (For Developers)

The easiest way to install and run this extension locally:

1. **Clone the repository:**

   ```bash
   git clone https://github.com/shanedev101/claude-quota-monitor.git
   cd claude-quota-monitor
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Run in VS Code:**
   Open the folder in VS Code (`code .`), then press `F5` to launch a new Extension Development Host window.

4. **Install locally:**
   To build and install the extension directly into your own VS Code environment, simply run:

   ```bash
   npm run deploy
   ```

## Configuration

You can customize the extension via your `settings.json`:

```json
{
  "claudeQuotaMonitor.refreshInterval": 60, // Auto-refresh interval in seconds
  "claudeQuotaMonitor.showIcon": true, // Display the 🤖 icon in the status bar
  "claudeQuotaMonitor.showColor": true // Color-code the percentage (Green/Orange/Red)
}
```

## Releasing

This project uses GitHub Actions to automate the release of `.vsix` packages. To draft a new release:

1. Update the version number in `package.json` (e.g., `"version": "1.0.1"`).
2. Commit your changes.
3. Create and push a Git tag starting with `v` (e.g., `v1.0.1`):

   ```bash
   git tag v1.0.1
   git push origin v1.0.1
   ```

4. GitHub Actions will automatically compile, package, and draft a new release containing the `.vsix` file.

## Contributing

We welcome contributions from the community! Please read our [Contributing Guide](CONTRIBUTING.md) for details on how to submit pull requests, report issues, and suggest features.

## License

This project is licensed under the [MIT License](LICENSE).
