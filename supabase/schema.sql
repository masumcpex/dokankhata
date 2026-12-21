-- ============================================================================
-- দোকানখাতা (DokanKhata) — Multi-tenant database for Supabase (PostgreSQL)
-- Run this whole file once in: Supabase Dashboard -> SQL Editor -> New query
-- Every business table carries shop_id (the tenant id). Row Level Security (RLS)
-- makes sure a user can only touch rows of shops where they are a member.
-- All money/stock changes go through SECURITY DEFINER functions (RPC) so the
-- numbers (stock, due balance, invoice no.) can never be edited directly.
-- ============================================================================

-- ---------------------------------------------------------------- Tables ----

create table platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  phone text,
  address text,
  logo_url text,
  cover_url text,
  brand_color text not null default '#14604A' check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  invoice_prefix text not null default 'INV' check (invoice_prefix ~ '^[A-Za-z0-9-]{1,8}$'),
  invoice_footer text,
  allow_price_edit boolean not null default true,
  allow_negative_stock boolean not null default true,
  timezone text not null default 'Asia/Kuala_Lumpur',
  sale_seq bigint not null default 0,
  purchase_seq bigint not null default 0,
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create table shop_members (
  shop_id uuid not null references shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','manager','staff','viewer')),
  display_name text,
  email text,
  created_at timestamptz not null default now(),
  primary key (shop_id, user_id)
);
create index shop_members_user_idx on shop_members(user_id);

create table shop_invites (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  email text not null,
  role text not null check (role in ('manager','staff','viewer')),
  invited_by uuid,
  created_at timestamptz not null default now(),
  unique (shop_id, email)
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (id, shop_id),
  unique (shop_id, name)
);

create table products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category_id uuid,
  photo_url text,
  unit text not null default 'piece',
  buy_price numeric(14,2) not null default 0 check (buy_price >= 0),
  sell_price numeric(14,2) not null default 0 check (sell_price >= 0),
  stock numeric(14,3) not null default 0,
  min_stock numeric(14,3) not null default 0 check (min_stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, shop_id),
  foreign key (category_id, shop_id) references categories(id, shop_id)
);
create index products_shop_idx on products(shop_id, active, name);

create table suppliers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  phone text,
  address text,
  created_at timestamptz not null default now(),
  unique (id, shop_id)
);

create table credit_books (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  number int not null check (number > 0),
  title text,
  created_at timestamptz not null default now(),
  unique (id, shop_id),
  unique (shop_id, number)
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  book_id uuid,
  name text not null check (char_length(name) between 1 and 100),
  phone text,
  occupation text,
  address text,
  photo_url text,
  foreman_name text,
  foreman_phone text,
  balance numeric(14,2) not null default 0,          -- current due (বর্তমান বাকি)
  total_purchase numeric(14,2) not null default 0,   -- মোট কেনাকাটা
  total_paid numeric(14,2) not null default 0,       -- মোট পরিশোধ
  portal_token uuid not null default gen_random_uuid(),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, shop_id),
  unique (portal_token),
  foreign key (book_id, shop_id) references credit_books(id, shop_id)
);
create index customers_shop_idx on customers(shop_id, active, name);
create index customers_book_idx on customers(book_id);

create table sales (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  invoice_no text not null,
  sale_type text not null check (sale_type in ('cash','credit')),
  customer_id uuid,
  subtotal numeric(14,2) not null,
  discount numeric(14,2) not null default 0,
  total numeric(14,2) not null,
  paid numeric(14,2) not null,
  due numeric(14,2) not null,
  note text,
  sale_date date not null,
  status text not null default 'active' check (status in ('active','void')),
  void_reason text,
  voided_by uuid,
  voided_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (id, shop_id),
  unique (shop_id, invoice_no),
  foreign key (customer_id, shop_id) references customers(id, shop_id)
);
create index sales_date_idx on sales(shop_id, sale_date desc, created_at desc);
create index sales_customer_idx on sales(customer_id);

create table sale_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  sale_id uuid not null,
  product_id uuid not null,
  name text not null,
  unit text not null,
  qty numeric(14,3) not null check (qty > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit_cost numeric(14,2) not null default 0,
  line_total numeric(14,2) not null,
  foreign key (sale_id, shop_id) references sales(id, shop_id) on delete cascade,
  foreign key (product_id, shop_id) references products(id, shop_id)
);
create index sale_items_sale_idx on sale_items(sale_id);
create index sale_items_product_idx on sale_items(shop_id, product_id);

create table purchases (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  invoice_no text not null,
  supplier_id uuid,
  supplier_name text,
  supplier_phone text,
  total numeric(14,2) not null,
  paid numeric(14,2) not null,
  note text,
  purchase_date date not null,
  status text not null default 'active' check (status in ('active','void')),
  void_reason text,
  voided_by uuid,
  voided_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (id, shop_id),
  unique (shop_id, invoice_no),
  foreign key (supplier_id, shop_id) references suppliers(id, shop_id)
);
create index purchases_date_idx on purchases(shop_id, purchase_date desc);

create table purchase_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  purchase_id uuid not null,
  product_id uuid not null,
  name text not null,
  unit text not null,
  qty numeric(14,3) not null check (qty > 0),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  line_total numeric(14,2) not null,
  foreign key (purchase_id, shop_id) references purchases(id, shop_id) on delete cascade,
  foreign key (product_id, shop_id) references products(id, shop_id)
);
create index purchase_items_purchase_idx on purchase_items(purchase_id);

create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  product_id uuid not null,
  qty_change numeric(14,3) not null,
  stock_after numeric(14,3) not null,
  reason text not null check (reason in ('purchase','purchase_void','sale','sale_void','adjust','opening','damage','return','stocktake')),
  ref_type text,
  ref_id uuid,
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  foreign key (product_id, shop_id) references products(id, shop_id)
);
create index stock_movements_idx on stock_movements(shop_id, product_id, created_at desc);

create table credit_entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  customer_id uuid not null,
  kind text not null check (kind in ('charge','payment')),
  amount numeric(14,2) not null check (amount > 0),
  note text,
  sale_id uuid,
  entry_date date not null,
  status text not null default 'active' check (status in ('active','void')),
  void_reason text,
  voided_by uuid,
  voided_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (id, shop_id),
  foreign key (customer_id, shop_id) references customers(id, shop_id),
  foreign key (sale_id, shop_id) references sales(id, shop_id)
);
create index credit_entries_customer_idx on credit_entries(shop_id, customer_id, created_at);
create index credit_entries_date_idx on credit_entries(shop_id, entry_date);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  category text,
  amount numeric(14,2) not null check (amount > 0),
  expense_date date not null,
  note text,
  status text not null default 'active' check (status in ('active','void')),
  void_reason text,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (id, shop_id)
);
create index expenses_date_idx on expenses(shop_id, expense_date desc);

