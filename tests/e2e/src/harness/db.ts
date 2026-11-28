import crypto from 'node:crypto';
import argon2 from 'argon2';
import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
import { loadRootEnv } from './env.js';

export type SqlParam = string | number | boolean | Date | null;

export interface DbColumnInfo {
  name: string;
  nullable: boolean;
  columnDefault: string | null;
  columnType: string;
  extra: string;
}

export interface RunTracker {
  runId: string;
  startedAt: Date;
  userIds: Set<string>;
  tenantIds: Set<string>;
  phones: Set<string>;
  slugs: Set<string>;
  sessionIds: Set<string>;
  otpIds: Set<string>;
  consentIds: Set<string>;
  auditIds: Set<string>;
}

export function createRunTracker(prefix = 'e2e'): RunTracker {
  const rand = crypto.randomBytes(4).toString('hex');
  return {
    runId: `${prefix}_${Date.now()}_${rand}`,
    startedAt: new Date(Date.now() - 2000),
    userIds: new Set<string>(),
    tenantIds: new Set<string>(),
    phones: new Set<string>(),
    slugs: new Set<string>(),
    sessionIds: new Set<string>(),
    otpIds: new Set<string>(),
    consentIds: new Set<string>(),
    auditIds: new Set<string>(),
  };
}

let phoneCounter = 0;

export function nextTestPhone(tracker?: RunTracker): string {
  phoneCounter = (phoneCounter + 1) % 9000;
  const suffix = String(1000 + phoneCounter).padStart(4, '0');
  const timePart = String(Date.now()).slice(-5);
  // Valid E.164 Argentine mobile: +549297 + 5 digits + 4 digits = 15 chars (+ and 14 digits)
  const phone = `+549297${timePart}${suffix}`;
  if (tracker) {
    tracker.phones.add(phone);
  }
  return phone;
}

export function nextTestSlug(tracker: RunTracker, label = 'tenant'): string {
  const rand = crypto.randomBytes(3).toString('hex');
  const slug = `${label}-${tracker.runId}-${rand}`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  tracker.slugs.add(slug);
  return slug;
}

let sharedPool: Pool | null = null;
const columnCache = new Map<string, Map<string, DbColumnInfo>>();

function getDbConfigFromEnv(): mysql.PoolOptions {
  const env = loadRootEnv();
  const dbUrl = env['DATABASE_URL'];
  if (dbUrl && dbUrl.trim().length > 0) {
    const parsed = new URL(dbUrl);
    return {
      host: parsed.hostname || 'localhost',
      port: parsed.port ? Number(parsed.port) : 3306,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, '') || 'sellos_app',
      waitForConnections: true,
      connectionLimit: 5,
      timezone: 'Z',
    };
  }
  return {
    host: env['DB_HOST'] || 'localhost',
    port: Number(env['DB_PORT'] || '3306'),
    user: env['DB_USER'] || 'root',
    password: env['DB_PASSWORD'] || '',
    database: env['DB_NAME'] || 'sellos_app',
    waitForConnections: true,
    connectionLimit: 5,
    timezone: 'Z',
  };
}

export function getDbPool(): Pool {
  if (!sharedPool) {
    sharedPool = mysql.createPool(getDbConfigFromEnv());
  }
  return sharedPool;
}

export async function closeDbPool(): Promise<void> {
  if (sharedPool) {
    const pool = sharedPool;
    sharedPool = null;
    columnCache.clear();
    await pool.end();
  }
}

