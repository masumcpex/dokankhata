-- CPEX Shop — আপডেট (১+২): গোপন কোড (access gate), একজনের একটাই দোকান, বুক = কাস্টমার (ফোরম্যান সহ)
-- যাদের ডাটাবেসে আগেই schema.sql চালানো হয়েছে, তারা Supabase SQL Editor এ এই ফাইলটি একবার Run করবেন।
-- (নতুন ডাটাবেসে শুধু schema.sql চালালেই হবে, এই ফাইল লাগবে না।)
-- ফাইলটি আবার চালালেও কোনো ক্ষতি নেই।

-- ========================================================== Access gate ====
-- Nobody can open a shop without a secret code handed out by the platform admin.
-- A code works once. After it is used, that e-mail is "approved" for good.
-- Staff invited by a shop owner can log in without a code (but cannot open shops).

create table if not exists access_codes (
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
create table if not exists approved_users (
  user_id uuid primary key,
  email text,
  can_create_shop boolean not null default false,
  via text not null default 'code',            -- code | invite
  code_id uuid references access_codes(id),
  approved_at timestamptz not null default now()
);
create table if not exists access_attempts (
  id bigserial primary key,
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists access_attempts_user_at on access_attempts (user_id, at);
alter table access_codes enable row level security;
alter table approved_users enable row level security;
alter table access_attempts enable row level security;

create or replace function can_create_shop() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select is_platform_admin() or coalesce((select can_create_shop from approved_users where user_id = auth.uid()), false)
$$;

create or replace function my_access() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('admin', is_platform_admin(), 'can_create', can_create_shop(),
                            'approved', exists (select 1 from approved_users where user_id = auth.uid()))
$$;

-- Returns 'ok' or 'bad'. Failed tries are counted: 5 misses in 15 minutes lock the account for a while.
create or replace function redeem_access_code(p_code text) returns text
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

create or replace function admin_create_code(p_email text default null, p_note text default null, p_days int default 7) returns text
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

create or replace function admin_access_overview() returns jsonb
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

create or replace function admin_revoke_code(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_platform_admin() then raise exception 'E:no_permission'; end if;
  update access_codes set revoked_at = now() where id = p_id and used_at is null and revoked_at is null;
end $$;

-- Stops a user from opening NEW shops. Their existing shops keep working.
create or replace function admin_set_user_access(p_user uuid, p_allowed boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_platform_admin() then raise exception 'E:no_permission'; end if;
  update approved_users set can_create_shop = p_allowed where user_id = p_user;
end $$;

create or replace function create_shop(p_name text, p_phone text default null, p_display_name text default null)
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

create or replace function claim_invites() returns int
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


revoke all on function can_create_shop(), my_access(), redeem_access_code(text), admin_create_code(text, text, int),
  admin_access_overview(), admin_revoke_code(uuid), admin_set_user_access(uuid, boolean), create_shop(text, text, text), claim_invites() from public, anon;
grant execute on function create_shop(text, text, text), claim_invites(), my_access(), can_create_shop(), redeem_access_code(text),
  admin_create_code(text, text, int), admin_access_overview(), admin_revoke_code(uuid), admin_set_user_access(uuid, boolean) to authenticated;

-- আগে থেকে যারা দোকানের মালিক, তাদের অনুমোদিত করা হলো (নইলে তারা আটকে যেত)
insert into approved_users(user_id, email, can_create_shop, via)
  select distinct m.user_id, m.email, true, 'code' from shop_members m where m.role = 'owner'
  on conflict (user_id) do nothing;

-- ================================================= বই = কাস্টমার (আপডেট ২) ====
-- প্রতিটি বাকি খাতা (বুক) একজন কাস্টমারের। নতুন বুকে সবচেয়ে ছোট খালি নম্বর নিজে থেকে বসে।
alter table customers add column if not exists foreman_name text;
alter table customers add column if not exists foreman_phone text;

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