create table audit_logs (
  id bigint generated always as identity primary key,
  shop_id uuid,
  user_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_idx on audit_logs(shop_id, created_at desc);

-- ------------------------------------------------------- Helper functions ----

create function app_role(p_shop uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select role from shop_members where shop_id = p_shop and user_id = auth.uid()
$$;

create function is_member(p_shop uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from shop_members where shop_id = p_shop and user_id = auth.uid())
$$;

create function has_role(p_shop uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(app_role(p_shop) = any (p_roles), false)
$$;

create function is_platform_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from platform_admins where user_id = auth.uid())
$$;

-- Raises when the caller does not have one of the roles; returns the role.
create function require_role(p_shop uuid, p_roles text[]) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_role text;
begin
  if auth.uid() is null then raise exception 'E:no_auth'; end if;
  v_role := app_role(p_shop);
  if v_role is null or not (v_role = any (p_roles)) then
    raise exception 'E:no_permission';
  end if;
  return v_role;
end $$;

create function shop_today(p_shop uuid) returns date
language sql stable security definer set search_path = public, pg_temp as $$
  select (now() at time zone timezone)::date from shops where id = p_shop
$$;

-- ----------------------------------------------------------- Audit trail ----

create function audit_row() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old jsonb; v_new jsonb; v_row jsonb; v_shop uuid; v_id text;
begin
  if TG_OP = 'DELETE' then v_old := to_jsonb(OLD);
  elsif TG_OP = 'UPDATE' then v_old := to_jsonb(OLD); v_new := to_jsonb(NEW);
  else v_new := to_jsonb(NEW); end if;
  v_row := coalesce(v_new, v_old);
  v_shop := case when TG_TABLE_NAME = 'shops' then (v_row->>'id')::uuid else (v_row->>'shop_id')::uuid end;
  v_id := coalesce(v_row->>'id', v_row->>'user_id');
  insert into audit_logs(shop_id, user_id, action, entity, entity_id, old_data, new_data)
  values (v_shop, auth.uid(), lower(TG_OP), TG_TABLE_NAME, v_id, v_old, v_new);
  return null;
end $$;

create function block_audit_change() returns trigger
language plpgsql as $$
begin raise exception 'E:audit_immutable'; end $$;

create trigger audit_logs_immutable before update or delete on audit_logs
  for each row execute function block_audit_change();

-- Settings columns only: routine counters (sale_seq...) do not create audit noise.
create trigger audit_shops after insert or update of name, phone, address, logo_url, cover_url, brand_color,
  invoice_prefix, invoice_footer, allow_price_edit, allow_negative_stock on shops
  for each row execute function audit_row();
create trigger audit_members after insert or update or delete on shop_members
  for each row execute function audit_row();
create trigger audit_categories after insert or update or delete on categories
  for each row execute function audit_row();
create trigger audit_products after insert or delete or update of name, category_id, photo_url, unit, buy_price, sell_price, min_stock, active on products
  for each row execute function audit_row();
create trigger audit_suppliers after insert or update or delete on suppliers
  for each row execute function audit_row();
create trigger audit_books after insert or update or delete on credit_books
  for each row execute function audit_row();
create trigger audit_customers after insert or delete or update of book_id, name, phone, occupation, address, photo_url, active, portal_token on customers
  for each row execute function audit_row();
create trigger audit_sales after insert or update or delete on sales
  for each row execute function audit_row();
create trigger audit_purchases after insert or update or delete on purchases
  for each row execute function audit_row();
create trigger audit_credit_entries after insert or update or delete on credit_entries
  for each row execute function audit_row();
create trigger audit_expenses after insert or update or delete on expenses
  for each row execute function audit_row();
create trigger audit_stock after insert on stock_movements
  for each row execute function audit_row();

-- --------------------------------------------------- Shop / team functions ----

-- ========================================================== Access gate ====
-- Nobody can open a shop without a secret code handed out by the platform admin.
-- A code works once. After it is used, that e-mail is "approved" for good.
-- Staff invited by a shop owner can log in without a code (but cannot open shops).

create table access_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,              -- sha256 of the normalised code; the code itself is never stored
  hint text not null,                          -- last 4 characters, to recognise it in the list
  email text,                                  -- optional: only this e-mail may use the code
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  used_by uuid,
  used_email text,
  used_at timestamptz,
  revoked_at timestamptz
);
create table approved_users (
  user_id uuid primary key,
  email text,
  can_create_shop boolean not null default false,
  via text not null default 'code',            -- code | invite
  code_id uuid references access_codes(id),
  approved_at timestamptz not null default now()
);
create table access_attempts (
  id bigserial primary key,
  user_id uuid not null,
  at timestamptz not null default now()
);
create index on access_attempts (user_id, at);
alter table access_codes enable row level security;
alter table approved_users enable row level security;
alter table access_attempts enable row level security;

create function can_create_shop() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select is_platform_admin() or coalesce((select can_create_shop from approved_users where user_id = auth.uid()), false)
$$;

create function my_access() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('admin', is_platform_admin(), 'can_create', can_create_shop(),
                            'approved', exists (select 1 from approved_users where user_id = auth.uid()))
$$;

-- Returns 'ok' or 'bad'. Failed tries are counted: 5 misses in 15 minutes lock the account for a while.
create function redeem_access_code(p_code text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text := lower(coalesce(auth.jwt()->>'email','')); v_norm text; v_row access_codes;
begin
  if auth.uid() is null or v_email = '' then raise exception 'E:no_auth'; end if;
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then
    raise exception 'E:email_unverified';
  end if;
  if can_create_shop() then return 'ok'; end if;
  if (select count(*) from access_attempts where user_id = auth.uid() and at > now() - interval '15 minutes') >= 5 then
    raise exception 'E:too_many';
  end if;
  v_norm := upper(regexp_replace(coalesce(p_code,''), '[^A-Za-z0-9]', '', 'g'));
  select * into v_row from access_codes
   where code_hash = encode(sha256(convert_to(v_norm, 'utf8')), 'hex')
     and used_at is null and revoked_at is null and (expires_at is null or expires_at > now())
   for update;
  if not found or (v_row.email is not null and lower(v_row.email) <> v_email) then
    insert into access_attempts(user_id) values (auth.uid());
    return 'bad';
  end if;
  update access_codes set used_by = auth.uid(), used_email = v_email, used_at = now() where id = v_row.id;
  insert into approved_users(user_id, email, can_create_shop, via, code_id)
    values (auth.uid(), v_email, true, 'code', v_row.id)
    on conflict (user_id) do update set can_create_shop = true, code_id = excluded.code_id;
  return 'ok';
end $$;

create function admin_create_code(p_email text default null, p_note text default null, p_days int default 7) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_alpha text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; v_bytes bytea := uuid_send(gen_random_uuid()); v_code text := ''; i int; v_email text := nullif(lower(trim(coalesce(p_email,''))), '');
begin
  if not is_platform_admin() then raise exception 'E:no_permission'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E:bad_input'; end if;
  for i in 0..11 loop v_code := v_code || substr(v_alpha, 1 + (get_byte(v_bytes, i) % 31), 1); end loop;
  insert into access_codes(code_hash, hint, email, note, created_by, expires_at)
    values (encode(sha256(convert_to(v_code, 'utf8')), 'hex'), right(v_code, 4), v_email, nullif(trim(coalesce(p_note,'')), ''), auth.uid(),
            case when coalesce(p_days,0) > 0 then now() + make_interval(days => least(p_days, 365)) end);
  return substr(v_code,1,4) || '-' || substr(v_code,5,4) || '-' || substr(v_code,9,4);
end $$;

create function admin_access_overview() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_platform_admin() then raise exception 'E:no_permission'; end if;
  return jsonb_build_object(
    'codes', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select id, hint, email, note, created_at, expires_at, used_email, used_at, revoked_at,
             case when revoked_at is not null then 'revoked' when used_at is not null then 'used'
                  when expires_at is not null and expires_at <= now() then 'expired' else 'active' end as status
      from access_codes order by created_at desc limit 200) x), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(y order by y.approved_at desc) from (
      select a.user_id, a.email, a.can_create_shop, a.via, a.approved_at,
             (select count(*) from shop_members m where m.user_id = a.user_id and m.role = 'owner') shops
      from approved_users a order by a.approved_at desc limit 500) y), '[]'::jsonb));
