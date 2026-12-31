const V1 = `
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

const V2 = `
alter table app_user drop constraint app_user_role_check;
alter table app_user add constraint app_user_role_check check (role in ('owner','accountant','supervisor'));
alter table app_user add column recovery_hash text;
alter table site add column contract_value bigint check (contract_value >= 0), add column budget bigint check (budget >= 0),
  add column cost_to_finish bigint check (cost_to_finish >= 0), add column estimate_at date;
create table photo (
  id bigint generated always as identity primary key, firm_id bigint not null references firm, user_id bigint not null,
  data bytea not null, created_at timestamptz not null default now(), unique (firm_id, id));
create table bill (
  id bigint generated always as identity primary key, firm_id bigint not null references firm, kind text not null check (kind in ('payable','receivable')),
  party text not null, site_id bigint not null, category text not null, bill_no text not null default '', bill_date date not null, due_date date,
  amount bigint not null check (amount > 0), note text not null default '', closed boolean not null default false, photo_id bigint, created_by bigint not null,
  unique (firm_id, id), foreign key (firm_id, site_id) references site (firm_id, id), foreign key (firm_id, photo_id) references photo (firm_id, id));
alter table allocation add column person_id bigint, add column bill_id bigint,
  add foreign key (firm_id, person_id) references app_user (firm_id, id), add foreign key (firm_id, bill_id) references bill (firm_id, id);
create index allocation_bill on allocation (firm_id, bill_id);
alter table vendor_rule add column person_id bigint, add foreign key (firm_id, person_id) references app_user (firm_id, id);
create table cash_entry (
  id bigint generated always as identity primary key, firm_id bigint not null references firm, person_id bigint not null,
  kind text not null check (kind in ('given','spent','returned','request')), entry_date date not null, site_id bigint, category text,
  amount bigint not null check (amount > 0), note text not null default '', status text not null check (status in ('pending','ok','rejected','cancelled')),
  reason text not null default '', bill_id bigint, photo_id bigint, client_key text not null, created_by bigint not null, created_at timestamptz not null default now(),
  unique (firm_id, client_key), foreign key (firm_id, person_id) references app_user (firm_id, id), foreign key (firm_id, site_id) references site (firm_id, id),
  foreign key (firm_id, bill_id) references bill (firm_id, id), foreign key (firm_id, photo_id) references photo (firm_id, id));
create index cash_entry_i on cash_entry (firm_id, person_id, entry_date);
create table ai_use (user_id bigint not null references app_user, at timestamptz not null default now());
create index ai_use_i on ai_use (user_id, at);
`;
const V3 = `
alter table bank_txn alter column import_id drop not null, add column email_key text, add unique (account_id, email_key), add check (import_id is not null or email_key is not null);
create table mail_link (firm_id bigint primary key references firm, user_id bigint not null references app_user, code_hash text not null unique, created_at timestamptz not null default now(), last_at timestamptz);
create table mail_in (
  id bigint generated always as identity primary key, firm_id bigint not null references firm, mail_key text not null, received_at timestamptz not null,
  sender text not null, subject text not null, status text not null check (status in ('added','known','no_account','unread')), why text not null default '',
  body text not null default '', payment jsonb, txn_id bigint, unique (firm_id, mail_key), foreign key (firm_id, txn_id) references bank_txn (firm_id, id));
create index mail_in_i on mail_in (firm_id, received_at);
`;
const V4 = `
create table push_key (id int primary key check (id = 1), public_key text not null, private_key text not null);
create table push_device (
  endpoint text primary key, session_hash text not null references session on delete cascade, user_id bigint not null references app_user,
  p256dh text not null, auth text not null, created_at timestamptz not null default now());