export async function pingDatabase(): Promise<boolean> {
  try {
    const pool = getDbPool();
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function getDatabaseTables(): Promise<string[]> {
  const pool = getDbPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT TABLE_NAME AS tableName
     FROM INFORMATION_SCHEMA.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
     ORDER BY TABLE_NAME`,
  );
  return rows.map((r) => String(r['tableName']));
}

export async function getTableColumnMap(
  tableName: string,
): Promise<Map<string, DbColumnInfo>> {
  const cached = columnCache.get(tableName);
  if (cached) {
    return cached;
  }
  const pool = getDbPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT COLUMN_NAME AS colName,
            IS_NULLABLE AS isNullable,
            COLUMN_DEFAULT AS colDefault,
            COLUMN_TYPE AS colType,
            EXTRA AS extra
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
     ORDER BY ORDINAL_POSITION`,
    [tableName],
  );
  if (rows.length === 0) {
    throw new Error(`Table '${tableName}' does not exist in database sellos_app`);
  }
  const map = new Map<string, DbColumnInfo>();
  for (const r of rows) {
    const name = String(r['colName']);
    map.set(name, {
      name,
      nullable: String(r['isNullable']) === 'YES',
      columnDefault: r['colDefault'] === null ? null : String(r['colDefault']),
      columnType: String(r['colType']),
      extra: String(r['extra'] ?? ''),
    });
  }
  columnCache.set(tableName, map);
  return map;
}

export async function resolveCol(
  tableName: string,
  candidates: string[],
): Promise<string> {
  const map = await getTableColumnMap(tableName);
  for (const c of candidates) {
    if (map.has(c)) {
      return c;
    }
  }
  // Case-insensitive fallback
  const lowerCandidates = candidates.map((c) => c.toLowerCase());
  for (const existing of map.keys()) {
    if (lowerCandidates.includes(existing.toLowerCase())) {
      return existing;
    }
  }
  throw new Error(
    `None of columns [${candidates.join(', ')}] exist on table '${tableName}'. Available: [${Array.from(map.keys()).join(', ')}]`,
  );
}

export async function hasCol(
  tableName: string,
  candidates: string[],
): Promise<string | null> {
  try {
    return await resolveCol(tableName, candidates);
  } catch {
    return null;
  }
}

export async function hashPasswordArgon2id(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id });
}

