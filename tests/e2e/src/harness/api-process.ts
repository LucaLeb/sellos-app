import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { buildApiEnv, REPO_ROOT } from './env.js';
import { httpRequest } from './http.js';
import { allocatePort } from './ports.js';

const execFileAsync = promisify(execFile);

export function resolveApiEntrypoint(): string {
  const apiDir = path.join(REPO_ROOT, 'apps', 'api');
  const pkgPath = path.join(apiDir, 'package.json');
  const candidates: string[] = [];

  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        main?: string;
      };
      if (pkg.main) {
        candidates.push(path.resolve(apiDir, pkg.main));
      }
    } catch {
      // Ignore malformed package.json
    }
  }

  candidates.push(
    path.join(apiDir, 'dist', 'main.js'),
    path.join(apiDir, 'dist', 'src', 'main.js'),
  );

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Built @loyalty/api entrypoint not found. Checked: ${candidates.join(', ')}. Run "npm run build --workspace=@loyalty/api" first.`,
  );
}

export interface ApiProcessHandle {
  port: number;
  baseUrl: string;
  pid: number | undefined;
  getLogs(): string[];
  getOutput(): string;
  getLogCursor(): number;
  extractOtpCodeForPhone(phone: string, sinceCursor?: number): string;
  waitForExit(timeoutMs?: number): Promise<{
    code: number | null;
    signal: NodeJS.Signals | null;
    output: string;
  }>;
  stop(): Promise<void>;
}

export interface StartApiOptions {
  port?: number;
  envOverrides?: Record<string, string | undefined>;
  startupTimeoutMs?: number;
  expectCrash?: boolean;
}

const MAX_LOG_LINES = 2500;
const ANSI_ESCAPE_RE = /\x1b\[[0-9;]*m/g;
const NEST_LOGGER_HEADER_RE =
  /^\[Nest\]\s+\d+\s+-\s+(?:\d{1,4}[\/\-]\d{1,2}[\/\-]\d{2,4}[T,\s]+\d{1,2}:\d{2}:\d{2}(?:\.\d+)?(?:\s*[APap][Mm])?Z?\s*|[^A-Z\r\n]+(?=[A-Z]))/;
const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const ISO_OR_CLOCK_TS_RE =
  /\bT?\d{1,2}:\d{2}:\d{2}(?:\.\d+)?Z?\b|\b\d{4}-\d{2}-\d{2}[T ]\d{1,2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g;
const IPV4_PORT_RE = /\b\d{1,3}(?:\.\d{1,3}){3}(?::\d{1,5})?\b/g;
const PORT_KV_RE = /\b(?:localhost:\d{2,5}|port\s*[:=]\s*\d{2,5})\b/gi;
const OTP_KEYWORD_RE =
  /(?:code|otp|codigo|código)(?!Provider)(?!\/(?:request|verify))[^0-9]{0,16}(\d{4,8})\b/i;

function sanitizeLineBase(line: string): string {
  return line
    .replace(ANSI_ESCAPE_RE, '')
    .replace(NEST_LOGGER_HEADER_RE, '')
    .replace(UUID_RE, '')
    .replace(ISO_OR_CLOCK_TS_RE, '')
    .replace(IPV4_PORT_RE, '')
    .replace(PORT_KV_RE, '');
}

function stripPhoneOccurrences(
  text: string,
  phone: string,
  digitsOnlyPhone: string,
): string {
  let out = text.replaceAll(phone, ' ');
  if (digitsOnlyPhone.length >= 6) {
    out = out.replaceAll(digitsOnlyPhone, ' ');
  }
  return out
    .replace(/\+\d{8,15}/g, ' ')
    .replace(/\*+\d{2,6}\b/g, ' ');
}

function hasOtherPhone(
  line: string,
  phone: string,
  digitsOnlyPhone: string,
): boolean {
  const matches = line.match(/\+\d{8,15}/g);
  if (!matches) return false;
  return matches.some(
    (m) => m !== phone && m.replace(/\D/g, '') !== digitsOnlyPhone,
  );
}

export function extractOtpCodeFromLogs(
  lines: string[],
  phone: string,
): string {
  const digitsOnlyPhone = phone.replace(/\D/g, '');
  const tailDigits = digitsOnlyPhone.slice(-4);
  const cleaned = lines.map(sanitizeLineBase);

  const matchesExactPhone = (line: string): boolean =>
    line.includes(phone) ||
    (digitsOnlyPhone.length >= 8 && line.includes(digitsOnlyPhone));

  const matchesTailDigits = (line: string): boolean =>
    tailDigits.length === 4 && line.includes(tailDigits);

  const searchWindow = (
    anchorIdx: number,
    pattern: RegExp,
  ): string | null => {
    const offsets = [0, 1, 2, 3, -1, -2, -3];
    for (const offset of offsets) {
      const idx = anchorIdx + offset;
      if (idx < 0 || idx >= cleaned.length) continue;
      const candidateLine = cleaned[idx] ?? '';
      if (
        offset !== 0 &&
        hasOtherPhone(candidateLine, phone, digitsOnlyPhone)
      ) {
        continue;
      }
      const sanitized = stripPhoneOccurrences(
        candidateLine,
        phone,
        digitsOnlyPhone,
      );
      const match = sanitized.match(pattern);
      if (match?.[1]) {
        return match[1];
      }
    }
    return null;
  };

  // Pass 1: Keyword-labeled OTP (exact phone preferred over tailDigits), scanning newest -> oldest
  for (let i = cleaned.length - 1; i >= 0; i--) {
    if (matchesExactPhone(cleaned[i] ?? '')) {
      const found = searchWindow(i, OTP_KEYWORD_RE);
      if (found) return found;
    }
  }
  for (let i = cleaned.length - 1; i >= 0; i--) {
    if (matchesTailDigits(cleaned[i] ?? '')) {
      const found = searchWindow(i, OTP_KEYWORD_RE);
      if (found) return found;
    }
  }

  // Pass 2: Unlabeled 6-digit OTP fallback (exact phone preferred over tailDigits)
  for (let i = cleaned.length - 1; i >= 0; i--) {
    if (matchesExactPhone(cleaned[i] ?? '')) {
      const found = searchWindow(i, /\b(\d{6})\b/);
      if (found) return found;
    }
  }
  for (let i = cleaned.length - 1; i >= 0; i--) {
    if (matchesTailDigits(cleaned[i] ?? '')) {
      const found = searchWindow(i, /\b(\d{6})\b/);
      if (found) return found;
    }
  }

  // Pass 3: Unlabeled 4-8 digit fallback (exact phone preferred over tailDigits)
  for (let i = cleaned.length - 1; i >= 0; i--) {
    if (matchesExactPhone(cleaned[i] ?? '')) {
      const found = searchWindow(i, /\b(\d{4,8})\b/);
      if (found) return found;
    }
  }
  for (let i = cleaned.length - 1; i >= 0; i--) {
    if (matchesTailDigits(cleaned[i] ?? '')) {
      const found = searchWindow(i, /\b(\d{4,8})\b/);
      if (found) return found;
    }
  }

  throw new Error(
    `Could not capture MockOtpProvider OTP code for phone ${phone} from API process stdout/stderr`,
  );
}

export async function killProcessTree(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  try {
    child.kill('SIGTERM');
  } catch {
    // Ignore
  }

  const exitedGracefully = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 2000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });

  if (!exitedGracefully && child.pid !== undefined) {
    if (process.platform === 'win32') {
      try {
        await execFileAsync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
      } catch {
        // Process may already have exited
      }
    } else {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore
      }
    }
  }
}

export async function startApiProcess(
  options: StartApiOptions = {},
): Promise<ApiProcessHandle> {
  const entrypoint = resolveApiEntrypoint();
  const port = options.port ?? (await allocatePort('127.0.0.1'));
  const apiDir = path.join(REPO_ROOT, 'apps', 'api');
  const env = buildApiEnv({
    API_PORT: String(port),
    ...options.envOverrides,
  });

  const logs: string[] = [];
  let totalLines = 0;
  const pushChunk = (chunk: Buffer | string) => {
    const text = chunk.toString();
    for (const line of text.split(/\r?\n/)) {
      if (line.length > 0) {
        logs.push(line);
        totalLines += 1;
        if (logs.length > MAX_LOG_LINES) {
          logs.shift();
        }
      }
    }
  };

  const child = spawn(process.execPath, [entrypoint], {
    cwd: apiDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  child.stdout?.on('data', pushChunk);
  child.stderr?.on('data', pushChunk);

  const exitPromise = new Promise<{
    code: number | null;
    signal: NodeJS.Signals | null;
  }>((resolve) => {
    let settled = false;
    const settle = (
      code: number | null,
      signal: NodeJS.Signals | null,
    ): void => {
      if (settled) return;
      settled = true;
      resolve({ code, signal });
    };
    child.once('exit', (code, signal) => settle(code, signal));
    child.once('error', (error) => {
      pushChunk(`[spawn error] ${error.message}`);
      settle(null, null);
    });
  });

  const baseUrl = `http://127.0.0.1:${port}`;

  const handle: ApiProcessHandle = {
    port,
    baseUrl,
    pid: child.pid,
    getLogs: () => [...logs],
    getOutput: () => logs.join('\n'),
    getLogCursor: () => totalLines,
    extractOtpCodeForPhone: (phone: string, sinceCursor = 0): string => {
      const droppedLines = totalLines - logs.length;
      const slice = logs.slice(Math.max(0, sinceCursor - droppedLines));
      return extractOtpCodeFromLogs(slice, phone);
    },
    waitForExit: async (timeoutMs = 15000) => {
      const result = await Promise.race([
        exitPromise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
      ]);
      if (!result) {
        const tail = logs.slice(-30).join('\n');
        await killProcessTree(child);
        throw new Error(
          `Expected API process to exit within ${timeoutMs}ms, but it stayed alive. Output tail:\n${tail}`,
        );
      }
      return { ...result, output: logs.join('\n') };
    },
    stop: async () => {
      await killProcessTree(child);
    },
  };

  if (options.expectCrash) {
    return handle;
  }

  const timeoutMs = options.startupTimeoutMs ?? 60000;
  const deadline = Date.now() + timeoutMs;
  const exitState: {
    exited: boolean;
    info: { code: number | null; signal: NodeJS.Signals | null } | null;
  } = { exited: false, info: null };

  void exitPromise.then((info) => {
    exitState.exited = true;
    exitState.info = info;
  });

  while (Date.now() < deadline) {
    if (exitState.exited) {
      throw new Error(
        `API process exited prematurely during startup (code=${exitState.info?.code}, signal=${exitState.info?.signal}). Output:\n${logs.slice(-30).join('\n')}`,
      );
    }
    try {
      const res = await httpRequest(`${baseUrl}/api/v1/health/live`, {
        timeoutMs: 1500,
      });
      if (res.status === 200) {
        return handle;
      }
    } catch {
      // Server not listening yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  await handle.stop();
  throw new Error(
    `API process did not become live at ${baseUrl}/api/v1/health/live within ${timeoutMs}ms. Output:\n${logs.slice(-30).join('\n')}`,
  );
}
