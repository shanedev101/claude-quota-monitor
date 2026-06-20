/**
 * Global Constants
 *
 * Author: shanedev101
 *
 * This file contains all hardcoded API endpoints and URLs used throughout the extension
 * to ensure easy maintainability and centralized configuration.
 */

export const ANTHROPIC_API_URLS = {
  /** OAuth token refresh endpoint used by Claude Code */
  OAUTH_TOKEN_REFRESH: 'https://console.anthropic.com/v1/oauth/token',

  /** Official Claude Code usage statistics endpoint */
  OAUTH_USAGE: 'https://api.anthropic.com/api/oauth/usage',
};
