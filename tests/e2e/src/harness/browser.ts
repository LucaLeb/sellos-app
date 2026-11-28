import fs from 'node:fs';
import { chromium, type Browser } from 'playwright-core';

const BROWSER_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

export function resolveBrowserExecutable(): string {
  const override = process.env['E2E_CHROME_PATH'];
  if (override && fs.existsSync(override)) {
    return override;
  }
  for (const candidate of BROWSER_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `No headless Chromium/Chrome/Edge executable found. Checked E2E_CHROME_PATH and: ${BROWSER_CANDIDATES.join(', ')}`,
  );
}

export async function launchBrowser(): Promise<Browser> {
  const executablePath = resolveBrowserExecutable();
  return chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
    timeout: 60000,
  });
}
