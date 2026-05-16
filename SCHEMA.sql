-- KemistPOS Supabase schema reference
-- MongoDB is used by the included Express server. This file is provided for teams
-- that choose Supabase Auth/Postgres/RLS as the backend.

create extension if not exists "uuid-ossp";
create extension if not exists pgcrypto;

create type app_role as enum ('admin', 'cashier');
create type payment_method as enum ('cash', 'mpesa', 'card');
create type stock_movement_type as enum ('purchase', 'sale', 'adjustment', 'return', 'damage', 'expiry');
create type whatsapp_report_status as enum ('queued', 'sending', 'sent', 'skipped', 'failed');

create table user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  name text not null,
  email text,
  phone text,
  role app_role not null default 'cashier',
  active boolean not null default true,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz
);

create table products (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  category text,
  sku text unique,
  buying_price numeric(12,2) not null default 0,
  selling_price numeric(12,2) not null,
  quantity integer not null default 0,
  unit_type text not null default 'tablet',
  units_per_strip integer not null default 1,
  strips_per_box integer not null default 1,
  expiry_date date,
  batch_number text,
  supplier text,
  min_stock integer not null default 10,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table sales (
  id uuid primary key default uuid_generate_v4(),
  cashier_id uuid not null references user_profiles(id),
  cashier_name text not null,
  total_amount numeric(12,2) not null,
  profit numeric(12,2) not null default 0,
  payment_method payment_method not null default 'cash',
  receipt_number text unique not null,
  amount_paid numeric(12,2),
  change_given numeric(12,2) not null default 0,
  client_id text,
  synced_at timestamptz,
  timestamp timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table sale_items (
  id uuid primary key default uuid_generate_v4(),
  sale_id uuid not null references sales(id) on delete cascade,
  product_id uuid references products(id),
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null,
  subtotal numeric(12,2) not null
);

create table stock_movements (
  id uuid primary key default uuid_generate_v4(),
  product_id uuid references products(id),
  type stock_movement_type not null,
  quantity integer not null,
  reason text,
  user_id uuid references user_profiles(id),
  timestamp timestamptz not null default now()
);

create table audit_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references user_profiles(id),
  user_name text,
  action text not null,
  details text,
  ip_address inet,
  timestamp timestamptz not null default now()
);

create table app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table whatsapp_preferences (
  id uuid primary key default uuid_generate_v4(),
  admin_id uuid not null references user_profiles(id) on delete cascade,
  whatsapp_number text not null,
  verified boolean not null default false,
  enabled boolean not null default false,
  provider text not null default 'cloud_api',
  last_report_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kenyan_whatsapp_number check (whatsapp_number ~ '^\+254[17][0-9]{8}$')
);

create table whatsapp_reports (
  id uuid primary key default uuid_generate_v4(),
  report_date date not null,
  kind text not null default 'scheduled',
  to_number text not null,
  status whatsapp_report_status not null default 'queued',
  provider text,
  attempts integer not null default 0,
  report_data jsonb,
  message text,
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (report_date, kind, to_number)
);

create or replace function is_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1
    from user_profiles
    where id = auth.uid()
      and role = 'admin'
      and active = true
  );
$$;

create or replace function is_active_staff()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1
    from user_profiles
    where id = auth.uid()
      and active = true
  );
$$;

alter table user_profiles enable row level security;
alter table products enable row level security;
alter table sales enable row level security;
alter table sale_items enable row level security;
alter table stock_movements enable row level security;
alter table audit_logs enable row level security;
alter table app_settings enable row level security;
alter table whatsapp_preferences enable row level security;
alter table whatsapp_reports enable row level security;

create policy "users read own profile or admin" on user_profiles
  for select using (id = auth.uid() or is_admin());
create policy "admin manages users" on user_profiles
  for all using (is_admin()) with check (is_admin());
create policy "users update own avatar" on user_profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

create policy "active staff read products" on products
  for select using (is_active_staff());
create policy "admin manages products" on products
  for all using (is_admin()) with check (is_admin());

create policy "cashiers create own sales" on sales
  for insert with check (is_active_staff() and cashier_id = auth.uid());
create policy "cashiers read own sales" on sales
  for select using (cashier_id = auth.uid() or is_admin());
create policy "admin manages sales" on sales
  for all using (is_admin()) with check (is_admin());

create policy "staff insert sale items for own sale" on sale_items
  for insert with check (
    exists (select 1 from sales where sales.id = sale_id and sales.cashier_id = auth.uid())
  );
create policy "staff read permitted sale items" on sale_items
  for select using (
    is_admin() or exists (select 1 from sales where sales.id = sale_id and sales.cashier_id = auth.uid())
  );

create policy "staff create stock sale movement" on stock_movements
  for insert with check (is_active_staff());
create policy "admin reads stock movements" on stock_movements
  for select using (is_admin());

create policy "staff create audit logs" on audit_logs
  for insert with check (is_active_staff());
create policy "admin reads audit logs" on audit_logs
  for select using (is_admin());

create policy "admin manages settings" on app_settings
  for all using (is_admin()) with check (is_admin());

create policy "admin manages whatsapp preferences" on whatsapp_preferences
  for all using (is_admin()) with check (is_admin());
create policy "admin reads whatsapp reports" on whatsapp_reports
  for select using (is_admin());
create policy "service inserts whatsapp reports" on whatsapp_reports
  for insert with check (is_admin());

create index idx_products_name on products using gin (to_tsvector('simple', name));
create index idx_products_expiry on products(expiry_date);
create index idx_products_low_stock on products(quantity, min_stock);
create index idx_sales_cashier on sales(cashier_id);
create index idx_sales_timestamp on sales(timestamp desc);
create index idx_sale_items_sale on sale_items(sale_id);
create index idx_audit_logs_timestamp on audit_logs(timestamp desc);
create index idx_whatsapp_reports_date on whatsapp_reports(report_date desc, status);

insert into app_settings (key, value) values
  ('currency', '"KSh"'),
  ('timezone', '"Africa/Nairobi"'),
  ('report_schedule', '"19:00"'),
  ('low_stock_threshold', '10')
on conflict (key) do nothing;
