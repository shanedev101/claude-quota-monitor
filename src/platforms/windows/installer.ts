/**
 * Windows tray installer for Claude Quota Monitor.
 *
 * Author: shanedev101
 *
 * Writes the self-contained PowerShell tray script (`trayScript.ts`) to disk,
 * registers it to auto-start via the Windows Startup folder, and launches it
 * immediately. The script itself has zero dependencies beyond what ships
 * with Windows (PowerShell + .NET) - once installed it keeps running
 * independently of VSCode.
 */

import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { buildTrayScript } from './trayScript.js';

const APP_DIR_NAME = 'ClaudeQuotaMonitor';
const SCRIPT_FILE_NAME = 'tray.ps1';
const SHORTCUT_NAME = 'Claude Quota Monitor.lnk';

function getAppDataDir(): string {
  return process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
}

/** Directory the tray script is installed into. */
export function getInstallDir(): string {
  return path.join(getAppDataDir(), APP_DIR_NAME);
}

/** Absolute path to the installed tray script. */
export function getScriptPath(): string {
  return path.join(getInstallDir(), SCRIPT_FILE_NAME);
}

/** Absolute path to the Windows Startup shortcut that auto-launches the tray on login. */
export function getStartupShortcutPath(): string {
  return path.join(
    getAppDataDir(),
    'Microsoft',
    'Windows',
    'Start Menu',
    'Programs',
    'Startup',
    SHORTCUT_NAME
  );
}

function writeScript(): string {
  const scriptPath = getScriptPath();
  fs.mkdirSync(path.dirname(scriptPath), { recursive: true });
  fs.writeFileSync(scriptPath, buildTrayScript(), 'utf-8');
  return scriptPath;
}

/** Create a Startup-folder shortcut (.lnk) via WScript.Shell so the tray auto-launches on login. */
function createStartupShortcut(scriptPath: string): void {
  const shortcutPath = getStartupShortcutPath();
  fs.mkdirSync(path.dirname(shortcutPath), { recursive: true });

  const psCommand = [
    '$WshShell = New-Object -ComObject WScript.Shell;',
    `$Shortcut = $WshShell.CreateShortcut('${shortcutPath}');`,
    `$Shortcut.TargetPath = 'powershell.exe';`,
    `$Shortcut.Arguments = '-WindowStyle Hidden -ExecutionPolicy Bypass -File "${scriptPath}"';`,
    `$Shortcut.WorkingDirectory = '${path.dirname(scriptPath)}';`,
    '$Shortcut.Save();',
  ].join(' ');

  execFileSync('powershell.exe', ['-NoProfile', '-Command', psCommand], { stdio: 'ignore' });
}

/**
 * Stop any already-running instance of the tray script before starting a
 * new one, so re-running the install command doesn't leave two tray icons
 * both polling the usage API on their own 30s timers.
 */
function stopExistingTray(scriptPath: string): void {
  const filter = `CommandLine LIKE '%${scriptPath.replace(/'/g, "''")}%'`;
  const psCommand = `Get-CimInstance Win32_Process -Filter "${filter}" | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-Command', psCommand], { stdio: 'ignore' });
  } catch {
    // Best-effort only - if nothing was running, or the query fails, just proceed to launch.
  }
}

/**
 * Launch the tray script right away (detached, hidden window), without waiting for the next login.
 *
 * Spawning the tray process directly via `child_process.spawn` with `detached: true` is not
 * reliable on Windows - VSCode's extension host process can be inside a Job Object that tears
 * down its descendants when a process exits, which silently kills a directly-spawned child the
 * moment `launchNow` returns. Routing the launch through `Start-Process` (a separate PowerShell
 * process using Win32 CreateProcess under the hood) breaks that parent/child relationship so the
 * tray survives independently, the same way the Startup-folder shortcut does on login.
 */
function launchNow(scriptPath: string): void {
  const psCommand = `Start-Process powershell.exe -ArgumentList '-WindowStyle Hidden -ExecutionPolicy Bypass -File "${scriptPath}"' -WindowStyle Hidden`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', psCommand], { stdio: 'ignore' });
}

/**
 * Install (or reinstall) the Windows tray script: write it to disk, register
 * it to auto-start on login, and launch it right away. Stops any previously
 * running instance first to avoid duplicate tray icons.
 */
export function installTrayScript(): string {
  const scriptPath = writeScript();
  stopExistingTray(scriptPath);
  createStartupShortcut(scriptPath);
  launchNow(scriptPath);
  return scriptPath;
}
