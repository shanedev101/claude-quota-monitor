/**
 * Claude usage API core - pure Node, no VSCode dependency.
 *
 * Credits & Thanks:
 * Adapted from ClaudeCodeUsage (https://github.com/ClaudeCodeUsage/ClaudeCodeUsage)
 * by GrowthJack. Thank you for this OAuth API approach.
 *
 * Author: shanedev101
 *
 * Bypasses local guesswork by querying Anthropic's official usage endpoint
 * using the OAuth token stored by Claude Code. Contains no `vscode` imports so
 * it can run both inside the VSCode extension host (wrapped by
 * `vscode/apiClient.ts`) and as a standalone script (see
 * `platforms/macos/menuBarCli.ts`), which runs independently of VSCode - e.g.
 * when VSCode itself is running inside a devcontainer and can't reach the
 * host's macOS menu bar.
 */

import { execFileSync, spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ClaudeApiUsageResponse, ClaudeCredentials } from '../models/usage.js';
import { ANTHROPIC_API_URLS } from '../utils/constants.js';

interface HttpResponse {
  status: number;
  body: string;
}

interface DiskCache {
  cachedUsage: ClaudeApiUsageResponse | null;
  rateLimitedUntil: number;
}

export interface UsageApiCoreOptions {
  /** Receives already-redacted log lines. Defaults to a no-op. */
  log?: (line: string) => void;
  /**
   * Path to persist `cachedUsage`/`rateLimitedUntil` across process restarts.
   * The VSCode extension keeps this in memory only (long-running process), but
   * the standalone CLI is invoked fresh on every SwiftBar/xbar refresh tick, so
   * it needs this to avoid losing rate-limit cooldowns and cached data between runs.
   */
  cacheFilePath?: string;
}

export class UsageApiCore {
  private readonly credentialsPath: string;
  private credentials: ClaudeCredentials | null = null;
  private credentialsSource: 'file' | 'keychain' | null = null;
  private rateLimitedUntil: number = 0;
  private preferCurl: boolean = false;
  private cachedUsage: ClaudeApiUsageResponse | null = null;
  private lastFetchOk: boolean = true;
  private readonly onLog: (line: string) => void;
  private readonly cacheFilePath?: string;

  constructor(opts: UsageApiCoreOptions = {}) {
    this.credentialsPath = path.join(os.homedir(), '.claude', '.credentials.json');
    this.onLog = opts.log ?? (() => {});
    this.cacheFilePath = opts.cacheFilePath;
    this.loadDiskCache();
  }

