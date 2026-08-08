/**
 * Progress bar rendering and formatting utilities.
 *
 * Author: shanedev101
 *
 * Provides helper functions to format costs, format token counts, and render
 * visual Unicode progress bars for both the hover tooltip and the tree view.
 */

/**
 * Render a Unicode progress bar.
 * @param percent Value from 0–100.
 * @param width Number of bar characters (default: 10).
 * @returns A string like `████░░░░░░`
 */
export function renderProgressBar(percent: number, width: number = 10): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const filled = Math.round((clamped / 100) * width);
  const empty = width - filled;
  return '█'.repeat(filled) + '░'.repeat(empty);
}

/**
 * Render a compact progress bar for inline status bar use.
 * Uses thin ▰▱ characters that look good in the status bar.
 * @param percent Value from 0–100.
 * @param width Number of bar characters (default: 8).
 * @returns A string like `▰▰▰▱▱▱▱▱`
 */
export function renderCompactBar(percent: number, width: number = 8): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const filled = Math.round((clamped / 100) * width);
  const empty = width - filled;
  return '▰'.repeat(filled) + '▱'.repeat(empty);
}

/**
 * Format a dollar amount for display.
 * @param amount Dollar amount.
 * @returns Formatted string like `$5.20` or `$0.00`.
 */
export function formatCost(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

/**
 * Format a token count for compact display.
 * @param tokens Number of tokens.
 * @returns Formatted string like `1.2M`, `450K`, or `1,234`.
 */
export function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(0)}K`;
  }
  return tokens.toLocaleString();
}

/**
 * Format a Date to a short time string (HH:MM).
 */
export function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Format a refresh interval in seconds to a human-readable string.
 */
export function formatInterval(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }
  if (seconds < 3600) {
    const mins = Math.floor(seconds / 60);
    return `${mins}m`;
  }
  const hours = Math.floor(seconds / 3600);
  return `${hours}h`;
}