export async function hashOtpCodeSha256(code: string): Promise<string> {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export interface SeedUserInput {
  id?: string;
  phone?: string | null;
  email?: string | null;
  password?: string | null;
  fullName?: string | null;
  isPlatformAdmin?: boolean;
  status?: string;
}

export interface SeededUser {
  id: string;
  phone: string | null;
  email: string | null;
  passwordHash: string | null;
  fullName: string | null;
  isPlatformAdmin: boolean;
  status: string;
}

export async function seedUser(
  tracker: RunTracker,
  input: SeedUserInput = {},
): Promise<SeededUser> {
  const pool = getDbPool();
  const cols = await getTableColumnMap('users');
  const id = input.id ?? crypto.randomUUID();
  const phone =
    input.phone !== undefined ? input.phone : nextTestPhone(tracker);
  const email = input.email !== undefined ? input.email : null;
  const passwordHash = input.password
    ? await hashPasswordArgon2id(input.password)
    : null;
  const fullName =
    input.fullName !== undefined ? input.fullName : `Test User ${id.slice(0, 8)}`;
  const isPlatformAdmin = input.isPlatformAdmin ?? false;
  const status = input.status ?? 'ACTIVE';
  const now = new Date();

  const colId = await resolveCol('users', ['id']);
  const colPhone = await resolveCol('users', ['phone']);
  const colEmail = await resolveCol('users', ['email']);
  const colPwd = await resolveCol('users', ['password_hash', 'passwordHash']);
  const colName = await resolveCol('users', ['full_name', 'fullName']);
  const colAdmin = await resolveCol('users', [
    'is_platform_admin',
    'isPlatformAdmin',
  ]);
  const colStatus = await resolveCol('users', ['status']);
  const colCreated = await hasCol('users', ['created_at', 'createdAt']);
  const colUpdated = await hasCol('users', ['updated_at', 'updatedAt']);

  const insertCols = [
    colId,
    colPhone,
    colEmail,
    colPwd,
    colName,
    colAdmin,
    colStatus,
  ];
  const insertVals: SqlParam[] = [
    id,
    phone,
    email,
    passwordHash,
    fullName,
    isPlatformAdmin ? 1 : 0,
    status,
  ];

  if (colCreated && !cols.get(colCreated)?.columnDefault) {
    insertCols.push(colCreated);
    insertVals.push(now);
  }
  if (colUpdated && !cols.get(colUpdated)?.columnDefault) {
    insertCols.push(colUpdated);
    insertVals.push(now);
  }

  const placeholders = insertCols.map(() => '?').join(', ');
  const sql = `INSERT INTO users (${insertCols.map((c) => `\`${c}\``).join(', ')}) VALUES (${placeholders})`;
  await pool.execute(sql, insertVals);

  tracker.userIds.add(id);
  if (phone) tracker.phones.add(phone);

  return {
    id,
    phone,
    email,
    passwordHash,
    fullName,
    isPlatformAdmin,
    status,
  };
}

export interface SeedTenantInput {
  id?: string;
  name?: string;
  slug?: string;
  status?: string;
}

export interface SeededTenant {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export async function seedTenant(
  tracker: RunTracker,
  input: SeedTenantInput = {},
): Promise<SeededTenant> {
  const pool = getDbPool();
  const cols = await getTableColumnMap('tenants');
  const id = input.id ?? crypto.randomUUID();
  const slug = input.slug ?? nextTestSlug(tracker, 'comercio');
  const name = input.name ?? `Comercio ${slug.slice(0, 20)}`;
  const status = input.status ?? 'ACTIVE';
  const now = new Date();

  const colId = await resolveCol('tenants', ['id']);
  const colName = await resolveCol('tenants', ['name']);
  const colSlug = await resolveCol('tenants', ['slug']);
  const colStatus = await resolveCol('tenants', ['status']);
  const colCreated = await hasCol('tenants', ['created_at', 'createdAt']);
  const colUpdated = await hasCol('tenants', ['updated_at', 'updatedAt']);

  const insertCols = [colId, colName, colSlug, colStatus];
  const insertVals: SqlParam[] = [id, name, slug, status];

  if (colCreated && !cols.get(colCreated)?.columnDefault) {
    insertCols.push(colCreated);
    insertVals.push(now);
  }
  if (colUpdated && !cols.get(colUpdated)?.columnDefault) {
    insertCols.push(colUpdated);
    insertVals.push(now);
  }

  const placeholders = insertCols.map(() => '?').join(', ');
  await pool.execute(
    `INSERT INTO tenants (${insertCols.map((c) => `\`${c}\``).join(', ')}) VALUES (${placeholders})`,
    insertVals,
  );

  tracker.tenantIds.add(id);
  tracker.slugs.add(slug);

  return { id, name, slug, status };
}

export async function seedTenantMember(
  _tracker: RunTracker,
  input: {
    id?: string;
    tenantId: string;
    userId: string;
    role: 'OWNER' | 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | string;
    status?: string;
  },
): Promise<string> {
  const pool = getDbPool();
  const cols = await getTableColumnMap('tenant_members');
  const id = input.id ?? crypto.randomUUID();
  const status = input.status ?? 'ACTIVE';
  const now = new Date();

  const colId = await resolveCol('tenant_members', ['id']);
  const colTenantId = await resolveCol('tenant_members', [
    'tenant_id',
    'tenantId',
  ]);
  const colUserId = await resolveCol('tenant_members', ['user_id', 'userId']);
  const colRole = await resolveCol('tenant_members', ['role']);
  const colStatus = await resolveCol('tenant_members', ['status']);
  const colCreated = await hasCol('tenant_members', [
    'created_at',
    'createdAt',
  ]);
  const colUpdated = await hasCol('tenant_members', [
    'updated_at',
    'updatedAt',
  ]);

  const insertCols = [colId, colTenantId, colUserId, colRole, colStatus];
  const insertVals: SqlParam[] = [
    id,
    input.tenantId,
    input.userId,
    input.role,
    status,
  ];

  if (colCreated && !cols.get(colCreated)?.columnDefault) {
    insertCols.push(colCreated);
    insertVals.push(now);
  }
  if (colUpdated && !cols.get(colUpdated)?.columnDefault) {
    insertCols.push(colUpdated);
    insertVals.push(now);
  }

  const placeholders = insertCols.map(() => '?').join(', ');
  await pool.execute(
    `INSERT INTO tenant_members (${insertCols.map((c) => `\`${c}\``).join(', ')}) VALUES (${placeholders})`,
    insertVals,
  );

  return id;
}

export async function seedUserSession(
  tracker: RunTracker,
  input: {
    id?: string;
    userId: string;
    tokenHash: string;
    tokenFamilyId?: string;
    expiresAt?: Date;
    revokedAt?: Date | null;
    replacedBySessionId?: string | null;
  },
): Promise<string> {
  const pool = getDbPool();
  const cols = await getTableColumnMap('user_sessions');
  const id = input.id ?? crypto.randomUUID();
  const familyId = input.tokenFamilyId ?? crypto.randomUUID();
  const expiresAt =
    input.expiresAt ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const now = new Date();

  const colId = await resolveCol('user_sessions', ['id']);
  const colUserId = await resolveCol('user_sessions', ['user_id', 'userId']);
  const colTokenHash = await resolveCol('user_sessions', [
    'token_hash',
    'tokenHash',
  ]);
  const colFamily = await resolveCol('user_sessions', [
    'token_family_id',
    'tokenFamilyId',
  ]);
  const colReplaced = await resolveCol('user_sessions', [
    'replaced_by_session_id',
    'replacedBySessionId',
  ]);
  const colExpires = await resolveCol('user_sessions', [
    'expires_at',
    'expiresAt',
  ]);
  const colRevoked = await resolveCol('user_sessions', [
    'revoked_at',
    'revokedAt',
  ]);
  const colCreated = await hasCol('user_sessions', ['created_at', 'createdAt']);

  const insertCols = [
    colId,
    colUserId,
    colTokenHash,
    colFamily,
    colReplaced,
    colExpires,
    colRevoked,
  ];
  const insertVals: SqlParam[] = [
    id,
    input.userId,
    input.tokenHash,
    familyId,
    input.replacedBySessionId ?? null,
    expiresAt,
    input.revokedAt ?? null,
  ];
  if (colCreated && !cols.get(colCreated)?.columnDefault) {
    insertCols.push(colCreated);
    insertVals.push(now);
  }

  const placeholders = insertCols.map(() => '?').join(', ');
  await pool.execute(
    `INSERT INTO user_sessions (${insertCols.map((c) => `\`${c}\``).join(', ')}) VALUES (${placeholders})`,
    insertVals,
  );
  tracker.sessionIds.add(id);
  return id;
}

export async function seedOtpChallenge(
  tracker: RunTracker,
  input: {
    id?: string;
    phone: string;
    purpose?: 'AUTH' | 'VERIFY_PHONE' | string;
    codeHash: string;
    maxAttempts?: number;
    expiresAt?: Date;
    userId?: string | null;
  },
): Promise<string> {
  const pool = getDbPool();
  const cols = await getTableColumnMap('otp_challenges');
  const id = input.id ?? crypto.randomUUID();
  const now = new Date();
  const expiresAt = input.expiresAt ?? new Date(Date.now() + 300 * 1000);

  const colId = await resolveCol('otp_challenges', ['id']);
  const colPhone = await resolveCol('otp_challenges', ['phone']);
  const colPurpose = await resolveCol('otp_challenges', ['purpose']);
  const colCodeHash = await resolveCol('otp_challenges', [
    'code_hash',
    'codeHash',
  ]);
  const colMaxAttempts = await resolveCol('otp_challenges', [
    'max_attempts',
    'maxAttempts',
  ]);
  const colExpires = await resolveCol('otp_challenges', [
    'expires_at',
    'expiresAt',
  ]);
  const colUserId = await resolveCol('otp_challenges', ['user_id', 'userId']);
  const colCreated = await hasCol('otp_challenges', [
    'created_at',
    'createdAt',
  ]);

  const insertCols = [
    colId,
    colPhone,
    colPurpose,
    colCodeHash,
    colMaxAttempts,
    colExpires,
    colUserId,
  ];
  const insertVals: SqlParam[] = [
    id,
    input.phone,
    input.purpose ?? 'AUTH',
    input.codeHash,
    input.maxAttempts ?? 5,
    expiresAt,
    input.userId ?? null,
  ];
  if (colCreated && !cols.get(colCreated)?.columnDefault) {
    insertCols.push(colCreated);
    insertVals.push(now);
  }

  const placeholders = insertCols.map(() => '?').join(', ');
  await pool.execute(
    `INSERT INTO otp_challenges (${insertCols.map((c) => `\`${c}\``).join(', ')}) VALUES (${placeholders})`,
    insertVals,
  );
  tracker.otpIds.add(id);
  tracker.phones.add(input.phone);
  return id;
}

export async function seedConsent(
  tracker: RunTracker,
  input: {
    id?: string;
    userId: string;
    scope: 'TERMS' | 'PRIVACY' | 'MARKETING' | string;
    version: string;
    granted: boolean;
    grantedAt?: Date;
    revokedAt?: Date | null;
  },
): Promise<string> {
  const pool = getDbPool();
  const id = input.id ?? crypto.randomUUID();
  const colId = await resolveCol('consents', ['id']);
  const colUserId = await resolveCol('consents', ['user_id', 'userId']);
  const colScope = await resolveCol('consents', ['scope']);
  const colVersion = await resolveCol('consents', ['version']);
  const colGranted = await resolveCol('consents', ['granted']);
  const colGrantedAt = await resolveCol('consents', [
    'granted_at',
    'grantedAt',
  ]);
  const colRevokedAt = await resolveCol('consents', [
    'revoked_at',
    'revokedAt',
  ]);

  await pool.execute(
    `INSERT INTO consents (\`${colId}\`, \`${colUserId}\`, \`${colScope}\`, \`${colVersion}\`, \`${colGranted}\`, \`${colGrantedAt}\`, \`${colRevokedAt}\`)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.userId,
      input.scope,
      input.version,
      input.granted ? 1 : 0,
      input.grantedAt ?? new Date(),
      input.revokedAt ?? null,
    ],
  );
  tracker.consentIds.add(id);
  return id;
}

export async function seedAuditLog(
  tracker: RunTracker,
  input: {
    id?: string;
    actorUserId?: string | null;
    tenantId?: string | null;
    action: string;
    targetType?: string | null;
    targetId?: string | null;
    outcome: string;
    metadata?: Record<string, unknown> | null;
  },
): Promise<string> {
  const pool = getDbPool();
  const cols = await getTableColumnMap('audit_logs');
  const id = input.id ?? crypto.randomUUID();
  const colId = await resolveCol('audit_logs', ['id']);
  const colActor = await resolveCol('audit_logs', [
    'actor_user_id',
    'actorUserId',
  ]);
  const colTenant = await resolveCol('audit_logs', ['tenant_id', 'tenantId']);
  const colAction = await resolveCol('audit_logs', ['action']);
  const colTargetType = await resolveCol('audit_logs', [
    'target_type',
    'targetType',
  ]);
  const colTargetId = await resolveCol('audit_logs', [
    'target_id',
    'targetId',
  ]);
  const colOutcome = await resolveCol('audit_logs', ['outcome']);
  const colMetadata = await resolveCol('audit_logs', ['metadata']);
  const colCreated = await hasCol('audit_logs', ['created_at', 'createdAt']);

  const insertCols = [
    colId,
    colActor,
    colTenant,
    colAction,
    colTargetType,
    colTargetId,
    colOutcome,
    colMetadata,
  ];
  const insertVals: SqlParam[] = [
    id,
    input.actorUserId ?? null,
    input.tenantId ?? null,
    input.action,
    input.targetType ?? null,
    input.targetId ?? null,
    input.outcome,
    input.metadata ? JSON.stringify(input.metadata) : null,
  ];
  if (colCreated && !cols.get(colCreated)?.columnDefault) {
    insertCols.push(colCreated);
    insertVals.push(new Date());
  }

  const placeholders = insertCols.map(() => '?').join(', ');
  await pool.execute(
    `INSERT INTO audit_logs (${insertCols.map((c) => `\`${c}\``).join(', ')}) VALUES (${placeholders})`,
    insertVals,
  );
  tracker.auditIds.add(id);
  return id;
}

export async function updateUserStatus(
  userId: string,
  status: string,
): Promise<void> {
  const pool = getDbPool();
  const colId = await resolveCol('users', ['id']);
  const colStatus = await resolveCol('users', ['status']);
  await pool.execute(
    `UPDATE users SET \`${colStatus}\` = ? WHERE \`${colId}\` = ?`,
    [status, userId],
  );
}

