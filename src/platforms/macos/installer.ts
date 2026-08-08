/**
 * macOS menu bar plugin installer for Claude Quota Monitor.
 *
 * Author: shanedev101
 *
 * Copies the bundled standalone CLI (`platforms/macos/menuBarCli.bundle.js`,
 * built by esbuild - see `bundle:menubar` in package.json) into a SwiftBar/
 * xbar plugin folder, with a shebang line pointing at a real Node binary
 * resolved via a login shell (GUI apps like SwiftBar exec plugins with a
 * minimal PATH that usually can't find nvm/Homebrew-managed node). Once
 * installed, the plugin runs entirely on its own: it does not depend on the
 * VSCode extension being active or even installed, so it keeps working even
 * if VSCode is closed or running remotely (e.g. inside a devcontainer).
 */

import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

/** Absolute path to the generated SwiftBar/xbar plugin script for a given plugin folder. */
export function getPluginScriptPath(pluginFolder: string): string {
  return path.join(pluginFolder, 'claude-quota-monitor.30s.js');
}

/**
 * Resolve an absolute path to a working `node` binary by asking a login
 * shell to report `process.execPath`. GUI apps exec plugins with a bare
 * PATH, so a shebang can't rely on `env node`/PATH resolution at run time -
 * the interpreter path must be baked in as an absolute path at install time.
 */
export function detectNodeBinaryPath(): string | null {
  const shell = process.env.SHELL || '/bin/zsh';
  try {
    const out = execFileSync(
      shell,
      ['-l', '-i', '-c', 'node -e "process.stdout.write(process.execPath)"'],
      { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] }
    );
    const candidate = out.trim().split('\n').pop()?.trim();
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  } catch {
    // Fall through to common install locations below.
  }
  for (const candidate of ['/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node']) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Install (or reinstall) the plugin script into the given SwiftBar/xbar
 * plugin folder. `compiledCliPath` is the path to the bundled
 * `out/platforms/macos/menuBarCli.bundle.js`; its source is embedded directly
 * with a resolved absolute node shebang prepended, so the resulting file is
 * fully self-contained and independent of the extension after install.
 */
export function installPluginScript(pluginFolder: string, compiledCliPath: string): string {
  const nodePath = detectNodeBinaryPath();
  if (!nodePath) {
    throw new Error(
      'Could not find a Node.js binary on this machine. Install Node.js (e.g. via nvm or Homebrew) and try again.'
    );
  }

  const cliSource = fs.readFileSync(compiledCliPath, 'utf-8');
  const scriptPath = getPluginScriptPath(pluginFolder);
  const content = `#!${nodePath}\n${cliSource}`;

  fs.mkdirSync(pluginFolder, { recursive: true });
  fs.writeFileSync(scriptPath, content, 'utf-8');
  fs.chmodSync(scriptPath, 0o755);
  return scriptPath;
}