  private log(line: string): void {
    // Redact sensitive keys
    const redactedLine = line
      .replace(/(Bearer\s+)[^\s'"]+/g, '$1[REDACTED]')
      .replace(/("refresh_token"\s*:\s*")[^"]+(")/g, '$1[REDACTED]$2')
      .replace(/("access_token"\s*:\s*")[^"]+(")/g, '$1[REDACTED]$2');
    this.onLog(redactedLine);
  }

  private loadDiskCache(): void {
    if (!this.cacheFilePath) {
      return;
    }
    try {
      const raw = fs.readFileSync(this.cacheFilePath, 'utf-8');
      const parsed = JSON.parse(raw) as DiskCache;
      this.cachedUsage = parsed.cachedUsage ?? null;
      this.rateLimitedUntil = parsed.rateLimitedUntil ?? 0;
    } catch {
      // No cache yet, or unreadable - start fresh.
    }
  }

  private saveDiskCache(): void {
    if (!this.cacheFilePath) {
      return;
    }
    try {
      fs.mkdirSync(path.dirname(this.cacheFilePath), { recursive: true });
      const data: DiskCache = {
        cachedUsage: this.cachedUsage,
        rateLimitedUntil: this.rateLimitedUntil,
      };
      fs.writeFileSync(this.cacheFilePath, JSON.stringify(data), 'utf-8');
    } catch (e) {
      this.log(`cache: failed to persist to disk: ${(e as Error).message}`);
    }
  }

  /** Whether the most recent usage API call succeeded (200). False on 429/other errors. */
  public isLastFetchOk(): boolean {
    return this.lastFetchOk;
  }

  private async loadCredentials(): Promise<ClaudeCredentials | null> {
    try {
      if (!fs.existsSync(this.credentialsPath)) {
        this.log(`credentials: missing file at ${this.credentialsPath}, checking macOS Keychain`);
        return this.loadCredentialsFromKeychain();
      }
      const content = await fs.promises.readFile(this.credentialsPath, 'utf-8');
      const parsed = JSON.parse(content) as ClaudeCredentials;
      if (!parsed || !parsed.claudeAiOauth || !parsed.claudeAiOauth.accessToken) {
        this.log('credentials: file present but missing claudeAiOauth.accessToken');
        return null;
      }
      this.credentials = parsed;
      this.credentialsSource = 'file';
      this.log('credentials: loaded from .credentials.json file');
      return parsed;
    } catch (e) {
      this.log(`credentials: read file failed: ${(e as Error).message}`);
      return this.loadCredentialsFromKeychain();
    }
  }

  private loadCredentialsFromKeychain(): ClaudeCredentials | null {
    if (process.platform !== 'darwin') {
      return null;
    }
    try {
      const content = execFileSync(
        '/usr/bin/security',
        ['find-generic-password', '-s', 'Claude Code-credentials', '-w'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
      ).trim();
      const parsed = JSON.parse(content) as ClaudeCredentials;
      if (!parsed || !parsed.claudeAiOauth || !parsed.claudeAiOauth.accessToken) {
        this.log('credentials: keychain item present but missing claudeAiOauth.accessToken');
        return null;
      }
      this.log('credentials: loaded from macOS Keychain successfully');
      this.credentials = parsed;
      this.credentialsSource = 'keychain';
      return parsed;
    } catch (e) {
      this.log(`credentials: macOS Keychain read failed: ${(e as Error).message}`);
      return null;
    }
  }

  private async saveCredentials(credentials: ClaudeCredentials): Promise<void> {
    if (this.credentialsSource === 'keychain' && process.platform === 'darwin') {
      try {
        execFileSync(
          '/usr/bin/security',
          [
            'add-generic-password',
            '-a',
            os.userInfo().username,
            '-s',
            'Claude Code-credentials',
            '-w',
            JSON.stringify(credentials),
            '-U',
          ],
          { stdio: 'ignore' }
        );
        this.credentials = credentials;
        this.log('credentials: saved updated credentials back to macOS Keychain');
        return;
      } catch (e) {
        this.log(`credentials: keychain write failed: ${(e as Error).message}`);
      }
    }
    await fs.promises.writeFile(this.credentialsPath, JSON.stringify(credentials), 'utf-8');
    this.credentials = credentials;
    this.credentialsSource = 'file';
    this.log('credentials: saved updated credentials back to file');
  }

  private isTokenExpired(credentials: ClaudeCredentials): boolean {
    return Date.now() >= credentials.claudeAiOauth.expiresAt - 60 * 1000;
  }

  private async refreshAccessToken(credentials: ClaudeCredentials): Promise<ClaudeCredentials> {
    this.log('token: refreshing via console.anthropic.com');
    const r = await this.request(ANTHROPIC_API_URLS.OAUTH_TOKEN_REFRESH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refresh_token: credentials.claudeAiOauth.refreshToken,
        grant_type: 'refresh_token',
      }),
    });
    if (r.status !== 200) {
      throw new Error(`Token refresh failed with status ${r.status}`);
    }
    const data = JSON.parse(r.body) as { access_token: string; expires_in: number };
    const updated: ClaudeCredentials = {
      ...credentials,
      claudeAiOauth: {
        ...credentials.claudeAiOauth,
        accessToken: data.access_token,
        expiresAt: Date.now() + data.expires_in * 1000,
      },
    };
    await this.saveCredentials(updated);
    return updated;
  }

  private async getValidCredentials(): Promise<ClaudeCredentials | null> {
    let credentials = this.credentials || (await this.loadCredentials());
    if (!credentials) {
      return null;
    }
    if (this.isTokenExpired(credentials)) {
      // Re-read from disk first to see if Claude Code has already rotated it
      const fresh = await this.loadCredentials();
      if (fresh && !this.isTokenExpired(fresh)) {
        this.log('token: expired in memory, re-read fresh token from disk/keychain');
        return fresh;
      }
      this.log('token: expired, attempting oauth rotation');
      try {
        credentials = await this.refreshAccessToken(fresh || credentials);
      } catch (e) {
        this.log(`token: refresh failed: ${(e as Error).message}`);
        return null;
      }
    }
    return credentials;
  }

  private async request(
    url: string,
    opts: { method?: string; headers?: Record<string, string>; body?: string }
  ): Promise<HttpResponse> {
    if (!this.preferCurl) {
      try {
        const r = await this.requestViaFetch(url, opts);
        if (r.status === 403 && r.body.includes('Request not allowed')) {
          this.log(`fetch: 403 Request not allowed -> falling back to curl (TLS-fingerprint gate)`);
          this.preferCurl = true;
        } else {
          this.log(`fetch: ${r.status} ${url}`);
          return r;
        }
      } catch (e) {
        this.log(`fetch: failed with ${(e as Error).message} -> falling back to curl`);
      }
    }
    const r = await this.requestViaCurl(url, opts);
    this.log(`curl: ${r.status} ${url}`);
    return r;
  }

  private async requestViaFetch(
    url: string,
    opts: { method?: string; headers?: Record<string, string>; body?: string }
  ): Promise<HttpResponse> {
    if (typeof fetch === 'undefined') {
      throw new Error('Fetch API is unavailable');
    }
    const headers = new Headers();
    if (opts.headers) {
      for (const [k, v] of Object.entries(opts.headers)) {
        headers.append(k, v);
      }
    }
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers,
      body: opts.body,
    });
    return { status: res.status, body: await res.text() };
  }

  private requestViaCurl(
    url: string,
    opts: { method?: string; headers?: Record<string, string>; body?: string; timeoutSec?: number }
  ): Promise<HttpResponse> {
    return new Promise((resolve, reject) => {
      const args: string[] = [
        '-sS',
        '-w',
        '\n__CCU_STATUS__%{http_code}',
        '--max-time',
        String(opts.timeoutSec ?? 15),
      ];
      if (opts.method && opts.method !== 'GET') {
        args.push('-X', opts.method);
      }
      for (const [k, v] of Object.entries(opts.headers || {})) {
        args.push('-H', `${k}: ${v}`);
      }
      if (opts.body !== undefined) {
        args.push('--data-binary', '@-');
      }
      args.push(url);

      const cmd = process.platform === 'win32' ? 'curl.exe' : 'curl';
      const child = spawn(cmd, args, { shell: false, windowsHide: true });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (c: Buffer) => (stdout += c.toString('utf-8')));
      child.stderr.on('data', (c: Buffer) => (stderr += c.toString('utf-8')));
      child.on('error', (e) => {
        this.log(`curl: spawn failed with ${(e as Error).message}`);
        reject(e);
      });
      child.on('close', (code) => {
        if (code !== 0) {
          return reject(new Error(`curl exited with code ${code}: ${stderr.trim().slice(0, 200)}`));
        }
        const m = stdout.match(/^([\s\S]*)\n__CCU_STATUS__(\d{3})$/);
        if (!m) {
          return reject(new Error(`Failed to parse curl output: ${stdout.slice(0, 200)}`));
        }
        resolve({ status: parseInt(m[2], 10), body: m[1] });
      });
      if (opts.body !== undefined) {
        child.stdin.end(opts.body);
      } else {
        child.stdin.end();
      }
    });
  }

  private callUsageApi(accessToken: string): Promise<HttpResponse> {
    return this.request(ANTHROPIC_API_URLS.OAUTH_USAGE, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'anthropic-beta': 'oauth-2025-04-20',
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * Fetch current usage utilization limits from Anthropic's OAuth usage API.
   * Falls back gracefully to null on error/offline/rate limit.
   */
  async fetchUsageLimits(): Promise<ClaudeApiUsageResponse | null> {
    if (Date.now() < this.rateLimitedUntil) {
      const waitSec = Math.round((this.rateLimitedUntil - Date.now()) / 1000);
      this.log(`skip: rate-limit cooldown has ${waitSec}s remaining (using cached data)`);
      this.lastFetchOk = false;
      return this.cachedUsage;
    }

    try {
      const credentials = await this.getValidCredentials();
      if (!credentials) {
        return this.cachedUsage;
      }

      let response = await this.callUsageApi(credentials.claudeAiOauth.accessToken);

      if (response.status === 429) {
        this.rateLimitedUntil = Date.now() + 3 * 60 * 1000;
        this.log('429: Rate limited by Anthropic API, initiating 3m cooldown');
        this.lastFetchOk = false;
        this.saveDiskCache();
        return this.cachedUsage;
      }

      if (response.status === 401) {
        this.log('401: Unauthorized, forcing token refresh and retrying once');
        try {
          const refreshed = await this.refreshAccessToken(credentials);
          response = await this.callUsageApi(refreshed.claudeAiOauth.accessToken);
        } catch (e) {
          this.log(`401 retry: OAuth refresh failed: ${(e as Error).message}`);
          this.lastFetchOk = false;
          this.saveDiskCache();
          return this.cachedUsage;
        }
      }

      if (response.status !== 200) {
        this.log(
          `usage: non-200 status (${response.status}); response: ${response.body.slice(0, 200)}`
        );
        this.lastFetchOk = false;
        this.saveDiskCache();
        return this.cachedUsage;
      }

      const data = JSON.parse(response.body) as ClaudeApiUsageResponse;
      this.cachedUsage = data;
      this.lastFetchOk = true;
      this.log(
        `usage: success! 5h=${data.five_hour?.utilization ?? 'n/a'}%, 7d=${data.seven_day?.utilization ?? 'n/a'}%`
      );
      this.saveDiskCache();
      return data;
    } catch (e) {
      this.log(`usage: error fetching limits: ${(e as Error).message}`);
      this.lastFetchOk = false;
      this.saveDiskCache();
      return this.cachedUsage;
    }
  }
}