export async function updateTenantStatus(
  tenantId: string,
  status: string,
): Promise<void> {
  const pool = getDbPool();
  const colId = await resolveCol('tenants', ['id']);
  const colStatus = await resolveCol('tenants', ['status']);
  await pool.execute(
    `UPDATE tenants SET \`${colStatus}\` = ? WHERE \`${colId}\` = ?`,
    [status, tenantId],
  );
}

export async function updateTenantMemberStatus(
  tenantId: string,
  userId: string,
  status: string,
): Promise<void> {
  const pool = getDbPool();
  const colTenantId = await resolveCol('tenant_members', [
    'tenant_id',
    'tenantId',
  ]);
  const colUserId = await resolveCol('tenant_members', ['user_id', 'userId']);
  const colStatus = await resolveCol('tenant_members', ['status']);
  await pool.execute(
    `UPDATE tenant_members SET \`${colStatus}\` = ? WHERE \`${colTenantId}\` = ? AND \`${colUserId}\` = ?`,
    [status, tenantId, userId],
  );
}

export async function expireOtpChallengesForPhone(phone: string): Promise<void> {
  const pool = getDbPool();
  const colPhone = await resolveCol('otp_challenges', ['phone']);
  const colExpires = await resolveCol('otp_challenges', [
    'expires_at',
    'expiresAt',
  ]);
  const past = new Date(Date.now() - 60_000);
  await pool.execute(
    `UPDATE otp_challenges SET \`${colExpires}\` = ? WHERE \`${colPhone}\` = ?`,
    [past, phone],
  );
}

