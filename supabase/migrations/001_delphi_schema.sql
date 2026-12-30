-- DELPHI Prediction Market — Supabase PostgreSQL Schema & Atomic RPCs

create table if not exists public.users (
  id text primary key,
  phone text unique not null,
  display_name text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  points_balance double precision not null default 0.0,
  created_at timestamptz not null default now()
);

create table if not exists public.otp_codes (
  id text primary key,
  phone text not null,
  code text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  token text primary key,
  user_id text not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.markets (
  id text primary key,
  slug text unique not null,
  title text not null,
  description text not null,
  category text not null,
  resolution_source text not null,
  closes_at timestamptz not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED', 'RESOLVED')),
  outcome text check (outcome in ('YES', 'NO', 'CANCELLED')),
  yes_pool double precision not null default 1000.0,
  no_pool double precision not null default 1000.0,
  volume_points double precision not null default 0.0,
  traders_count integer not null default 0,
  featured integer not null default 0,
  image_url text,
  created_by text references public.users(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.positions (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  market_id text not null references public.markets(id) on delete cascade,
  side text not null check (side in ('YES', 'NO')),
  shares double precision not null default 0.0,
  avg_cost double precision not null default 0.0,
  total_cost double precision not null default 0.0,
  settled integer not null default 0,
  payout double precision not null default 0.0,
  updated_at timestamptz not null default now(),
  unique (user_id, market_id, side)
);

create table if not exists public.trades (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  market_id text not null references public.markets(id) on delete cascade,
  side text not null check (side in ('YES', 'NO')),
  action text not null check (action in ('BUY', 'SELL')),
  points_amount double precision not null,
  shares_amount double precision not null,
  price_per_share double precision not null,
  created_at timestamptz not null default now()
);

create table if not exists public.wallet_transactions (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  type text not null,
  amount double precision not null,
  balance_after double precision not null,
  reference_id text,
  note text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.market_price_history (
  id text primary key,
  market_id text not null references public.markets(id) on delete cascade,
  yes_prob double precision not null,
  created_at timestamptz not null default now()
);

create table if not exists public.telegram_links (
  phone text primary key,
  chat_id text not null,
  username text,
  created_at timestamptz not null default now()
);

create table if not exists public.telegram_link_requests (
  token text primary key,
  phone text not null,
  expires_at timestamptz not null,
  consumed integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.app_state (
  key text primary key,
  value text not null
);

create index if not exists idx_markets_status on public.markets(status);
create index if not exists idx_markets_category on public.markets(category);
create index if not exists idx_positions_user on public.positions(user_id);
create index if not exists idx_trades_market on public.trades(market_id);
create index if not exists idx_trades_user on public.trades(user_id);
create index if not exists idx_wallet_user on public.wallet_transactions(user_id);
create index if not exists idx_price_history_market on public.market_price_history(market_id, created_at);

-- Atomic BUY RPC
create or replace function public.delphi_execute_buy(
  p_user_id text,
  p_market_id text,
  p_side text,
  p_points_amount double precision,
  p_trade_id text,
  p_pos_id text,
  p_wtx_id text,
  p_mph_id text
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_market public.markets%rowtype;
  v_user public.users%rowtype;
  v_pos public.positions%rowtype;
  v_k double precision;
  v_new_yes double precision;
  v_new_no double precision;
  v_shares_out double precision;
  v_avg_price double precision;
  v_new_yes_prob double precision;
  v_new_balance double precision;
  v_trader_inc integer := 0;
  v_new_shares double precision;
  v_new_cost double precision;
begin
  if p_side not in ('YES', 'NO') then
    raise exception 'Side must be YES or NO.';
  end if;
  if p_points_amount < 5 then
    raise exception 'Minimum trade is 5 points.';
  end if;

  select * into v_market from public.markets where id = p_market_id for update;
  if not found then
    raise exception 'Market not found.';
  end if;
  if v_market.status <> 'OPEN' then
    raise exception 'This market is no longer open for trading.';
  end if;
  if v_market.closes_at <= now() then
    raise exception 'This market has passed its closing time.';
  end if;

  select * into v_user from public.users where id = p_user_id for update;
  if not found then
    raise exception 'User not found.';
  end if;
  if v_user.points_balance < p_points_amount then
    raise exception 'Insufficient points balance.';
  end if;

  v_k := v_market.yes_pool * v_market.no_pool;
  if p_side = 'YES' then
    v_new_no := v_market.no_pool + p_points_amount;
    v_new_yes := v_k / v_new_no;
    v_shares_out := round((p_points_amount + (v_market.yes_pool - v_new_yes))::numeric, 4)::double precision;
  else
    v_new_yes := v_market.yes_pool + p_points_amount;
    v_new_no := v_k / v_new_yes;
    v_shares_out := round((p_points_amount + (v_market.no_pool - v_new_no))::numeric, 4)::double precision;
  end if;

  v_avg_price := round((p_points_amount / v_shares_out)::numeric, 4)::double precision;
  v_new_yes_prob := least(0.99, greatest(0.01, v_new_no / (v_new_yes + v_new_no)));

  if not exists (select 1 from public.trades where user_id = p_user_id and market_id = p_market_id limit 1) then
    v_trader_inc := 1;
  end if;

  update public.markets
  set yes_pool = v_new_yes,
      no_pool = v_new_no,
      volume_points = volume_points + p_points_amount,
      traders_count = traders_count + v_trader_inc
  where id = p_market_id;

  select * into v_pos from public.positions
  where user_id = p_user_id and market_id = p_market_id and side = p_side
  for update;

  if found then
    v_new_shares := round((v_pos.shares + v_shares_out)::numeric, 4)::double precision;
    v_new_cost := round((v_pos.total_cost + p_points_amount)::numeric, 2)::double precision;
    update public.positions
    set shares = v_new_shares,
        total_cost = v_new_cost,
        avg_cost = round((v_new_cost / v_new_shares)::numeric, 4)::double precision,
        updated_at = now()
    where id = v_pos.id;
  else
    insert into public.positions (id, user_id, market_id, side, shares, avg_cost, total_cost, settled, payout, updated_at)
    values (p_pos_id, p_user_id, p_market_id, p_side, v_shares_out, v_avg_price, p_points_amount, 0, 0, now());
  end if;

  insert into public.trades (id, user_id, market_id, side, action, points_amount, shares_amount, price_per_share, created_at)
  values (p_trade_id, p_user_id, p_market_id, p_side, 'BUY', p_points_amount, v_shares_out, v_avg_price, now());

  v_new_balance := round((v_user.points_balance - p_points_amount)::numeric, 2)::double precision;
  update public.users set points_balance = v_new_balance where id = p_user_id;

  insert into public.wallet_transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at)
  values (p_wtx_id, p_user_id, 'TRADE_BUY', -p_points_amount, v_new_balance, p_trade_id, 'Bought ' || to_char(v_shares_out, 'FM999999990.00') || ' ' || p_side || ' shares', now());

  insert into public.market_price_history (id, market_id, yes_prob, created_at)
  values (p_mph_id, p_market_id, v_new_yes_prob, now());

  return jsonb_build_object(
    'sharesAmount', v_shares_out,
    'avgPrice', v_avg_price,
    'newBalance', v_new_balance
  );
end;
$$;

-- Atomic SELL RPC
create or replace function public.delphi_execute_sell(
  p_user_id text,
  p_market_id text,
  p_side text,
  p_shares_amount double precision,
  p_trade_id text,
  p_wtx_id text,
  p_mph_id text
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_market public.markets%rowtype;
  v_user public.users%rowtype;
  v_pos public.positions%rowtype;
  v_target_pool double precision;
  v_other_pool double precision;
  v_b double precision;
  v_disc double precision;
  v_points_out double precision;
  v_new_target double precision;
  v_new_other double precision;
  v_new_yes double precision;
  v_new_no double precision;
  v_avg_price double precision;
  v_new_yes_prob double precision;
  v_rem_shares double precision;
  v_rem_cost double precision;
  v_new_avg double precision;
  v_new_balance double precision;
begin
  if p_side not in ('YES', 'NO') then
    raise exception 'Side must be YES or NO.';
  end if;
  if p_shares_amount <= 0 then
    raise exception 'Shares amount must be greater than 0.';
  end if;

  select * into v_market from public.markets where id = p_market_id for update;
  if not found then
    raise exception 'Market not found.';
  end if;
  if v_market.status <> 'OPEN' then
    raise exception 'This market is no longer open for trading.';
  end if;
  if v_market.closes_at <= now() then
    raise exception 'This market has passed its closing time.';
  end if;

  select * into v_user from public.users where id = p_user_id for update;
  select * into v_pos from public.positions
  where user_id = p_user_id and market_id = p_market_id and side = p_side
  for update;

  if not found or v_pos.shares < p_shares_amount then
    raise exception 'Insufficient shares to sell.';
  end if;

  if p_side = 'YES' then
    v_target_pool := v_market.yes_pool;
    v_other_pool := v_market.no_pool;
  else
    v_target_pool := v_market.no_pool;
    v_other_pool := v_market.yes_pool;
  end if;

  v_b := v_target_pool + v_other_pool + p_shares_amount;
  v_disc := greatest(0, v_b * v_b - 4 * p_shares_amount * v_other_pool);
  v_points_out := round(((v_b - sqrt(v_disc)) / 2)::numeric, 2)::double precision;

  if v_points_out <= 0 or v_points_out >= v_other_pool then
    raise exception 'Insufficient pool liquidity for this sell size.';
  end if;

  v_new_target := v_target_pool + p_shares_amount - v_points_out;
  v_new_other := v_other_pool - v_points_out;
  if p_side = 'YES' then
    v_new_yes := v_new_target;
    v_new_no := v_new_other;
  else
    v_new_yes := v_new_other;
    v_new_no := v_new_target;
  end if;

  v_avg_price := round((v_points_out / p_shares_amount)::numeric, 4)::double precision;
  v_new_yes_prob := least(0.99, greatest(0.01, v_new_no / (v_new_yes + v_new_no)));

  update public.markets
  set yes_pool = v_new_yes,
      no_pool = v_new_no,
      volume_points = volume_points + v_points_out
  where id = p_market_id;

  v_rem_shares := round((v_pos.shares - p_shares_amount)::numeric, 4)::double precision;
  if v_rem_shares > 0.0001 then
    v_rem_cost := round((v_pos.total_cost * (v_rem_shares / v_pos.shares))::numeric, 2)::double precision;
    v_new_avg := round((v_rem_cost / v_rem_shares)::numeric, 4)::double precision;
  else
    v_rem_shares := 0;
    v_rem_cost := 0;
    v_new_avg := 0;
  end if;

  update public.positions
  set shares = v_rem_shares,
      avg_cost = v_new_avg,
      total_cost = v_rem_cost,
      updated_at = now()
  where id = v_pos.id;

  insert into public.trades (id, user_id, market_id, side, action, points_amount, shares_amount, price_per_share, created_at)
  values (p_trade_id, p_user_id, p_market_id, p_side, 'SELL', v_points_out, p_shares_amount, v_avg_price, now());

  v_new_balance := round((v_user.points_balance + v_points_out)::numeric, 2)::double precision;
  update public.users set points_balance = v_new_balance where id = p_user_id;

  insert into public.wallet_transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at)
  values (p_wtx_id, p_user_id, 'TRADE_SELL', v_points_out, v_new_balance, p_trade_id, 'Sold ' || to_char(p_shares_amount, 'FM999999990.00') || ' ' || p_side || ' shares', now());

  insert into public.market_price_history (id, market_id, yes_prob, created_at)
  values (p_mph_id, p_market_id, v_new_yes_prob, now());

  return jsonb_build_object(
    'pointsAmount', v_points_out,
    'avgPrice', v_avg_price,
    'newBalance', v_new_balance
  );
end;
$$;

-- Atomic Market Resolution & Settlement RPC
create or replace function public.delphi_resolve_market(
  p_market_id text,
  p_outcome text
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_market public.markets%rowtype;
  v_pos public.positions%rowtype;
  v_payout double precision;
  v_tx_type text;
  v_note text;
  v_new_balance double precision;
  v_settled_count integer := 0;
  v_winning_count integer := 0;
  v_total_payout double precision := 0;
begin
  if p_outcome not in ('YES', 'NO', 'CANCELLED') then
    raise exception 'Invalid outcome.';
  end if;

  select * into v_market from public.markets where id = p_market_id for update;
  if not found then
    raise exception 'Market not found';
  end if;
  if v_market.status = 'RESOLVED' then
    raise exception 'Market is already resolved';
  end if;

  update public.markets
  set status = 'RESOLVED',
      outcome = p_outcome,
      resolved_at = now()
  where id = p_market_id;

  for v_pos in
    select * from public.positions
    where market_id = p_market_id and settled = 0 and shares > 0
    for update
  loop
    v_payout := 0;
    v_tx_type := null;
    v_note := '';
    v_settled_count := v_settled_count + 1;

    if p_outcome = 'CANCELLED' then
      v_payout := round(v_pos.total_cost::numeric, 2)::double precision;
      v_tx_type := 'REFUND';
      v_note := 'Refund for cancelled market: ' || left(v_market.title, 60);
    elsif v_pos.side = p_outcome then
      v_payout := round(v_pos.shares::numeric, 2)::double precision;
      v_tx_type := 'SETTLEMENT_PAYOUT';
      v_note := 'Won ' || v_pos.side || ' on: ' || left(v_market.title, 60);
      v_winning_count := v_winning_count + 1;
    end if;

    update public.positions
    set settled = 1, payout = v_payout, updated_at = now()
    where id = v_pos.id;

    if v_payout > 0 and v_tx_type is not null then
      update public.users
      set points_balance = round((points_balance + v_payout)::numeric, 2)::double precision
      where id = v_pos.user_id
      returning points_balance into v_new_balance;

      insert into public.wallet_transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at)
      values ('wtx_' || replace(gen_random_uuid()::text, '-', ''), v_pos.user_id, v_tx_type, v_payout, v_new_balance, p_market_id, v_note, now());

      v_total_payout := round((v_total_payout + v_payout)::numeric, 2)::double precision;
    end if;
  end loop;

  return jsonb_build_object(
    'marketId', p_market_id,
    'outcome', p_outcome,
    'settledPositions', v_settled_count,
    'winningPositions', v_winning_count,
    'totalPayout', v_total_payout
  );
end;
$$;

-- Atomic Wallet Top-up RPC
create or replace function public.delphi_wallet_topup(
  p_user_id text,
  p_amount double precision,
  p_wtx_id text
)
returns double precision
language plpgsql
security definer
as $$
declare
  v_new_balance double precision;
begin
  update public.users
  set points_balance = round((points_balance + p_amount)::numeric, 2)::double precision
  where id = p_user_id
  returning points_balance into v_new_balance;

  if not found then
    raise exception 'User not found';
  end if;

  insert into public.wallet_transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at)
  values (p_wtx_id, p_user_id, 'FAUCET_TOPUP', p_amount, v_new_balance, null, 'Points top-up (+' || p_amount::integer || ' pts)', now());

  return v_new_balance;
end;
$$;
