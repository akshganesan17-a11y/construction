export const SCHEMA = `
create table if not exists firm (id bigint generated always as identity primary key, name text not null, created_at timestamptz not null default now());
create table if not exists app_user (
  id bigint generated always as identity primary key, firm_id bigint not null references firm,
  name text not null, email text not null unique, password_hash text not null,
  role text not null check (role in ('owner','accountant')), active boolean not null default true, unique (firm_id, id));
create table if not exists session (token_hash text primary key, user_id bigint not null references app_user, expires_at timestamptz not null);
create table if not exists login_attempt (email text not null, at timestamptz not null default now());
create index if not exists login_attempt_i on login_attempt (email, at);
create table if not exists site (
  id bigint generated always as identity primary key, firm_id bigint not null references firm,
  name text not null, active boolean not null default true, unique (firm_id, id), unique (firm_id, name));
create table if not exists bank_account (
  id bigint generated always as identity primary key, firm_id bigint not null references firm,
  name text not null, unique (firm_id, id), unique (firm_id, name));
create table if not exists import_batch (
  id bigint generated always as identity primary key, firm_id bigint not null references firm, account_id bigint not null,
  file_name text not null, row_count int not null, new_count int not null, user_id bigint not null, created_at timestamptz not null default now(),
  unique (firm_id, id), foreign key (firm_id, account_id) references bank_account (firm_id, id));
create table if not exists bank_txn (
  id bigint generated always as identity primary key, firm_id bigint not null references firm, account_id bigint not null, import_id bigint not null,
  txn_date date not null, seq int not null, description text not null, ref text not null, party text not null, party_key text not null,
  amount bigint not null check (amount <> 0), balance bigint, fingerprint text not null,
  status text not null default 'open' check (status in ('open','done')), flagged boolean not null default false, note text not null default '',
  unique (firm_id, id), unique (account_id, fingerprint),
  foreign key (firm_id, account_id) references bank_account (firm_id, id),
  foreign key (firm_id, import_id) references import_batch (firm_id, id));
create index if not exists bank_txn_i on bank_txn (firm_id, txn_date);
create table if not exists allocation (
  id bigint generated always as identity primary key, firm_id bigint not null, txn_id bigint not null, site_id bigint,
  category text not null, amount bigint not null check (amount > 0),
  foreign key (firm_id, txn_id) references bank_txn (firm_id, id), foreign key (firm_id, site_id) references site (firm_id, id));
create index if not exists allocation_i on allocation (firm_id, txn_id);
create table if not exists vendor_rule (
  firm_id bigint not null references firm, party_key text not null, direction text not null check (direction in ('in','out')),
  category text not null, site_id bigint, times int not null default 1,
  primary key (firm_id, party_key, direction), foreign key (firm_id, site_id) references site (firm_id, id));
create table if not exists audit_log (
  id bigint generated always as identity primary key, firm_id bigint not null references firm, user_id bigint not null,
  action text not null, txn_id bigint, detail text not null default '', at timestamptz not null default now());
`;
