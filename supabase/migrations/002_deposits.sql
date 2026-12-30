-- Manual Deposit Requests (Telebirr / CBE) with Screenshot Proof & Admin Approval

create table if not exists public.deposits (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  method text not null check (method in ('TELEBIRR', 'CBE')),
  amount_etb double precision not null check (amount_etb > 0),
  points_amount double precision not null check (points_amount > 0),
  reference_text text,
  screenshot_data text not null,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  admin_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists idx_deposits_user on public.deposits(user_id, created_at desc);
create index if not exists idx_deposits_status on public.deposits(status, created_at desc);

create or replace function public.delphi_review_deposit(
  p_deposit_id text,
  p_decision text,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_dep public.deposits%rowtype;
  v_new_balance double precision;
begin
  if p_decision not in ('APPROVED', 'REJECTED') then
    raise exception 'Decision must be APPROVED or REJECTED.';
  end if;

  select * into v_dep from public.deposits where id = p_deposit_id for update;
  if not found then
    raise exception 'Deposit request not found.';
  end if;
  if v_dep.status <> 'PENDING' then
    raise exception 'Deposit request has already been reviewed.';
  end if;

  update public.deposits
  set status = p_decision,
      admin_note = p_admin_note,
      reviewed_at = now()
  where id = p_deposit_id;

  if p_decision = 'APPROVED' then
    update public.users
    set points_balance = round((points_balance + v_dep.points_amount)::numeric, 2)::double precision
    where id = v_dep.user_id
    returning points_balance into v_new_balance;

    insert into public.wallet_transactions (id, user_id, type, amount, balance_after, reference_id, note, created_at)
    values (
      'wtx_' || replace(gen_random_uuid()::text, '-', ''),
      v_dep.user_id,
      'DEPOSIT_TOPUP',
      v_dep.points_amount,
      v_new_balance,
      p_deposit_id,
      v_dep.method || ' deposit approved (+' || v_dep.points_amount::integer || ' pts)',
      now()
    );
  end if;

  return jsonb_build_object(
    'id', p_deposit_id,
    'status', p_decision,
    'pointsAmount', v_dep.points_amount,
    'newBalance', v_new_balance
  );
end;
$$;