create index push_device_i on push_device (user_id);
alter table firm add column reminded_on date;
`;
const V5 = `
create table subcontractor (id bigint generated always as identity primary key, firm_id bigint not null references firm, name text not null, unique (firm_id, id));
create unique index subcontractor_name on subcontractor (firm_id, lower(name));
alter table allocation add column sub_id bigint, add foreign key (firm_id, sub_id) references subcontractor (firm_id, id);
create index allocation_sub on allocation (firm_id, sub_id) where sub_id is not null;
alter table vendor_rule add column sub_id bigint, add foreign key (firm_id, sub_id) references subcontractor (firm_id, id);
`;
const V6 = `
alter table subcontractor rename to payee;
alter table payee add column kind text not null default 'subcontractor' check (kind in ('labour','material','subcontractor'));
alter table payee alter column kind drop default;
drop index subcontractor_name;
create unique index payee_name on payee (firm_id, kind, lower(name));
alter table allocation rename column sub_id to payee_id;
alter table allocation add column item text not null default '', add column qty numeric(14,3) check (qty > 0), add column unit text not null default '';
alter table vendor_rule rename column sub_id to payee_id;
alter table vendor_rule add column item text not null default '', add column unit text not null default '';
`;
const V7 = `
alter table bill add column payee_id bigint, add foreign key (firm_id, payee_id) references payee (firm_id, id);
alter table cash_entry add column payee_id bigint, add foreign key (firm_id, payee_id) references payee (firm_id, id);
create index cash_entry_payee on cash_entry (firm_id, payee_id) where payee_id is not null;
insert into payee (firm_id, kind, name) select firm_id, category, trim(regexp_replace(party, '[[:space:]]+', ' ', 'g')) from bill
  where kind='payable' and category in ('labour','material','subcontractor') order by id on conflict do nothing;
update bill b set payee_id=p.id from payee p where b.kind='payable' and p.firm_id=b.firm_id and p.kind=b.category and lower(p.name)=lower(trim(regexp_replace(b.party, '[[:space:]]+', ' ', 'g')));
update allocation l set payee_id=b.payee_id from bill b where l.bill_id=b.id and b.payee_id is not null;
update cash_entry c set payee_id=b.payee_id from bill b where c.bill_id=b.id and b.payee_id is not null;
create table agreement (
  firm_id bigint not null references firm, payee_id bigint not null, site_id bigint not null, amount bigint not null check (amount > 0), paid_before bigint not null default 0 check (paid_before >= 0),
  primary key (payee_id, site_id), foreign key (firm_id, payee_id) references payee (firm_id, id), foreign key (firm_id, site_id) references site (firm_id, id));
`;
const V8 = `
alter table payee add column old_advance bigint not null default 0 check (old_advance >= 0);
create table day_rate (firm_id bigint not null references firm, payee_id bigint not null, item text not null, rate bigint not null check (rate > 0), primary key (payee_id, item), foreign key (firm_id, payee_id) references payee (firm_id, id));
create table work_day (
  id bigint generated always as identity primary key, firm_id bigint not null references firm, payee_id bigint not null, site_id bigint not null, work_date date not null, item text not null default '',
  count numeric(5,1) not null check (count > 0), rate bigint check (rate > 0), created_by bigint not null, created_at timestamptz not null default now(),
  unique (payee_id, site_id, work_date, item), foreign key (firm_id, payee_id) references payee (firm_id, id), foreign key (firm_id, site_id) references site (firm_id, id), foreign key (firm_id, created_by) references app_user (firm_id, id));
create index work_day_i on work_day (firm_id, work_date);
`;
const V9 = `
alter table mail_in drop constraint mail_in_status_check;
alter table mail_in add constraint mail_in_status_check check (status in ('added','known','no_account','unread','check'));
`;
const V10 = `
alter table site add column client text not null default '';
create table stage (
  id bigint generated always as identity primary key, firm_id bigint not null references firm, site_id bigint not null, kind text not null check (kind in ('stage','extra')),
  name text not null, amount bigint not null check (amount > 0), bill_id bigint, created_at timestamptz not null default now(),
  foreign key (firm_id, site_id) references site (firm_id, id), foreign key (firm_id, bill_id) references bill (firm_id, id));
create index stage_i on stage (firm_id, site_id);
alter table bill add column gst_rate numeric(4,2) check (gst_rate between 0 and 100), add column gst bigint not null default 0 check (gst >= 0 and gst < amount), add column gstin text not null default '', add column hsn text not null default '',
  add column paid_already boolean not null default false;
alter table work_day add column ot_hours numeric(6,1) not null default 0 check (ot_hours >= 0), add column ot_times numeric(3,2) not null default 1 check (ot_times > 0);
alter table firm add column ot_times numeric(3,2) not null default 1 check (ot_times > 0);
`;
const V11 = `
alter table bank_account add column balance bigint, add column balance_at date;
alter table stage add column agreed boolean not null default true;
alter table agreement add column hold_pct int not null default 0 check (hold_pct between 0 and 20);
alter table firm add column payday smallint not null default 6 check (payday between 0 and 6);
alter table app_user drop constraint app_user_role_check;
alter table app_user add constraint app_user_role_check check (role in ('owner','accountant','supervisor','auditor'));
create table site_person (
  firm_id bigint not null references firm, user_id bigint not null, site_id bigint not null, primary key (user_id, site_id),
  foreign key (firm_id, user_id) references app_user (firm_id, id), foreign key (firm_id, site_id) references site (firm_id, id));
