-- Níveis e desafios: 1 visita por cliente por dia (no fuso da loja), como nos números do painel.
-- Antes cada compra contava. O selo extra de nível continua valendo em cada compra.
-- Só recria funções: nenhuma linha gravada é alterada; desafios já completados e bônus dados continuam.

create or replace function public.brand_visits(p_customer uuid, p_brand uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(distinct (m.created_at at time zone coalesce(nullif(r.timezone, ''), 'America/Sao_Paulo'))::date)::int
  from public.stamp_movements m
  join public.restaurants r on r.id = m.restaurant_id
  where m.customer_id = p_customer and r.brand_id = p_brand and m.kind = 'earn'
    and m.sale_qr_id is not null and m.created_at >= now() - interval '365 days'
$$;

create or replace function public.challenge_progress(p_customer uuid, p_challenge public.challenges)
returns int language sql stable security definer set search_path = public as $$
  select count(distinct (m.created_at at time zone coalesce(nullif(r.timezone, ''), 'America/Sao_Paulo'))::date)::int
  from public.stamp_movements m
  join public.restaurants r on r.id = m.restaurant_id
  where m.customer_id = p_customer and r.brand_id = p_challenge.brand_id and m.kind = 'earn'
    and m.sale_qr_id is not null and m.created_at between p_challenge.starts_at and p_challenge.ends_at
$$;

create or replace function public.grant_tier_bonus()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_rest public.restaurants%rowtype;
  v_visits int;
  v_before int;
  v_tier text;
  v_prev text;
  v_bonus int;
begin
  if new.kind <> 'earn' or new.sale_qr_id is null then return new; end if;
  select * into v_rest from public.restaurants where id = new.restaurant_id;
  if not v_rest.tiers_enabled then return new; end if;

  v_visits := public.brand_visits(new.customer_id, v_rest.brand_id);
  -- só a primeira compra do dia soma visita; as outras não repetem o aviso de subida
  v_before := v_visits - case when exists (
    select 1 from public.stamp_movements m join public.restaurants r on r.id = m.restaurant_id
    where m.customer_id = new.customer_id and r.brand_id = v_rest.brand_id and m.kind = 'earn'
      and m.sale_qr_id is not null and m.id <> new.id
      and m.created_at >= new.created_at - interval '2 days'
      and (m.created_at at time zone coalesce(nullif(r.timezone, ''), 'America/Sao_Paulo'))::date
        = (new.created_at at time zone coalesce(nullif(v_rest.timezone, ''), 'America/Sao_Paulo'))::date
  ) then 0 else 1 end;
  v_tier := public.tier_for(v_visits, v_rest.tier_silver_visits, v_rest.tier_gold_visits, v_rest.tier_diamond_visits);
  v_prev := public.tier_for(v_before, v_rest.tier_silver_visits, v_rest.tier_gold_visits, v_rest.tier_diamond_visits);
  v_bonus := case v_tier when 'diamond' then v_rest.tier_diamond_bonus when 'gold' then v_rest.tier_gold_bonus
                         when 'silver' then v_rest.tier_silver_bonus else 0 end;

  if v_bonus > 0 then
    perform public.credit_bonus(new.customer_id, new.restaurant_id, new.program_id, v_bonus,
      'Bônus de nível ' || public.tier_label(v_tier), 'tier');
  end if;

  if v_tier <> v_prev then
    insert into public.notifications (customer_id, restaurant_id, title, body)
    values (new.customer_id, new.restaurant_id,
      'Você agora é ' || public.tier_label(v_tier) || ' em ' || v_rest.name || '!',
      case when v_bonus > 0 then 'A partir de agora você ganha ' || v_bonus || ' selo(s) extra em cada compra.'
           else 'Obrigado pela preferência. Continue vindo para subir de nível.' end);
  end if;
  return new;
end $$;

-- Com 1 visita por dia, o prazo precisa ter pelo menos um dia por visita.
create or replace function public.create_challenge(
  p_title text, p_visits int, p_starts_at timestamptz, p_ends_at timestamptz, p_bonus int
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id(); v_id uuid; v_tz text;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  if char_length(trim(coalesce(p_title, ''))) not between 2 and 80 then return jsonb_build_object('ok', false, 'error', 'invalid_title'); end if;
  if p_visits is null or p_visits not between 2 and 30 then return jsonb_build_object('ok', false, 'error', 'invalid_visits'); end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at or p_ends_at <= now()
     or p_ends_at > p_starts_at + interval '90 days' then
    return jsonb_build_object('ok', false, 'error', 'invalid_period');
  end if;
  select coalesce(nullif(timezone, ''), 'America/Sao_Paulo') into v_tz from public.restaurants where id = v_rid;
  if (p_ends_at at time zone v_tz)::date - (greatest(p_starts_at, now()) at time zone v_tz)::date + 1 < p_visits then
    return jsonb_build_object('ok', false, 'error', 'too_few_days');
  end if;
  if p_bonus is null or p_bonus not between 1 and 20 then return jsonb_build_object('ok', false, 'error', 'invalid_bonus'); end if;
  perform 1 from public.restaurants where id = v_rid for update;
  if (select count(*) from public.challenges where restaurant_id = v_rid and archived_at is null and ends_at > now()) >= 3 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  insert into public.challenges (restaurant_id, brand_id, title, visits_needed, starts_at, ends_at, bonus_stamps, created_by)
  values (v_rid, (select brand_id from public.restaurants where id = v_rid), trim(p_title), p_visits, p_starts_at, p_ends_at, p_bonus, auth.uid())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

notify pgrst, 'reload schema';
