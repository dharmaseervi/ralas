import { Pool, types, type PoolClient, type QueryResultRow } from "pg"

// Keep DATE columns as "YYYY-MM-DD"; the default turns them into local-midnight Date objects,
// which shift by a day when serialised in UTC.
types.setTypeParser(types.builtins.DATE, v => v)
// Money columns come back as numbers rather than strings.
types.setTypeParser(types.builtins.NUMERIC, v => Number(v))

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

alter table staff add column if not exists rci_reg text not null default '';
alter table staff add column if not exists signature text not null default '';

create table if not exists stock_items (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  style text not null default '',
  serial_no text not null default '',
  price numeric(10, 2) not null default 0,
  status text not null default 'in_stock' check (status in ('in_stock', 'sold')),
  bill_id uuid,
  notes text not null default '',
  created_by uuid references staff(id),
  created_at timestamptz not null default now()
);
create unique index if not exists stock_serial_uidx on stock_items (lower(serial_no)) where serial_no <> '';
create index if not exists stock_status_idx on stock_items (status, brand, model);

create sequence if not exists bill_no_seq;
create table if not exists bills (
  id uuid primary key default gen_random_uuid(),
  bill_no integer not null unique default nextval('bill_no_seq'),
  patient_id uuid references patients(id) on delete set null,
  patient_name text not null,
  patient_phone text not null default '',
  bill_date date not null,
  items jsonb not null,
  subtotal numeric(10, 2) not null,
  discount numeric(10, 2) not null default 0,
  total numeric(10, 2) not null,
  paid numeric(10, 2) not null default 0,
  payments jsonb not null default '[]',
  notes text not null default '',
  cancelled boolean not null default false,
  created_by uuid references staff(id),
  created_at timestamptz not null default now()
);
create index if not exists bills_date_idx on bills (bill_date desc);
create index if not exists bills_patient_idx on bills (patient_id);

create table if not exists appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references patients(id) on delete set null,
  name text not null,
  phone text not null default '',
  starts_at timestamptz not null,
  purpose text not null default '',
  status text not null default 'booked' check (status in ('requested', 'booked', 'arrived', 'done', 'cancelled', 'no_show')),
  notes text not null default '',
  source text not null default 'staff' check (source in ('staff', 'website')),
  created_by uuid references staff(id),
  created_at timestamptz not null default now()
);
create index if not exists appointments_start_idx on appointments (starts_at);
create index if not exists appointments_patient_idx on appointments (patient_id);
`

// The clinic works in India time; "today" and calendar days are always IST.
export const CLINIC_TZ = "Asia/Kolkata"
export const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: CLINIC_TZ }).format(new Date())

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