export async function queryUsersByPhone(
  phone: string,
): Promise<Array<Record<string, unknown>>> {
  const pool = getDbPool();
  const colPhone = await resolveCol('users', ['phone']);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM users WHERE \`${colPhone}\` = ?`,
    [phone],
  );
  return rows;
}

export async function queryOtpChallengesByPhone(
  phone: string,
): Promise<Array<Record<string, unknown>>> {
  const pool = getDbPool();
  const colPhone = await resolveCol('otp_challenges', ['phone']);
  const colCreated = await hasCol('otp_challenges', [
    'created_at',
    'createdAt',
  ]);
  const orderClause = colCreated ? `ORDER BY \`${colCreated}\` DESC` : '';
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM otp_challenges WHERE \`${colPhone}\` = ? ${orderClause}`,
    [phone],
  );
  return rows;
}

export async function queryOtpChallengeById(
  id: string,
): Promise<Record<string, unknown> | null> {
  const pool = getDbPool();
  const colId = await resolveCol('otp_challenges', ['id']);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM otp_challenges WHERE \`${colId}\` = ?`,
    [id],
  );
  return rows[0] ?? null;
}

export async function querySessionsByUserId(
  userId: string,
): Promise<Array<Record<string, unknown>>> {
  const pool = getDbPool();
  const colUserId = await resolveCol('user_sessions', ['user_id', 'userId']);
  const colCreated = await hasCol('user_sessions', ['created_at', 'createdAt']);
  const orderClause = colCreated ? `ORDER BY \`${colCreated}\` ASC` : '';
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM user_sessions WHERE \`${colUserId}\` = ? ${orderClause}`,
    [userId],
  );
  return rows;
}

