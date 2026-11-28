'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');

function loadRootEnvIfNeeded(env, cwd) {
  const skipDotenv = (env.SKIP_DOTENV || '').replace(/\r/g, '').trim();
  if (skipDotenv === 'true' || env.DATABASE_URL) {
    return env;
  }

  const nextEnv = { ...env };
  const candidates = [
    path.resolve(cwd, '.env'),
    path.resolve(cwd, '..', '..', '.env'),
    path.resolve(__dirname, '..', '..', '..', '.env'),
  ];

  for (const candidatePath of candidates) {
    if (!fs.existsSync(candidatePath)) {
      continue;
    }
    const rawContent = fs.readFileSync(candidatePath, 'utf8');
    const parsed = parseEnv(rawContent);
    for (const [key, value] of Object.entries(parsed)) {
      if (nextEnv[key] === undefined && value !== undefined) {
        nextEnv[key] = value;
      }
    }
    break;
  }

  return nextEnv;
}

const prismaPkgPath = require.resolve('prisma/package.json');
const prismaPkg = JSON.parse(fs.readFileSync(prismaPkgPath, 'utf8'));
const binRelative =
  typeof prismaPkg.bin === 'string' ? prismaPkg.bin : prismaPkg.bin.prisma;
const prismaBinPath = path.resolve(path.dirname(prismaPkgPath), binRelative);

const args = process.argv.slice(2);
const childEnv = loadRootEnvIfNeeded(process.env, process.cwd());

const result = spawnSync(process.execPath, [prismaBinPath, ...args], {
  stdio: 'inherit',
  env: childEnv,
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