end $$;

create function admin_revoke_code(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_platform_admin() then raise exception 'E:no_permission'; end if;
  update access_codes set revoked_at = now() where id = p_id and used_at is null and revoked_at is null;
end $$;

-- Stops a user from opening NEW shops. Their existing shops keep working.
create function admin_set_user_access(p_user uuid, p_allowed boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_platform_admin() then raise exception 'E:no_permission'; end if;
  update approved_users set can_create_shop = p_allowed where user_id = p_user;
end $$;

create function create_shop(p_name text, p_phone text default null, p_display_name text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_email text := auth.jwt()->>'email';
begin
  if auth.uid() is null then raise exception 'E:no_auth'; end if;
  if not can_create_shop() then raise exception 'E:need_code'; end if;
  if char_length(trim(coalesce(p_name,''))) < 2 then raise exception 'E:bad_input'; end if;
  if (select count(*) from shop_members where user_id = auth.uid() and role = 'owner') >= 1 and not is_platform_admin() then
    raise exception 'E:shop_limit';
  end if;
  insert into shops(name, phone, created_by) values (trim(p_name), nullif(trim(coalesce(p_phone,'')),''), auth.uid())
    returning id into v_id;
  insert into shop_members(shop_id, user_id, role, display_name, email)
    values (v_id, auth.uid(), 'owner', coalesce(nullif(trim(coalesce(p_display_name,'')),''), split_part(coalesce(v_email,'owner'),'@',1)), v_email);
  insert into credit_books(shop_id, number) values (v_id, 1);
  return v_id;
end $$;

create function claim_invites() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text := lower(coalesce(auth.jwt()->>'email','')); v_n int := 0; r record;
begin
  if auth.uid() is null or v_email = '' then return 0; end if;
  -- only trust an e-mail address the user has confirmed
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then return 0; end if;
  for r in select * from shop_invites where lower(email) = v_email loop
    insert into shop_members(shop_id, user_id, role, display_name, email)
      values (r.shop_id, auth.uid(), r.role, split_part(v_email,'@',1), v_email)
      on conflict do nothing;
    insert into approved_users(user_id, email, can_create_shop, via) values (auth.uid(), v_email, false, 'invite') on conflict (user_id) do nothing;
    delete from shop_invites where id = r.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create function invite_member(p_shop uuid, p_email text, p_role text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_email text := lower(trim(coalesce(p_email,''))); v_uid uuid;
begin
  perform require_role(p_shop, array['owner']);
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or p_role not in ('manager','staff','viewer') then raise exception 'E:bad_input'; end if;
  select id into v_uid from auth.users where lower(email) = v_email and email_confirmed_at is not null;
  if v_uid is not null then
    insert into shop_members(shop_id, user_id, role, display_name, email)
      values (p_shop, v_uid, p_role, split_part(v_email,'@',1), v_email)
      on conflict (shop_id, user_id) do nothing;
    return 'added';
  end if;
  insert into shop_invites(shop_id, email, role, invited_by) values (p_shop, v_email, p_role, auth.uid())
    on conflict (shop_id, email) do update set role = excluded.role;
  return 'invited';
end $$;

create function cancel_invite(p_shop uuid, p_invite uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform require_role(p_shop, array['owner']);
  delete from shop_invites where id = p_invite and shop_id = p_shop;
end $$;

create function set_member_role(p_shop uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform require_role(p_shop, array['owner']);
  if p_role not in ('manager','staff','viewer') then raise exception 'E:bad_input'; end if;
  update shop_members set role = p_role where shop_id = p_shop and user_id = p_user and role <> 'owner';
  if not found then raise exception 'E:not_found'; end if;
end $$;

create function rename_member(p_shop uuid, p_user uuid, p_name text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform require_role(p_shop, array['owner']);
  update shop_members set display_name = nullif(trim(coalesce(p_name,'')),'') where shop_id = p_shop and user_id = p_user;
end $$;

create function remove_member(p_shop uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform require_role(p_shop, array['owner']);
  delete from shop_members where shop_id = p_shop and user_id = p_user and role <> 'owner';
  if not found then raise exception 'E:not_found'; end if;
end $$;

-- ----------------------------------------------------------- Stock RPCs ----

create function _stock_move(p_shop uuid, p_product uuid, p_change numeric, p_reason text,
                            p_ref_type text, p_ref_id uuid, p_note text, p_allow_negative boolean)
returns numeric language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prod products;
begin
  select * into v_prod from products where id = p_product and shop_id = p_shop for update;
  if not found then raise exception 'E:not_found'; end if;
  if not p_allow_negative and v_prod.stock + p_change < 0 then
    raise exception 'E:stock_low:%', v_prod.name;
  end if;
  update products set stock = stock + p_change where id = p_product returning stock into v_prod.stock;
  insert into stock_movements(shop_id, product_id, qty_change, stock_after, reason, ref_type, ref_id, note, created_by)
    values (p_shop, p_product, p_change, v_prod.stock, p_reason, p_ref_type, p_ref_id, p_note, auth.uid());
  return v_prod.stock;
end $$;

create function adjust_stock(p_shop uuid, p_product uuid, p_change numeric, p_reason text, p_note text default null)
returns numeric language plpgsql security definer set search_path = public, pg_temp as $$
declare v_neg boolean;
begin
  perform require_role(p_shop, array['owner','manager','staff']);
  if p_reason not in ('adjust','opening','damage','return') or p_change is null or p_change = 0 then raise exception 'E:bad_input'; end if;
  select allow_negative_stock into v_neg from shops where id = p_shop;
  return _stock_move(p_shop, p_product, p_change, p_reason, null, null, nullif(trim(coalesce(p_note,'')),''), v_neg);
end $$;

create function set_stock(p_shop uuid, p_product uuid, p_new_qty numeric, p_note text default null)
returns numeric language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cur numeric;
begin
  perform require_role(p_shop, array['owner','manager']);
  if p_new_qty is null or p_new_qty < 0 then raise exception 'E:bad_input'; end if;
  select stock into v_cur from products where id = p_product and shop_id = p_shop for update;
  if not found then raise exception 'E:not_found'; end if;
  if p_new_qty = v_cur then return v_cur; end if;
  return _stock_move(p_shop, p_product, p_new_qty - v_cur, 'stocktake', null, null, nullif(trim(coalesce(p_note,'')),''), true);
end $$;

-- ------------------------------------------------------------- Sales RPCs ----

create function create_sale(p_shop uuid, p_items jsonb, p_type text, p_customer uuid default null,
                            p_discount numeric default 0, p_paid numeric default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_role text; v_shop shops; v_cust customers; v_prod products; it jsonb;
  v_sale uuid := gen_random_uuid(); v_inv text; v_today date;
  v_qty numeric; v_price numeric; v_line numeric; v_sub numeric := 0;
  v_disc numeric; v_total numeric; v_paid numeric; v_due numeric;
begin
  v_role := require_role(p_shop, array['owner','manager','staff']);
  if p_type not in ('cash','credit') then raise exception 'E:bad_input'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'E:empty_cart'; end if;
  if jsonb_array_length(p_items) > 200 then raise exception 'E:bad_input'; end if;

  update shops set sale_seq = sale_seq + 1 where id = p_shop returning * into v_shop;
  v_today := (now() at time zone v_shop.timezone)::date;
  v_inv := v_shop.invoice_prefix || '-' || lpad(v_shop.sale_seq::text, 5, '0');

  if p_customer is not null then
    select * into v_cust from customers where id = p_customer and shop_id = p_shop and active for update;
    if not found then raise exception 'E:not_found'; end if;
  elsif p_type = 'credit' then
    raise exception 'E:customer_required';
  end if;

  -- First pass: validate & total
  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it->>'qty')::numeric; v_price := (it->>'unit_price')::numeric;
    if v_qty is null or v_qty <= 0 or v_price is null or v_price < 0 then raise exception 'E:bad_input'; end if;
    select * into v_prod from products where id = (it->>'product_id')::uuid and shop_id = p_shop and active;
    if not found then raise exception 'E:not_found'; end if;
    if v_role = 'staff' and not v_shop.allow_price_edit and v_price <> v_prod.sell_price then raise exception 'E:price_locked'; end if;
    v_sub := v_sub + round(v_qty * v_price, 2);
  end loop;

  v_disc := least(greatest(coalesce(p_discount, 0), 0), v_sub);
  v_total := v_sub - v_disc;
  if p_type = 'cash' then v_paid := v_total;
  else v_paid := least(greatest(coalesce(p_paid, 0), 0), v_total); end if;
  v_due := v_total - v_paid;

  insert into sales(id, shop_id, invoice_no, sale_type, customer_id, subtotal, discount, total, paid, due, note, sale_date, created_by)
    values (v_sale, p_shop, v_inv, p_type, p_customer, v_sub, v_disc, v_total, v_paid, v_due,
            nullif(trim(coalesce(p_note,'')),''), v_today, auth.uid());

  -- Second pass: items + stock
  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it->>'qty')::numeric; v_price := (it->>'unit_price')::numeric; v_line := round(v_qty * v_price, 2);
    select * into v_prod from products where id = (it->>'product_id')::uuid and shop_id = p_shop;
    insert into sale_items(shop_id, sale_id, product_id, name, unit, qty, unit_price, unit_cost, line_total)
      values (p_shop, v_sale, v_prod.id, v_prod.name, v_prod.unit, v_qty, v_price, v_prod.buy_price, v_line);
    perform _stock_move(p_shop, v_prod.id, -v_qty, 'sale', 'sale', v_sale, v_inv, v_shop.allow_negative_stock);
  end loop;

  -- Credit book
  if p_type = 'credit' then
    insert into credit_entries(shop_id, customer_id, kind, amount, note, sale_id, entry_date, created_by)
      values (p_shop, p_customer, 'charge', v_total, v_inv, v_sale, v_today, auth.uid());
    if v_paid > 0 then
      insert into credit_entries(shop_id, customer_id, kind, amount, note, sale_id, entry_date, created_by)
        values (p_shop, p_customer, 'payment', v_paid, v_inv, v_sale, v_today, auth.uid());
    end if;
    update customers set balance = balance + v_due, total_purchase = total_purchase + v_total,
                         total_paid = total_paid + v_paid where id = p_customer;
  end if;

  return jsonb_build_object('id', v_sale, 'invoice_no', v_inv, 'total', v_total, 'due', v_due);
end $$;

create function void_sale(p_shop uuid, p_sale uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_sale sales; v_shop shops; r record; e record; v_today date;
begin
  perform require_role(p_shop, array['owner','manager']);
  if char_length(trim(coalesce(p_reason,''))) < 2 then raise exception 'E:reason_required'; end if;
  select * into v_sale from sales where id = p_sale and shop_id = p_shop for update;
  if not found then raise exception 'E:not_found'; end if;
  if v_sale.status = 'void' then raise exception 'E:already_void'; end if;
  select * into v_shop from shops where id = p_shop;
  for r in select * from sale_items where sale_id = p_sale loop
    perform _stock_move(p_shop, r.product_id, r.qty, 'sale_void', 'sale', p_sale, v_sale.invoice_no, true);
  end loop;
  if v_sale.customer_id is not null then
    perform 1 from customers where id = v_sale.customer_id for update;
    for e in select * from credit_entries where sale_id = p_sale and status = 'active' loop
      update credit_entries set status = 'void', void_reason = p_reason, voided_by = auth.uid(), voided_at = now() where id = e.id;
      if e.kind = 'charge' then
        update customers set balance = balance - e.amount, total_purchase = total_purchase - e.amount where id = v_sale.customer_id;
      else
        update customers set balance = balance + e.amount, total_paid = total_paid - e.amount where id = v_sale.customer_id;
      end if;
    end loop;
  end if;
  update sales set status = 'void', void_reason = trim(p_reason), voided_by = auth.uid(), voided_at = now() where id = p_sale;
end $$;

-- -------------------------------------------------------- Credit book RPCs ----

-- Daily quick entry: "আজ ২ টাকা / ৫ টাকা বাকি"
create function add_credit_charge(p_shop uuid, p_customer uuid, p_amount numeric, p_note text default null, p_date date default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid := gen_random_uuid(); v_today date := shop_today(p_shop);
begin
  perform require_role(p_shop, array['owner','manager','staff']);
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then raise exception 'E:bad_input'; end if;
  perform 1 from customers where id = p_customer and shop_id = p_shop and active for update;
  if not found then raise exception 'E:not_found'; end if;
  insert into credit_entries(id, shop_id, customer_id, kind, amount, note, entry_date, created_by)
    values (v_id, p_shop, p_customer, 'charge', round(p_amount,2), nullif(trim(coalesce(p_note,'')),''), least(coalesce(p_date, v_today), v_today), auth.uid());
  update customers set balance = balance + round(p_amount,2), total_purchase = total_purchase + round(p_amount,2) where id = p_customer;
  return v_id;
end $$;

create function add_credit_payment(p_shop uuid, p_customer uuid, p_amount numeric, p_note text default null, p_date date default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid := gen_random_uuid(); v_today date := shop_today(p_shop); v_bal numeric;
begin
  perform require_role(p_shop, array['owner','manager','staff']);
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then raise exception 'E:bad_input'; end if;
  select balance into v_bal from customers where id = p_customer and shop_id = p_shop and active for update;
  if not found then raise exception 'E:not_found'; end if;
  if round(p_amount,2) > v_bal then raise exception 'E:overpay'; end if;
  insert into credit_entries(id, shop_id, customer_id, kind, amount, note, entry_date, created_by)
    values (v_id, p_shop, p_customer, 'payment', round(p_amount,2), nullif(trim(coalesce(p_note,'')),''), least(coalesce(p_date, v_today), v_today), auth.uid());
  update customers set balance = balance - round(p_amount,2), total_paid = total_paid + round(p_amount,2) where id = p_customer;
  return v_id;
end $$;

-- Managers/owners can cancel any entry; the person who typed it can undo within 10 minutes.
create function void_credit_entry(p_shop uuid, p_entry uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_role text; e credit_entries;
begin
  v_role := require_role(p_shop, array['owner','manager','staff']);
  select * into e from credit_entries where id = p_entry and shop_id = p_shop for update;
  if not found then raise exception 'E:not_found'; end if;
  if e.status = 'void' then raise exception 'E:already_void'; end if;
  if e.sale_id is not null then raise exception 'E:use_void_sale'; end if;
  if v_role = 'staff' and not (e.created_by = auth.uid() and e.created_at > now() - interval '10 minutes') then
    raise exception 'E:no_permission';
  end if;
  if v_role <> 'staff' and char_length(trim(coalesce(p_reason,''))) < 2 and not (e.created_by = auth.uid() and e.created_at > now() - interval '10 minutes') then
    raise exception 'E:reason_required';
  end if;
  perform 1 from customers where id = e.customer_id for update;
  update credit_entries set status = 'void', void_reason = nullif(trim(coalesce(p_reason,'')),''), voided_by = auth.uid(), voided_at = now() where id = e.id;
  if e.kind = 'charge' then
    update customers set balance = balance - e.amount, total_purchase = total_purchase - e.amount where id = e.customer_id;
  else
    update customers set balance = balance + e.amount, total_paid = total_paid - e.amount where id = e.customer_id;
  end if;
end $$;

create function regenerate_portal_token(p_shop uuid, p_customer uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_tok uuid := gen_random_uuid();
begin
  perform require_role(p_shop, array['owner','manager']);
  update customers set portal_token = v_tok where id = p_customer and shop_id = p_shop;
  if not found then raise exception 'E:not_found'; end if;
  return v_tok;
end $$;

-- ---------------------------------------------------------- Purchase RPCs ----

create function create_purchase(p_shop uuid, p_items jsonb, p_supplier uuid default null, p_supplier_name text default null,
                                p_supplier_phone text default null, p_paid numeric default null, p_note text default null,
                                p_date date default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_shop shops; v_sup suppliers; it jsonb; v_prod products; v_id uuid := gen_random_uuid(); v_inv text;
  v_qty numeric; v_cost numeric; v_total numeric := 0; v_paid numeric; v_today date; v_name text; v_phone text;
begin
  perform require_role(p_shop, array['owner','manager','staff']);
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'E:empty_cart'; end if;
  update shops set purchase_seq = purchase_seq + 1 where id = p_shop returning * into v_shop;
  v_today := (now() at time zone v_shop.timezone)::date;
  v_inv := 'P-' || lpad(v_shop.purchase_seq::text, 5, '0');
  v_name := nullif(trim(coalesce(p_supplier_name,'')),''); v_phone := nullif(trim(coalesce(p_supplier_phone,'')),'');
  if p_supplier is not null then
    select * into v_sup from suppliers where id = p_supplier and shop_id = p_shop;
    if not found then raise exception 'E:not_found'; end if;
    v_name := v_sup.name; v_phone := v_sup.phone;
  end if;

  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it->>'qty')::numeric; v_cost := (it->>'unit_cost')::numeric;
    if v_qty is null or v_qty <= 0 or v_cost is null or v_cost < 0 then raise exception 'E:bad_input'; end if;
    perform 1 from products where id = (it->>'product_id')::uuid and shop_id = p_shop;
    if not found then raise exception 'E:not_found'; end if;
    v_total := v_total + round(v_qty * v_cost, 2);
  end loop;
  v_paid := least(greatest(coalesce(p_paid, v_total), 0), v_total);

  insert into purchases(id, shop_id, invoice_no, supplier_id, supplier_name, supplier_phone, total, paid, note, purchase_date, created_by)
    values (v_id, p_shop, v_inv, p_supplier, v_name, v_phone, v_total, v_paid, nullif(trim(coalesce(p_note,'')),''),
            least(coalesce(p_date, v_today), v_today), auth.uid());

  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it->>'qty')::numeric; v_cost := (it->>'unit_cost')::numeric;
    select * into v_prod from products where id = (it->>'product_id')::uuid and shop_id = p_shop;
    insert into purchase_items(shop_id, purchase_id, product_id, name, unit, qty, unit_cost, line_total)
      values (p_shop, v_id, v_prod.id, v_prod.name, v_prod.unit, v_qty, v_cost, round(v_qty * v_cost, 2));
    perform _stock_move(p_shop, v_prod.id, v_qty, 'purchase', 'purchase', v_id, v_inv, true);
    update products set buy_price = v_cost where id = v_prod.id;   -- latest purchase price
  end loop;
  return jsonb_build_object('id', v_id, 'invoice_no', v_inv, 'total', v_total);
end $$;

create function void_purchase(p_shop uuid, p_purchase uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_p purchases; r record;
begin
  perform require_role(p_shop, array['owner','manager']);
  if char_length(trim(coalesce(p_reason,''))) < 2 then raise exception 'E:reason_required'; end if;
  select * into v_p from purchases where id = p_purchase and shop_id = p_shop for update;
  if not found then raise exception 'E:not_found'; end if;
  if v_p.status = 'void' then raise exception 'E:already_void'; end if;
  for r in select * from purchase_items where purchase_id = p_purchase loop
    perform _stock_move(p_shop, r.product_id, -r.qty, 'purchase_void', 'purchase', p_purchase, v_p.invoice_no, true);
  end loop;
  update purchases set status = 'void', void_reason = trim(p_reason), voided_by = auth.uid(), voided_at = now() where id = p_purchase;
end $$;

-- ------------------------------------------------------- Reports / stats ----

-- internal: numbers for one period
create function _period(p_shop uuid, p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'sales',       coalesce((select sum(total) from sales where shop_id = p_shop and status = 'active' and sale_date between p_from and p_to), 0),
    'bills',       coalesce((select count(*) from sales where shop_id = p_shop and status = 'active' and sale_date between p_from and p_to), 0),
    'cash_sales',  coalesce((select sum(total) from sales where shop_id = p_shop and status = 'active' and sale_type = 'cash' and sale_date between p_from and p_to), 0),
    'credit_sales',coalesce((select sum(total) from sales where shop_id = p_shop and status = 'active' and sale_type = 'credit' and sale_date between p_from and p_to), 0),
    'cogs',        coalesce((select sum(si.qty * si.unit_cost) from sale_items si join sales s on s.id = si.sale_id
                              where s.shop_id = p_shop and s.status = 'active' and s.sale_date between p_from and p_to), 0),
    'purchases',   coalesce((select sum(total) from purchases where shop_id = p_shop and status = 'active' and purchase_date between p_from and p_to), 0),
    'expenses',    coalesce((select sum(amount) from expenses where shop_id = p_shop and status = 'active' and expense_date between p_from and p_to), 0),
    'collections', coalesce((select sum(amount) from credit_entries where shop_id = p_shop and status = 'active' and kind = 'payment' and sale_id is null and entry_date between p_from and p_to), 0),
    'new_due',     coalesce((select sum(due) from sales where shop_id = p_shop and status = 'active' and sale_date between p_from and p_to), 0)
                 + coalesce((select sum(amount) from credit_entries where shop_id = p_shop and status = 'active' and kind = 'charge' and sale_id is null and entry_date between p_from and p_to), 0)
  )
$$;

create function dashboard_stats(p_shop uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_role text; v_priv boolean; v_today date; v_m0 date; v_t jsonb; v_m jsonb; v_out jsonb;
begin
  v_role := require_role(p_shop, array['owner','manager','staff','viewer']);
  v_priv := v_role in ('owner','manager');
  v_today := shop_today(p_shop);
  v_m0 := date_trunc('month', v_today)::date;
  v_t := _period(p_shop, v_today, v_today);
  v_m := _period(p_shop, v_m0, v_today);
  v_out := jsonb_build_object(
    'today', v_today,
    't', v_t, 'm', v_m,
    'total_due', coalesce((select sum(balance) from customers where shop_id = p_shop and balance > 0), 0),
    'due_customers', (select count(*) from customers where shop_id = p_shop and balance > 0),
    'product_count', (select count(*) from products where shop_id = p_shop and active),
    'stock_value', case when v_priv then coalesce((select sum(stock * buy_price) from products where shop_id = p_shop and active and stock > 0), 0) end,
    'low_stock_count', (select count(*) from products where shop_id = p_shop and active and stock <= min_stock and min_stock > 0),
    'low_stock', coalesce((select jsonb_agg(x) from (
        select id, name, unit, stock, min_stock from products
        where shop_id = p_shop and active and min_stock > 0 and stock <= min_stock order by (stock - min_stock), name limit 8) x), '[]'::jsonb),
    'top_due', coalesce((select jsonb_agg(x) from (
        select c.id, c.name, c.photo_url, c.balance, b.number as book_number from customers c
        left join credit_books b on b.id = c.book_id
        where c.shop_id = p_shop and c.balance > 0 order by c.balance desc limit 5) x), '[]'::jsonb),
    'series_daily', (select coalesce(jsonb_agg(jsonb_build_object('d', g.d::date, 'v', coalesce(s.v, 0)) order by g.d), '[]'::jsonb)
        from generate_series(v_today - 29, v_today, interval '1 day') g(d)
        left join (select sale_date, sum(total) v from sales where shop_id = p_shop and status = 'active' and sale_date >= v_today - 29 group by 1) s
          on s.sale_date = g.d::date),
    'series_weekly', (select coalesce(jsonb_agg(jsonb_build_object('d', g.d::date, 'v', coalesce(s.v, 0)) order by g.d), '[]'::jsonb)
        from generate_series(date_trunc('week', v_today)::date - 77, date_trunc('week', v_today)::date, interval '7 day') g(d)
        left join (select date_trunc('week', sale_date)::date w, sum(total) v from sales
                   where shop_id = p_shop and status = 'active' and sale_date >= date_trunc('week', v_today)::date - 77 group by 1) s
          on s.w = g.d::date),
    'series_monthly', (select coalesce(jsonb_agg(jsonb_build_object('d', g.d::date, 'v', coalesce(s.v, 0)) order by g.d), '[]'::jsonb)
        from generate_series(v_m0 - interval '11 month', v_m0, interval '1 month') g(d)
        left join (select date_trunc('month', sale_date)::date mth, sum(total) v from sales
                   where shop_id = p_shop and status = 'active' and sale_date >= (v_m0 - interval '11 month')::date group by 1) s
          on s.mth = g.d::date)
  );
  if not v_priv then
    v_out := jsonb_set(v_out, '{t}', (v_out->'t') - 'cogs' - 'purchases');
    v_out := jsonb_set(v_out, '{m}', (v_out->'m') - 'cogs' - 'purchases');
  end if;
  return v_out;
end $$;

create function report_summary(p_shop uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_role text; v_p jsonb;
begin
  v_role := require_role(p_shop, array['owner','manager','viewer']);
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1100 then raise exception 'E:bad_input'; end if;
  v_p := _period(p_shop, p_from, p_to);
  if v_role = 'viewer' then v_p := v_p - 'cogs' - 'purchases'; end if;
  return jsonb_build_object(
    'period', v_p,
    'by_product', coalesce((select jsonb_agg(x) from (
        select si.product_id, si.name, si.unit, sum(si.qty) qty, sum(si.line_total) revenue,
               case when v_role = 'viewer' then null else sum(si.qty * si.unit_cost) end cost
        from sale_items si join sales s on s.id = si.sale_id
        where s.shop_id = p_shop and s.status = 'active' and s.sale_date between p_from and p_to
        group by si.product_id, si.name, si.unit order by sum(si.line_total) desc limit 500) x), '[]'::jsonb),
    'by_day', coalesce((select jsonb_agg(x order by x.d) from (
        select sale_date d, count(*) bills, sum(total) sales, sum(due) due from sales
        where shop_id = p_shop and status = 'active' and sale_date between p_from and p_to group by 1) x), '[]'::jsonb),
    'expense_by_category', coalesce((select jsonb_agg(x) from (
        select coalesce(category, '—') category, sum(amount) amount from expenses
        where shop_id = p_shop and status = 'active' and expense_date between p_from and p_to group by 1 order by 2 desc) x), '[]'::jsonb),
    'total_due', coalesce((select sum(balance) from customers where shop_id = p_shop and balance > 0), 0)
  );
end $$;

-- ------------------------------------------------- Customer portal (read-only) ----
-- The customer opens portal.html?t=<secret token>. No account, no table access:
-- this single function returns only that customer's own data.

create function portal_get(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c customers; s shops; v_book int; v_today date;
begin
  select * into c from customers where portal_token = p_token and active;
  if not found then raise exception 'E:not_found'; end if;
  select * into s from shops where id = c.shop_id;
  select number into v_book from credit_books where id = c.book_id;
  v_today := (now() at time zone s.timezone)::date;
  return jsonb_build_object(
    'shop', jsonb_build_object('name', s.name, 'phone', s.phone, 'logo_url', s.logo_url, 'brand_color', s.brand_color),
    'customer', jsonb_build_object('name', c.name, 'photo_url', c.photo_url, 'phone', c.phone, 'occupation', c.occupation,
                                   'book_number', v_book, 'balance', c.balance, 'total_purchase', c.total_purchase, 'total_paid', c.total_paid),
    'today', v_today,
    'bill_count', (select count(*) from sales where customer_id = c.id and status = 'active'),
    'entries', coalesce((select jsonb_agg(x) from (
        select e.id, e.kind, e.amount, e.note, e.entry_date, e.created_at, sa.invoice_no
        from credit_entries e left join sales sa on sa.id = e.sale_id
        where e.customer_id = c.id and e.status = 'active' order by e.created_at desc limit 500) x), '[]'::jsonb),
    'bills', coalesce((select jsonb_agg(x) from (
        select sa.id, sa.invoice_no, sa.sale_date, sa.total, sa.paid, sa.due,
               (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'unit', i.unit, 'qty', i.qty, 'unit_price', i.unit_price, 'line_total', i.line_total)), '[]'::jsonb)
                from sale_items i where i.sale_id = sa.id) items
        from sales sa where sa.customer_id = c.id and sa.status = 'active' order by sa.created_at desc limit 100) x), '[]'::jsonb)
  );
end $$;

-- -------------------------------------------------------- Super admin ----

create function admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_platform_admin() then raise exception 'E:no_permission'; end if;
  return jsonb_build_object(
    'shops', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select s.id, s.name, s.phone, s.created_at,
             (select count(*) from shop_members m where m.shop_id = s.id) members,
             (select count(*) from customers c where c.shop_id = s.id) customers,
             (select count(*) from sales a where a.shop_id = s.id) sales,
             (select coalesce(sum(balance),0) from customers c where c.shop_id = s.id) due
      from shops s) x), '[]'::jsonb),
    'users', (select count(*) from auth.users)
  );
end $$;

-- ====================================================== Row Level Security ====

alter table platform_admins enable row level security;
alter table shops enable row level security;
alter table shop_members enable row level security;
alter table shop_invites enable row level security;
alter table categories enable row level security;
alter table products enable row level security;
alter table suppliers enable row level security;
alter table credit_books enable row level security;
alter table customers enable row level security;
alter table sales enable row level security;
alter table sale_items enable row level security;
alter table purchases enable row level security;
alter table purchase_items enable row level security;
alter table stock_movements enable row level security;
alter table credit_entries enable row level security;
alter table expenses enable row level security;
alter table audit_logs enable row level security;

-- read: any member of the shop (platform admin may read shops list only through admin_overview)
create policy shops_read on shops for select to authenticated using (is_member(id));
create policy members_read on shop_members for select to authenticated using (is_member(shop_id));
create policy invites_read on shop_invites for select to authenticated using (has_role(shop_id, array['owner']));
create policy categories_read on categories for select to authenticated using (is_member(shop_id));
create policy products_read on products for select to authenticated using (is_member(shop_id));
create policy suppliers_read on suppliers for select to authenticated using (is_member(shop_id));
create policy books_read on credit_books for select to authenticated using (is_member(shop_id));
create policy customers_read on customers for select to authenticated using (is_member(shop_id));
create policy sales_read on sales for select to authenticated using (is_member(shop_id));
create policy sale_items_read on sale_items for select to authenticated using (is_member(shop_id));
create policy purchases_read on purchases for select to authenticated using (is_member(shop_id));
create policy purchase_items_read on purchase_items for select to authenticated using (is_member(shop_id));
create policy stock_read on stock_movements for select to authenticated using (is_member(shop_id));
create policy entries_read on credit_entries for select to authenticated using (is_member(shop_id));
create policy expenses_read on expenses for select to authenticated using (is_member(shop_id));
create policy audit_read on audit_logs for select to authenticated using (has_role(shop_id, array['owner','manager']));

-- direct writes (everything else is blocked; money/stock changes use the functions above)
create policy shops_update on shops for update to authenticated
  using (has_role(id, array['owner'])) with check (has_role(id, array['owner']));

create policy categories_insert on categories for insert to authenticated with check (has_role(shop_id, array['owner','manager']));
create policy categories_update on categories for update to authenticated
  using (has_role(shop_id, array['owner','manager'])) with check (has_role(shop_id, array['owner','manager']));

create policy products_insert on products for insert to authenticated with check (has_role(shop_id, array['owner','manager']));
create policy products_update on products for update to authenticated
  using (has_role(shop_id, array['owner','manager'])) with check (has_role(shop_id, array['owner','manager']));

create policy suppliers_insert on suppliers for insert to authenticated with check (has_role(shop_id, array['owner','manager','staff']));
create policy suppliers_update on suppliers for update to authenticated
  using (has_role(shop_id, array['owner','manager'])) with check (has_role(shop_id, array['owner','manager']));

create policy books_insert on credit_books for insert to authenticated with check (has_role(shop_id, array['owner','manager']));
create policy books_update on credit_books for update to authenticated
  using (has_role(shop_id, array['owner','manager'])) with check (has_role(shop_id, array['owner','manager']));

create policy customers_insert on customers for insert to authenticated with check (has_role(shop_id, array['owner','manager','staff']));
create policy customers_update on customers for update to authenticated
  using (has_role(shop_id, array['owner','manager'])) with check (has_role(shop_id, array['owner','manager']));

create policy expenses_insert on expenses for insert to authenticated with check (has_role(shop_id, array['owner','manager']));
create policy expenses_update on expenses for update to authenticated
  using (has_role(shop_id, array['owner','manager'])) with check (has_role(shop_id, array['owner','manager']));

-- Column-level privileges: balances, stock, invoice counters are NEVER writable directly.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;

grant select on shops, shop_members, shop_invites, categories, products, suppliers, credit_books, customers,
  sales, sale_items, purchases, purchase_items, stock_movements, credit_entries, expenses, audit_logs to authenticated;

grant update (name, phone, address, logo_url, cover_url, brand_color, invoice_prefix, invoice_footer, allow_price_edit, allow_negative_stock) on shops to authenticated;
grant insert (shop_id, name), update (name) on categories to authenticated;
grant insert (shop_id, name, category_id, photo_url, unit, buy_price, sell_price, min_stock) on products to authenticated;
grant update (name, category_id, photo_url, unit, buy_price, sell_price, min_stock, active) on products to authenticated;
grant insert (shop_id, name, phone, address), update (name, phone, address) on suppliers to authenticated;
grant insert (shop_id, number, title), update (title) on credit_books to authenticated;
grant insert (shop_id, book_id, name, phone, occupation, address, photo_url) on customers to authenticated;
grant update (book_id, name, phone, occupation, address, photo_url, active) on customers to authenticated;
grant insert (shop_id, title, category, amount, expense_date, note) on expenses to authenticated;
grant update (title, category, amount, expense_date, note, status, void_reason) on expenses to authenticated;

-- RPC permissions (internal helpers stay private)
grant execute on function app_role(uuid), is_member(uuid), has_role(uuid, text[]), is_platform_admin(), shop_today(uuid) to authenticated;
grant execute on function create_shop(text, text, text), claim_invites(), my_access(), can_create_shop(), redeem_access_code(text),
  admin_create_code(text, text, int), admin_access_overview(), admin_revoke_code(uuid), admin_set_user_access(uuid, boolean), invite_member(uuid, text, text), cancel_invite(uuid, uuid),
  set_member_role(uuid, uuid, text), rename_member(uuid, uuid, text), remove_member(uuid, uuid),
  adjust_stock(uuid, uuid, numeric, text, text), set_stock(uuid, uuid, numeric, text),
  create_sale(uuid, jsonb, text, uuid, numeric, numeric, text), void_sale(uuid, uuid, text),
  add_credit_charge(uuid, uuid, numeric, text, date), add_credit_payment(uuid, uuid, numeric, text, date),
  void_credit_entry(uuid, uuid, text), regenerate_portal_token(uuid, uuid),
  create_purchase(uuid, jsonb, uuid, text, text, numeric, text, date), void_purchase(uuid, uuid, text),
  dashboard_stats(uuid), report_summary(uuid, date, date), admin_overview() to authenticated;
grant execute on function portal_get(uuid) to anon, authenticated;

-- ================================================= বই = কাস্টমার (আপডেট ২) ====
-- প্রতিটি বাকি খাতা (বুক) একজন কাস্টমারের। নতুন বুকে সবচেয়ে ছোট খালি নম্বর নিজে থেকে বসে।

create or replace function create_book_customer(p_shop uuid, p_name text, p_phone text, p_foreman_name text default null, p_foreman_phone text default null, p_photo text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_name text := trim(coalesce(p_name,'')); v_phone text := regexp_replace(coalesce(p_phone,''), '[\s\-()]', '', 'g');
        v_fphone text := nullif(regexp_replace(coalesce(p_foreman_phone,''), '[\s\-()]', '', 'g'), '');
        v_book uuid; v_num int; v_id uuid;
begin
  perform require_role(p_shop, array['owner','manager','staff']);
  if char_length(v_name) < 1 or char_length(v_name) > 100 then raise exception 'E:bad_input'; end if;
  if v_phone !~ '^\+?[0-9]{7,15}$' then raise exception 'E:phone_required'; end if;
  if v_fphone is not null and v_fphone !~ '^\+?[0-9]{7,15}$' then raise exception 'E:bad_input'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_shop::text, 0));
  -- the smallest book that has no active customer
  select b.id, b.number into v_book, v_num from credit_books b
   where b.shop_id = p_shop and not exists (select 1 from customers c where c.book_id = b.id and c.active)
   order by b.number limit 1;
  if v_book is null then
    select g into v_num from generate_series(1, (select coalesce(max(number),0) + 1 from credit_books where shop_id = p_shop)) g
     where not exists (select 1 from credit_books where shop_id = p_shop and number = g) order by g limit 1;
    insert into credit_books(shop_id, number) values (p_shop, v_num) returning id into v_book;
  end if;
  insert into customers(shop_id, book_id, name, phone, foreman_name, foreman_phone, photo_url)
    values (p_shop, v_book, v_name, v_phone, nullif(trim(coalesce(p_foreman_name,'')), ''), v_fphone, nullif(p_photo,''))
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'book_number', v_num);
end $$;

grant insert (foreman_name, foreman_phone) on customers to authenticated;
grant update (foreman_name, foreman_phone) on customers to authenticated;
revoke all on function create_book_customer(uuid, text, text, text, text, text) from public, anon;
grant execute on function create_book_customer(uuid, text, text, text, text, text) to authenticated;