`;
/** Supabase can expose every table in "public" through its web API. With row security on and no policies, that route sees nothing; the app connects as the table owner. */
/** 12 and 13 stay empty: a test copy of the app may already have used those numbers. 14 runs once everywhere, whatever is there. */
const V12 = "select 1;";
const V13 = "select 1;";
const V14 = `
alter table firm add column if not exists trial_until timestamptz not null default (now() + interval '14 days'), add column if not exists paid_until timestamptz;
alter table bill add column if not exists item text not null default '', add column if not exists qty numeric(14,3), add column if not exists unit text not null default '',
  add column if not exists interstate boolean not null default false, add column if not exists entry_key text;
create unique index if not exists bill_entry_key on bill (firm_id, entry_key);
create table if not exists checkout (
  ref text primary key, firm_id bigint not null references firm, amount integer not null check (amount > 0), months int not null check (months in (1,12)),
  link_id text unique, url text, expires timestamptz not null, paid_at timestamptz, payment_id text unique);
create index if not exists firm_payments on checkout (firm_id, expires);
create table if not exists material_budget (
  firm_id bigint not null references firm, site_id bigint not null, item text not null, unit text not null, qty numeric(14,3) not null check (qty > 0), amount bigint not null check (amount > 0),
  foreign key (firm_id, site_id) references site (firm_id, id), primary key (site_id, item, unit));
create table if not exists attendance_receipt (
  firm_id bigint not null, user_id bigint not null, client_key text not null, saved_at timestamptz not null default now(),
  primary key (firm_id, user_id, client_key), foreign key (firm_id, user_id) references app_user (firm_id, id));
create table if not exists supervisor_invite (
  token_hash text primary key, firm_id bigint not null, site_id bigint not null, owner_id bigint not null, phone text not null, name text not null,
  expires_at timestamptz not null default now() + interval '24 hours', unique (firm_id, phone),
  foreign key (firm_id, site_id) references site (firm_id, id), foreign key (firm_id, owner_id) references app_user (firm_id, id));
create index if not exists invite_expiry on supervisor_invite (expires_at);
create index if not exists bank_latest_id on bank_txn(firm_id,id desc);
create index if not exists work_type on work_day(firm_id, lower(item));
create index if not exists allocation_site_cost on allocation(site_id,category) include(amount);
create index if not exists allocation_person on allocation(person_id) where person_id is not null;
create index if not exists cash_site_cost on cash_entry(site_id,status) where kind='spent';
create index if not exists cash_bill on cash_entry(bill_id) where bill_id is not null and status='ok';
create index if not exists cash_recent on cash_entry(firm_id,entry_date desc,id desc);
create index if not exists cash_pending on cash_entry(firm_id,entry_date desc,id desc) where status='pending';
create index if not exists cash_person on cash_entry(person_id,kind,status);
create index if not exists bill_period on bill(firm_id,bill_date);
create index if not exists bill_identity on bill(firm_id,kind,lower(party),lower(bill_no)) where not closed;
create index if not exists bank_open on bank_txn(firm_id,txn_date desc,account_id,seq desc) where status='open';
create index if not exists bank_twin on bank_txn(firm_id,party_key,amount,txn_date);
create index if not exists bank_import on bank_txn(account_id,txn_date) where import_id is not null;
create index if not exists bank_list on bank_txn(firm_id,txn_date desc,account_id,seq desc);
create index if not exists audit_recent on audit_log(firm_id,id desc);
create index if not exists photo_usage on photo(user_id,created_at);
create index if not exists session_user_id on session(user_id);
`;
const LOCK = `do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = current_schema() and tableowner = current_user loop
    execute format('alter table %I enable row level security', t.tablename);
  end loop; end $$;`;
/** Add new steps at the end. Never edit one that has been released. */
export const MIGRATIONS = [V1, V2 + LOCK, V3 + LOCK, V4 + LOCK, V5 + LOCK, V6 + LOCK, V7 + LOCK, V8 + LOCK, V9 + LOCK, V10 + LOCK, V11 + LOCK, V12, V13, V14 + LOCK];
