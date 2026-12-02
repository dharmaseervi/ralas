import { Pool, types, type PoolClient, type QueryResultRow } from "pg"

// Keep DATE columns as "YYYY-MM-DD"; the default turns them into local-midnight Date objects,
// which shift by a day when serialised in UTC.
types.setTypeParser(types.builtins.DATE, v => v)

// Vercel's Postgres (Neon) integration sets DATABASE_URL; POSTGRES_URL is its older name.
const connectionString = process.env.DATABASE_URL ?? process.env.POSTGRES_URL

const globalForPool = globalThis as unknown as { ralasPool?: Pool; ralasSchema?: Promise<void> }

function pool() {
  if (!connectionString) throw new Error("DATABASE_URL is not set")
  if (!globalForPool.ralasPool) {
    const local = /localhost|127\.0\.0\.1/.test(connectionString)
    globalForPool.ralasPool = new Pool({
      connectionString,
      max: 3,
      ssl: local ? undefined : { rejectUnauthorized: true },
    })
  }
  return globalForPool.ralasPool
}

const SCHEMA = `
create table if not exists staff (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null default 'staff' check (role in ('admin', 'staff')),
  active boolean not null default true,
  password_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists patients (
  id uuid primary key default gen_random_uuid(),
  op_no text not null default '',
  name text not null,
  age text not null default '',
  sex text not null default '',
  phone text not null default '',
  phone_digits text not null default '',
  address text not null default '',
  created_by uuid references staff(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists patients_name_idx on patients (lower(name));
create index if not exists patients_phone_idx on patients (phone_digits);
create index if not exists patients_op_idx on patients (op_no);
create index if not exists patients_updated_idx on patients (updated_at desc);

create table if not exists visits (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id) on delete cascade,
  visit_date date,
  data jsonb not null,
  created_by uuid references staff(id),
  updated_by uuid references staff(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists visits_patient_idx on visits (patient_id, visit_date desc, created_at desc);

create table if not exists login_attempts (
  id bigserial primary key,
  email text not null,
  ip text not null default '',
  ok boolean not null,
  at timestamptz not null default now()
);
create index if not exists login_attempts_email_idx on login_attempts (email, at desc);
create index if not exists login_attempts_ip_idx on login_attempts (ip, at desc);
`

// Tables are created on first use so a fresh database needs no manual setup.
function ensureSchema() {
  if (!globalForPool.ralasSchema) {
    globalForPool.ralasSchema = pool()
      .query(SCHEMA)
      .then(() => undefined)
      .catch(e => {
        globalForPool.ralasSchema = undefined
        throw e
      })
  }
  return globalForPool.ralasSchema
}

export async function query<T extends QueryResultRow>(text: string, params: unknown[] = []) {
  await ensureSchema()
  return (await pool().query<T>(text, params)).rows
}

export async function transaction<T>(fn: (client: PoolClient) => Promise<T>) {
  await ensureSchema()
  const client = await pool().connect()
  try {
    await client.query("begin")
    const result = await fn(client)
    await client.query("commit")
    return result
  } catch (e) {
    await client.query("rollback")
    throw e
  } finally {
    client.release()
  }
}

export const digitsOnly = (s: string) => s.replace(/\D/g, "")
