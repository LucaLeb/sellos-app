import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { killProcessTree } from './api-process.js';
import { REPO_ROOT } from './env.js';
import { httpRequest } from './http.js';
import { allocatePort } from './ports.js';

export interface WebDistInspection {
  distDir: string;
  indexHtmlPath: string;
  manifestPath: string;
  swPath: string;
  assetFiles: string[];
}

export function getWebDistDir(): string {
  return path.join(REPO_ROOT, 'apps', 'web', 'dist');
}

export function inspectWebDist(): WebDistInspection {
  const distDir = getWebDistDir();
  const indexHtmlPath = path.join(distDir, 'index.html');
  const manifestPath = path.join(distDir, 'manifest.webmanifest');
  const swPath = path.join(distDir, 'sw.js');

  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error(
      `Built @loyalty/web index.html not found at ${indexHtmlPath}. Run "npm run build --workspace=@loyalty/web" first.`,
    );
  }

  const assetFiles: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        assetFiles.push(full);
      }
    }
  };
  walk(distDir);

  return {
    distDir,
    indexHtmlPath,
    manifestPath,
    swPath,
    assetFiles,
  };
}

function resolveViteCliPath(): string {
  const candidates = [
    path.join(REPO_ROOT, 'apps', 'web', 'node_modules', 'vite', 'bin', 'vite.js'),
    path.join(REPO_ROOT, 'node_modules', 'vite', 'bin', 'vite.js'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `Vite CLI binary not found. Checked: ${candidates.join(', ')}`,
  );
}

export interface WebProcessHandle {
  port: number;
  baseUrl: string;
  stop(): Promise<void>;
}

export async function startWebPreview(
  requestedPort?: number,
  startupTimeoutMs = 45000,
  apiProxyTarget?: string,
): Promise<WebProcessHandle> {
  inspectWebDist();
  const viteCli = resolveViteCliPath();
  const port = requestedPort ?? (await allocatePort('127.0.0.1'));
  const webDir = path.join(REPO_ROOT, 'apps', 'web');
  const env = apiProxyTarget
    ? { ...process.env, VITE_API_PROXY_TARGET: apiProxyTarget }
    : undefined;

  const logs: string[] = [];
  const child = spawn(
    process.execPath,
    [viteCli, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: webDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      ...(env ? { env } : {}),
    },
  );

  const push = (chunk: Buffer | string) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line.length > 0) logs.push(line);
    }
  };
  child.stdout?.on('data', push);
  child.stderr?.on('data', push);

  let exited = false;
  child.once('exit', () => {
    exited = true;
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + startupTimeoutMs;

  while (Date.now() < deadline) {
    if (exited) {
      throw new Error(
        `Vite preview exited prematurely. Output:\n${logs.join('\n')}`,
      );
    }
    try {
      const res = await httpRequest(baseUrl, { timeoutMs: 1500 });
      if (res.status === 200) {
        return {
          port,
          baseUrl,
          stop: async () => {
            await killProcessTree(child);
          },
        };
      }
    } catch {
      // Wait for vite preview
    }
    await new Promise((r) => setTimeout(r, 200));
  }

  await killProcessTree(child);
  throw new Error(
    `Vite preview did not listen on ${baseUrl} within ${startupTimeoutMs}ms. Output:\n${logs.join('\n')}`,
  );
}