export async function queryConsentsByUserId(
  userId: string,
): Promise<Array<Record<string, unknown>>> {
  const pool = getDbPool();
  const colUserId = await resolveCol('consents', ['user_id', 'userId']);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM consents WHERE \`${colUserId}\` = ?`,
    [userId],
  );
  return rows;
}

export async function queryAuditLogsByActorOrTenant(params: {
  actorUserIds?: string[];
  tenantIds?: string[];
}): Promise<Array<Record<string, unknown>>> {
  const pool = getDbPool();
  const colActor = await resolveCol('audit_logs', [
    'actor_user_id',
    'actorUserId',
  ]);
  const colTenant = await resolveCol('audit_logs', ['tenant_id', 'tenantId']);
  const conditions: string[] = [];
  const args: SqlParam[] = [];

  if (params.actorUserIds && params.actorUserIds.length > 0) {
    conditions.push(
      `\`${colActor}\` IN (${params.actorUserIds.map(() => '?').join(', ')})`,
    );
    args.push(...params.actorUserIds);
  }
  if (params.tenantIds && params.tenantIds.length > 0) {
    conditions.push(
      `\`${colTenant}\` IN (${params.tenantIds.map(() => '?').join(', ')})`,
    );
    args.push(...params.tenantIds);
  }
  if (conditions.length === 0) {
    return [];
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM audit_logs WHERE ${conditions.join(' OR ')}`,
    args,
  );
  return rows;
}

export async function queryRecentAuditLogs(
  limit = 50,
): Promise<Array<Record<string, unknown>>> {
  const pool = getDbPool();
  const colCreated = await hasCol('audit_logs', ['created_at', 'createdAt']);
  const orderClause = colCreated ? `ORDER BY \`${colCreated}\` DESC` : '';
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM audit_logs ${orderClause} LIMIT ?`,
    [limit],
  );
  return rows;
}

export function getRowField<T = unknown>(
  row: Record<string, unknown>,
  ...candidates: string[]
): T | undefined {
  for (const key of candidates) {
    if (key in row) {
      return row[key] as T;
    }
  }
  return undefined;
}

export async function cleanupTestFixtures(tracker: RunTracker): Promise<void> {
  const pool = getDbPool();
  const tables = new Set(await getDatabaseTables());
  if (tables.size === 0) return;

  // Discover any user IDs created via API flows for tracked phones
  if (tables.has('users') && tracker.phones.size > 0) {
    const colId = await resolveCol('users', ['id']);
    const colPhone = await resolveCol('users', ['phone']);
    const phones = Array.from(tracker.phones);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT \`${colId}\` AS id FROM users WHERE \`${colPhone}\` IN (${phones.map(() => '?').join(', ')})`,
      phones,
    );
    for (const r of rows) {
      tracker.userIds.add(String(r['id']));
    }
  }

  // Discover any tenant IDs for tracked slugs
  if (tables.has('tenants') && tracker.slugs.size > 0) {
    const colId = await resolveCol('tenants', ['id']);
    const colSlug = await resolveCol('tenants', ['slug']);
    const slugs = Array.from(tracker.slugs);
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT \`${colId}\` AS id FROM tenants WHERE \`${colSlug}\` IN (${slugs.map(() => '?').join(', ')})`,
      slugs,
    );
    for (const r of rows) {
      tracker.tenantIds.add(String(r['id']));
    }
  }

  const userIds = Array.from(tracker.userIds);
  const tenantIds = Array.from(tracker.tenantIds);
  const phones = Array.from(tracker.phones);

  // Discover otp_challenges IDs before deleting otp_challenges so linked audit_logs can be cleaned
  const otpTargetIds = new Set<string>(tracker.otpIds);
  if (tables.has('otp_challenges') && (phones.length > 0 || userIds.length > 0)) {
    const colOtpId = await resolveCol('otp_challenges', ['id']);
    const colOtpPhone = await resolveCol('otp_challenges', ['phone']);
    const colOtpUserId = await resolveCol('otp_challenges', ['user_id', 'userId']);
    const otpConditions: string[] = [];
    const otpArgs: SqlParam[] = [];
    if (phones.length > 0) {
      otpConditions.push(
        `\`${colOtpPhone}\` IN (${phones.map(() => '?').join(', ')})`,
      );
      otpArgs.push(...phones);
    }
    if (userIds.length > 0) {
      otpConditions.push(
        `\`${colOtpUserId}\` IN (${userIds.map(() => '?').join(', ')})`,
      );
      otpArgs.push(...userIds);
    }
    const [otpRows] = await pool.query<RowDataPacket[]>(
      `SELECT \`${colOtpId}\` AS id FROM otp_challenges WHERE ${otpConditions.join(' OR ')}`,
      otpArgs,
    );
    for (const r of otpRows) {
      otpTargetIds.add(String(r['id']));
    }
  }

  // 1. audit_logs
  if (tables.has('audit_logs')) {
    const colId = await resolveCol('audit_logs', ['id']);
    const colActor = await resolveCol('audit_logs', [
      'actor_user_id',
      'actorUserId',
    ]);
    const colTenant = await resolveCol('audit_logs', ['tenant_id', 'tenantId']);
    const colTargetType = await resolveCol('audit_logs', [
      'target_type',
      'targetType',
    ]);
    const colTargetId = await resolveCol('audit_logs', [
      'target_id',
      'targetId',
    ]);
    const colCreated = await hasCol('audit_logs', ['created_at', 'createdAt']);
    if (tracker.auditIds.size > 0) {
      const ids = Array.from(tracker.auditIds);
      await pool.execute(
        `DELETE FROM audit_logs WHERE \`${colId}\` IN (${ids.map(() => '?').join(', ')})`,
        ids,
      );
    }
    if (userIds.length > 0) {
      await pool.execute(
        `DELETE FROM audit_logs WHERE \`${colActor}\` IN (${userIds.map(() => '?').join(', ')})`,
        userIds,
      );
    }
    if (tenantIds.length > 0) {
      await pool.execute(
        `DELETE FROM audit_logs WHERE \`${colTenant}\` IN (${tenantIds.map(() => '?').join(', ')})`,
        tenantIds,
      );
    }
    if (otpTargetIds.size > 0) {
      const targetIds = Array.from(otpTargetIds);
      await pool.execute(
        `DELETE FROM audit_logs WHERE \`${colTargetType}\` = 'otp_challenge' AND \`${colTargetId}\` IN (${targetIds.map(() => '?').join(', ')})`,
        targetIds,
      );
    }
    if (colCreated) {
      await pool.execute(
        `DELETE FROM audit_logs WHERE \`${colActor}\` IS NULL AND \`${colTenant}\` IS NULL AND \`${colCreated}\` >= ?`,
        [tracker.startedAt],
      );
    }
  }

  // 2. consents
  if (tables.has('consents')) {
    const colId = await resolveCol('consents', ['id']);
    const colUserId = await resolveCol('consents', ['user_id', 'userId']);
    if (tracker.consentIds.size > 0) {
      const ids = Array.from(tracker.consentIds);
      await pool.execute(
        `DELETE FROM consents WHERE \`${colId}\` IN (${ids.map(() => '?').join(', ')})`,
        ids,
      );
    }
    if (userIds.length > 0) {
      await pool.execute(
        `DELETE FROM consents WHERE \`${colUserId}\` IN (${userIds.map(() => '?').join(', ')})`,
        userIds,
      );
    }
  }

  // 3. user_sessions (handle self-referential replacedBySessionId safely)
  if (tables.has('user_sessions')) {
    const colId = await resolveCol('user_sessions', ['id']);
    const colUserId = await resolveCol('user_sessions', ['user_id', 'userId']);
    const colReplaced = await resolveCol('user_sessions', [
      'replaced_by_session_id',
      'replacedBySessionId',
    ]);
    const sessionIds = Array.from(tracker.sessionIds);

    // Execute ALL UPDATE replacedBySessionId = NULL statements BEFORE ANY DELETE FROM user_sessions
    if (sessionIds.length > 0) {
      await pool.execute(
        `UPDATE user_sessions SET \`${colReplaced}\` = NULL WHERE \`${colId}\` IN (${sessionIds.map(() => '?').join(', ')})`,
        sessionIds,
      );
      await pool.execute(
        `UPDATE user_sessions SET \`${colReplaced}\` = NULL WHERE \`${colReplaced}\` IN (${sessionIds.map(() => '?').join(', ')})`,
        sessionIds,
      );
    }
    if (userIds.length > 0) {
      await pool.execute(
        `UPDATE user_sessions SET \`${colReplaced}\` = NULL WHERE \`${colUserId}\` IN (${userIds.map(() => '?').join(', ')})`,
        userIds,
      );
    }

    if (sessionIds.length > 0) {
      await pool.execute(
        `DELETE FROM user_sessions WHERE \`${colId}\` IN (${sessionIds.map(() => '?').join(', ')})`,
        sessionIds,
      );
    }
    if (userIds.length > 0) {
      await pool.execute(
        `DELETE FROM user_sessions WHERE \`${colUserId}\` IN (${userIds.map(() => '?').join(', ')})`,
        userIds,
      );
    }
  }

  // 4. otp_challenges
  if (tables.has('otp_challenges')) {
    const colId = await resolveCol('otp_challenges', ['id']);
    const colPhone = await resolveCol('otp_challenges', ['phone']);
    const colUserId = await resolveCol('otp_challenges', ['user_id', 'userId']);
    if (tracker.otpIds.size > 0) {
      const ids = Array.from(tracker.otpIds);
      await pool.execute(
        `DELETE FROM otp_challenges WHERE \`${colId}\` IN (${ids.map(() => '?').join(', ')})`,
        ids,
      );
    }
    if (phones.length > 0) {
      await pool.execute(
        `DELETE FROM otp_challenges WHERE \`${colPhone}\` IN (${phones.map(() => '?').join(', ')})`,
        phones,
      );
    }
    if (userIds.length > 0) {
      await pool.execute(
        `DELETE FROM otp_challenges WHERE \`${colUserId}\` IN (${userIds.map(() => '?').join(', ')})`,
        userIds,
      );
    }
  }

  // 5. tenant_members
  if (tables.has('tenant_members')) {
    const colUserId = await resolveCol('tenant_members', ['user_id', 'userId']);
    const colTenantId = await resolveCol('tenant_members', [
      'tenant_id',
      'tenantId',
    ]);
    if (userIds.length > 0) {
      await pool.execute(
        `DELETE FROM tenant_members WHERE \`${colUserId}\` IN (${userIds.map(() => '?').join(', ')})`,
        userIds,
      );
    }
    if (tenantIds.length > 0) {
      await pool.execute(
        `DELETE FROM tenant_members WHERE \`${colTenantId}\` IN (${tenantIds.map(() => '?').join(', ')})`,
        tenantIds,
      );
    }
  }

  // 6. tenants
  if (tables.has('tenants') && tenantIds.length > 0) {
    const colId = await resolveCol('tenants', ['id']);
    await pool.execute(
      `DELETE FROM tenants WHERE \`${colId}\` IN (${tenantIds.map(() => '?').join(', ')})`,
      tenantIds,
    );
  }

  // 7. users
  if (tables.has('users') && userIds.length > 0) {
    const colId = await resolveCol('users', ['id']);
    await pool.execute(
      `DELETE FROM users WHERE \`${colId}\` IN (${userIds.map(() => '?').join(', ')})`,
      userIds,
    );
  }
}
