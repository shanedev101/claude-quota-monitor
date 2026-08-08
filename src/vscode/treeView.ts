/**
 * Sidebar Tree View for Claude Quota Monitor.
 *
 * Author: shanedev101
 *
 * Displays usage data as a tree in the Activity Bar sidebar:
 *   📊 Session (5hr) Usage
 *     💰 Cost: $5.20
 *     🔤 Tokens: 1.2M
 *     🤖 sonnet-4-6: 800K
 *     🤖 haiku-4-5: 400K
 *   📊 Weekly (7 day) Usage
 *     💰 Cost: $18.40
 *     🔤 Tokens: 4.5M
 *   ⏱ Last updated: 16:05
 */

import * as vscode from 'vscode';
import { UsageInfo } from '../core/models/usage.js';
import { QuotaMonitorConfig } from '../core/models/config.js';
import { formatTokens, formatTime, renderProgressBar } from '../core/utils/formatting.js';

type TreeItemType = 'header' | 'stat' | 'model' | 'separator' | 'action';

/** A single item in the usage tree. */
class UsageTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly itemType: TreeItemType,
    collapsibleState: vscode.TreeItemCollapsibleState = vscode.TreeItemCollapsibleState.None,
    public children: UsageTreeItem[] = []
  ) {
    super(label, collapsibleState);
    this.contextValue = itemType;

    switch (itemType) {
      case 'header':
        this.iconPath = new vscode.ThemeIcon('graph');
        break;
      case 'stat':
        this.iconPath = new vscode.ThemeIcon('info');
        break;
      case 'model':
        this.iconPath = new vscode.ThemeIcon('hubot');
        break;
      case 'action':
        this.iconPath = new vscode.ThemeIcon('refresh');
        break;
      case 'separator':
        this.iconPath = new vscode.ThemeIcon('dash');
        break;
    }
  }
}

/** Tree data provider for the Claude Quota Monitor sidebar. */
export class UsageTreeProvider implements vscode.TreeDataProvider<UsageTreeItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<UsageTreeItem | undefined | null>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private usage: UsageInfo | null = null;
  private config: QuotaMonitorConfig | null = null;

  /** Update the tree with new data. */
  update(usage: UsageInfo, config: QuotaMonitorConfig): void {
    this.usage = usage;
    this.config = config;
    this._onDidChangeTreeData.fire(undefined);
  }

  getTreeItem(element: UsageTreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: UsageTreeItem): UsageTreeItem[] {
    if (element) {
      return element.children;
    }
    return this.buildRootItems();
  }

  private buildRootItems(): UsageTreeItem[] {
    if (!this.usage || !this.config) {
      return [
        new UsageTreeItem('Loading...', 'stat'),
        new UsageTreeItem('$(refresh) Refresh', 'action'),
      ];
    }

    const items: UsageTreeItem[] = [];
    const usage = this.usage;
    // ─── Session Usage ────────────
    const sessionChildren: UsageTreeItem[] = [];

    const sPct = usage.sessionPercent !== null ? usage.sessionPercent : 0;
    const sPctStr = usage.sessionPercent !== null ? `${usage.sessionPercent}%` : '?%';
    const sBar = renderProgressBar(sPct, 10);
    sessionChildren.push(new UsageTreeItem(`${sBar} ${sPctStr}`, 'stat'));
    sessionChildren.push(new UsageTreeItem(`Tokens: ${formatTokens(usage.sessionTokens)}`, 'stat'));

    // Per-model breakdown
    if (usage.sessionModels.length > 0) {
      for (const m of usage.sessionModels) {
        const name = m.model.replace(/^claude-/, '').replace(/-\d{8}$/, '');
        sessionChildren.push(
          new UsageTreeItem(`${name}: ${formatTokens(m.outputTokens)} out`, 'model')
        );
      }
    }

    const sessionLabel = `Session (5hr) - ${sPctStr}`;
    items.push(
      new UsageTreeItem(
        sessionLabel,
        'header',
        vscode.TreeItemCollapsibleState.Expanded,
        sessionChildren
      )
    );

    // ─── Weekly Usage ───────────
    const weeklyChildren: UsageTreeItem[] = [];

    const wPct = usage.weeklyPercent !== null ? usage.weeklyPercent : 0;
    const wPctStr = usage.weeklyPercent !== null ? `${usage.weeklyPercent}%` : '?%';
    const wBar = renderProgressBar(wPct, 10);
    weeklyChildren.push(new UsageTreeItem(`${wBar} ${wPctStr}`, 'stat'));
    weeklyChildren.push(new UsageTreeItem(`Tokens: ${formatTokens(usage.weeklyTokens)}`, 'stat'));

    const weeklyLabel = `Weekly - ${wPctStr}`;
    items.push(
      new UsageTreeItem(
        weeklyLabel,
        'header',
        vscode.TreeItemCollapsibleState.Collapsed,
        weeklyChildren
      )
    );

    // ─── Metadata ───────────────
    const refreshItem = new UsageTreeItem(`Last: ${formatTime(usage.updatedAt)}`, 'stat');
    refreshItem.tooltip = 'Click Refresh to update';
    items.push(refreshItem);

    // ─── Actions ────────────────
    const refreshAction = new UsageTreeItem('Refresh', 'action');
    refreshAction.command = {
      command: 'claudeQuotaMonitor.refresh',
      title: 'Refresh Usage',
    };
    items.push(refreshAction);

    const dashboardAction = new UsageTreeItem('Open Dashboard', 'action');
    dashboardAction.iconPath = new vscode.ThemeIcon('dashboard');
    dashboardAction.command = {
      command: 'claudeQuotaMonitor.openDashboard',
      title: 'Open Dashboard',
    };
    items.push(dashboardAction);

    return items;
  }
}
