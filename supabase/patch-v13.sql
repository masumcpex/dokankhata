create table if not exists catalog_hidden (
  shop_id uuid not null references shops(id) on delete cascade,
  product_id uuid not null references master_products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (shop_id, product_id)
);
alter table catalog_hidden enable row level security;
revoke all on catalog_hidden from anon, authenticated;

drop function if exists cat_search(uuid, text, text, int, int);

create or replace function cat_search(p_shop uuid, p_q text default null, p_cat text default null, p_limit int default 60, p_offset int default 0, p_tab text default 'all') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_q text := '%' || lower(trim(coalesce(p_q, ''))) || '%'; v_cat text := nullif(trim(coalesce(p_cat, '')), ''); r jsonb;
begin
  perform require_role(p_shop, array['owner','manager']);
  if p_tab not in ('new','all','mine','hid','any') then raise exception 'E:bad_input'; end if;
  with b as (
    select m.id, m.barcode, m.name, m.unit, m.category, m.photo_url, m.created_at,
           exists (select 1 from products p where p.shop_id = p_shop and p.barcode = m.barcode and p.active) as added,
           exists (select 1 from catalog_hidden h where h.shop_id = p_shop and h.product_id = m.id) as hid,
           (select p.sell_price from products p where p.shop_id = p_shop and p.barcode = m.barcode and p.active limit 1) as sell_price,
           (select p.stock from products p where p.shop_id = p_shop and p.barcode = m.barcode and p.active limit 1) as stock
    from master_products m
    where m.active and (v_cat is null or m.category = v_cat) and (lower(m.name) like v_q or m.barcode like v_q)
  ), f as (
    select * from b where case p_tab
      when 'new' then not added and not hid and created_at > now() - interval '14 days'
      when 'all' then not added and not hid
      when 'mine' then added
      when 'hid' then hid and not added
      else true end
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'items', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select id, barcode, name, unit, category, photo_url, added, hid, sell_price, stock from f
      order by case when p_tab = 'new' then created_at end desc nulls last, category nulls last, name
      limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)) x), '[]'::jsonb))
  into r;
  return r;
end $$;

create or replace function cat_new_count(p_shop uuid) returns int
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform require_role(p_shop, array['owner','manager']);
  return (select count(*)::int from master_products m
    where m.active and m.created_at > now() - interval '14 days'
      and not exists (select 1 from products p where p.shop_id = p_shop and p.barcode = m.barcode and p.active)
      and not exists (select 1 from catalog_hidden h where h.shop_id = p_shop and h.product_id = m.id));
end $$;

create or replace function cat_hide(p_shop uuid, p_id uuid, p_hide boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform require_role(p_shop, array['owner','manager']);
  if p_hide then
    insert into catalog_hidden(shop_id, product_id) select p_shop, id from master_products where id = p_id on conflict do nothing;
  else
    delete from catalog_hidden where shop_id = p_shop and product_id = p_id;
  end if;
end $$;

create or replace function create_sale(p_shop uuid, p_items jsonb, p_type text, p_customer uuid default null,
                            p_discount numeric default 0, p_paid numeric default null, p_note text default null, p_online numeric default 0)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_role text; v_shop shops; v_cust customers; v_prod products; it jsonb;
  v_sale uuid := gen_random_uuid(); v_inv text; v_today date;
  v_qty numeric; v_price numeric; v_line numeric; v_sub numeric := 0;
  v_disc numeric; v_total numeric; v_paid numeric; v_due numeric; v_online numeric := 0; v_cat text;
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

  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it->>'qty')::numeric; v_price := (it->>'unit_price')::numeric;
    if v_qty is null or v_qty <= 0 or v_price is null or v_price < 0 then raise exception 'E:bad_input'; end if;
    select * into v_prod from products where id = (it->>'product_id')::uuid and shop_id = p_shop and active;
    if not found then raise exception 'E:not_found'; end if;
    if v_role = 'staff' and not v_shop.allow_price_edit and v_price <> v_prod.sell_price then raise exception 'E:price_locked'; end if;
    v_sub := v_sub + round(v_qty * v_price, 2);
  end loop;

  if v_role = 'staff' and not v_shop.allow_price_edit and coalesce(p_discount, 0) > 0 then raise exception 'E:price_locked'; end if;
  v_disc := least(greatest(coalesce(p_discount, 0), 0), v_sub);
  v_total := v_sub - v_disc;
  if p_type = 'cash' then v_paid := v_total; v_online := least(greatest(coalesce(p_online, 0), 0), v_total);
  else v_paid := least(greatest(coalesce(p_paid, 0), 0), v_total); end if;
  v_due := v_total - v_paid;

  insert into sales(id, shop_id, invoice_no, sale_type, customer_id, subtotal, discount, total, paid, due, note, sale_date, created_by, online_paid)
    values (v_sale, p_shop, v_inv, p_type, p_customer, v_sub, v_disc, v_total, v_paid, v_due,
            nullif(trim(coalesce(p_note,'')),''), v_today, auth.uid(), v_online);

  for it in select * from jsonb_array_elements(p_items) loop
    v_qty := (it->>'qty')::numeric; v_price := (it->>'unit_price')::numeric; v_line := round(v_qty * v_price, 2);
    select * into v_prod from products where id = (it->>'product_id')::uuid and shop_id = p_shop;
    select name into v_cat from categories where id = v_prod.category_id and shop_id = p_shop;
    insert into sale_items(shop_id, sale_id, product_id, name, unit, qty, unit_price, unit_cost, line_total, category_name)
      values (p_shop, v_sale, v_prod.id, v_prod.name, v_prod.unit, v_qty, v_price, v_prod.buy_price, v_line, v_cat);
    if v_prod.track_stock then
      perform _stock_move(p_shop, v_prod.id, -v_qty, 'sale', 'sale', v_sale, v_inv, v_shop.allow_negative_stock);
    end if;
  end loop;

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

revoke all on function cat_search(uuid, text, text, int, int, text), cat_new_count(uuid), cat_hide(uuid, uuid, boolean) from public, anon;
grant execute on function cat_search(uuid, text, text, int, int, text), cat_new_count(uuid), cat_hide(uuid, uuid, boolean) to authenticated;
notify pgrst, 'reload schema';
