/**
 * Tooltip generator for the Claude Quota Monitor status bar item.
 *
 * Author: shanedev101
 *
 * Produces a rich Markdown hover tooltip displaying current Session (5hr) and
 * Weekly (7 day) rolling window usages, progress bars, and countdowns.
 */

import * as vscode from 'vscode';
import { UsageInfo } from '../core/models/usage.js';
import { QuotaMonitorConfig } from '../core/models/config.js';
import {
  renderCompactBar,
  formatTokens,
  formatTime,
  formatInterval,
} from '../core/utils/formatting.js';

/**
 * Build the hover tooltip content as a MarkdownString.
 */
export function buildTooltip(usage: UsageInfo, config: QuotaMonitorConfig): vscode.MarkdownString {
  const md = new vscode.MarkdownString();
  md.isTrusted = true;
  md.supportThemeIcons = true;

  md.supportThemeIcons = true;

  // Header
  md.appendMarkdown('### $(robot) Claude Quota Monitor\n\n');

  // Active Model
  if (usage.activeModel) {
    md.appendMarkdown(`$(sparkle) Active Model: **Claude ${usage.activeModel}**\n\n`);
  }

  md.appendMarkdown('---\n\n');

  function formatSessionReset(ms?: number): string {
    if (ms === undefined || ms <= 0) {
      return '--';
    }
    const minutes = Math.ceil(ms / (60 * 1000));
    if (minutes < 60) {
      return `${minutes}m`;
    }
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }

  function formatWeeklyReset(ms?: number): string {
    if (ms === undefined || ms <= 0) {
      return '--';
    }
    const minutes = Math.ceil(ms / (60 * 1000));
    const totalHours = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (totalHours < 24) {
      return m > 0 ? `${totalHours}h ${m}m` : `${totalHours}h`;
    }
    const d = Math.floor(totalHours / 24);
    const h = totalHours % 24;

    const parts: string[] = [`${d}d`];
    if (h > 0) {
      parts.push(`${h}h`);
    }
    if (m > 0) {
      parts.push(`${m}m`);
    }
    return parts.join(' ');
  }

  // Session (5hr) block
  md.appendMarkdown('**$(dashboard) Session (5hr)**\n\n');
  const sPct = usage.sessionPercent !== null ? usage.sessionPercent : 0;
  const sPctStr = usage.sessionPercent !== null ? `${usage.sessionPercent}%` : '?%';
  const sBar = renderCompactBar(sPct, 10);
  md.appendMarkdown(`\`${sBar}\` **${sPctStr}**\n\n`);
  md.appendMarkdown(`• Consumption: **${formatTokens(usage.sessionTokens)} tokens**\n`);
  md.appendMarkdown(`• Resets in: $(watch) **${formatSessionReset(usage.sessionResetMs)}**\n\n`);

  // Weekly (7 day) block
  md.appendMarkdown('---\n\n');
  md.appendMarkdown('**$(calendar) Weekly (7 day)**\n\n');
  const wPct = usage.weeklyPercent !== null ? usage.weeklyPercent : 0;
  const wPctStr = usage.weeklyPercent !== null ? `${usage.weeklyPercent}%` : '?%';
  const wBar = renderCompactBar(wPct, 10);
  md.appendMarkdown(`\`${wBar}\` **${wPctStr}**\n\n`);
  md.appendMarkdown(`• Consumption: **${formatTokens(usage.weeklyTokens)} tokens**\n`);
  md.appendMarkdown(`• Resets in: $(watch) **${formatWeeklyReset(usage.weeklyResetMs)}**\n\n`);

  // ─── Model breakdown (session) ──
  if (usage.sessionModels.length > 0) {
    md.appendMarkdown('---\n\n');
    md.appendMarkdown('**$(graph) Session Model breakdown**\n\n');
    for (const m of usage.sessionModels) {
      const shortName = m.model.replace(/^claude-/, '').replace(/-\d{8}$/, '');
      md.appendMarkdown(`- \`${shortName}\`: **${formatTokens(m.outputTokens)}** output tokens\n`);
    }
    md.appendMarkdown('\n');
  }

  // ─── Metadata ─────────────────
  md.appendMarkdown('---\n\n');
  md.appendMarkdown(
    `Source: \`OAuth API\` · Refresh: \`${formatInterval(config.refreshInterval)}\` · Last: \`${formatTime(usage.updatedAt)}\`\n\n`
  );
  md.appendMarkdown(
    '$(refresh) [Refresh](command:claudeQuotaMonitor.refresh) · $(output) [View API Logs](command:claudeQuotaMonitor.showOutputChannel)'
  );

  return md;
}
