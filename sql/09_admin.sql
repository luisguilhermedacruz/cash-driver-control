-- =====================================================================
-- 09_admin.sql · WhatsApp do motorista + painel de admin com cobrança manual
-- Rode no Supabase: SQL Editor → New query → cole tudo → Run.
-- Pode rodar mais de uma vez sem quebrar ("if not exists" / "or replace").
-- =====================================================================

-- 1) WhatsApp no perfil -------------------------------------------------
-- Guardamos só os números, com DDD: 11987654321 (10 ou 11 dígitos).
alter table public.profiles add column if not exists whatsapp text;
alter table public.profiles drop constraint if exists profiles_whatsapp_check;
alter table public.profiles add constraint profiles_whatsapp_check
  check (whatsapp is null or whatsapp ~ '^[0-9]{10,11}$');

-- O motorista pode editar o próprio WhatsApp (o "plan" continua bloqueado).
grant update (whatsapp) on public.profiles to authenticated;

-- 2) Quem é admin -------------------------------------------------------
-- Lista de contas com acesso ao painel. Ninguém lê essa tabela pelo app:
-- RLS ligado e SEM políticas = nenhum acesso direto. Só as funções abaixo usam.
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

-- "Quem está logado é admin?" Usada por todas as funções do painel.
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- 3) Assinatura de cada motorista ---------------------------------------
-- Uma linha por motorista: plano, valor combinado e até quando está pago.
-- Situação (em dia / vence logo / vencido) é CALCULADA a partir de paid_until,
-- para nunca ficar desatualizada.
create table if not exists public.subscriptions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'standard', 'premium')),
  price numeric(10,2) check (price is null or price >= 0),
  paid_until date,
  notes text,
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
-- O motorista pode VER a própria assinatura (para o app mostrar "seu plano vence em…").
drop policy if exists "subscriptions: ver a propria" on public.subscriptions;
create policy "subscriptions: ver a propria" on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
-- Ninguém escreve direto: só pelas funções de admin.

-- 4) Pagamentos recebidos (histórico) -----------------------------------
create table if not exists public.payments (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null check (plan in ('standard', 'premium')),
  amount numeric(10,2) not null check (amount > 0),
  months int not null default 1 check (months between 1 and 12),
  method text not null default 'pix' check (method in ('pix', 'dinheiro', 'cartao', 'outro')),
  paid_at date not null default (now() at time zone 'America/Sao_Paulo')::date,
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.payments enable row level security; -- sem políticas: só funções de admin

-- Defesa extra: o Supabase dá permissões padrão em toda tabela nova.
-- Tiramos tudo e devolvemos só o "ver" da assinatura (o RLS ainda filtra a linha de cada um).
revoke all on public.admins, public.subscriptions, public.payments from anon, authenticated;
grant select on public.subscriptions to authenticated;

-- 5) Funções do painel --------------------------------------------------
-- "security definer" = a função roda com permissão do dono (pode ler todos),
-- mas a PRIMEIRA coisa que ela faz é conferir is_admin(). Quem não é admin leva erro.
-- Assim o RLS das tabelas dos motoristas continua fechado para todo mundo.

-- 5a) Lista de usuários: CONTA e USO (sem ganhos/despesas — LGPD).
create or replace function public.admin_users()
returns table (
  id uuid, full_name text, email text, whatsapp text, created_at timestamptz,
  plan text, price numeric, paid_until date, notes text,
  last_activity timestamptz, shifts_count bigint, shifts_30d bigint
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'acesso negado' using errcode = '42501'; end if;
  return query
  select p.id, p.full_name, u.email::text, p.whatsapp, u.created_at,
         coalesce(s.plan, p.plan, 'free'), s.price, s.paid_until, s.notes,
         greatest(u.last_sign_in_at, max(sh.started_at)) as last_activity,
         count(sh.id) as shifts_count,
         count(sh.id) filter (where sh.started_at >= now() - interval '30 days') as shifts_30d
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.subscriptions s on s.user_id = p.id
  left join public.shifts sh on sh.user_id = p.id
  where p.id not in (select a.user_id from public.admins a) -- a conta de admin não entra na lista
  group by p.id, p.full_name, u.email, p.whatsapp, u.created_at, s.plan, p.plan, s.price, s.paid_until, s.notes, u.last_sign_in_at
  order by u.created_at desc;
end;
$$;

-- 5b) Registrar um pagamento: grava o histórico e AVANÇA o vencimento.
-- Se ainda estava em dia, soma a partir do vencimento atual (não perde dias);
-- se já tinha vencido, soma a partir de hoje.
create or replace function public.admin_register_payment(
  p_user uuid, p_plan text, p_amount numeric, p_months int default 1,
  p_method text default 'pix', p_note text default null
)
returns date
language plpgsql security definer set search_path = ''
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  base date;
  novo date;
begin
  if not public.is_admin() then raise exception 'acesso negado' using errcode = '42501'; end if;
  if p_plan not in ('standard', 'premium') then raise exception 'plano inválido'; end if;

  select greatest(coalesce(paid_until, hoje), hoje) into base from public.subscriptions where user_id = p_user;
  base := coalesce(base, hoje);
  novo := (base + make_interval(months => p_months))::date;

  insert into public.payments (user_id, plan, amount, months, method, note, created_by)
  values (p_user, p_plan, p_amount, p_months, p_method, p_note, (select auth.uid()));

  insert into public.subscriptions (user_id, plan, price, paid_until, updated_at)
  values (p_user, p_plan, round(p_amount / p_months, 2), novo, now())
  on conflict (user_id) do update
    set plan = excluded.plan, price = excluded.price, paid_until = excluded.paid_until, updated_at = now();

  -- O app lê o plano em profiles.plan (coluna protegida: só esta função muda).
  update public.profiles set plan = p_plan where id = p_user;
  return novo;
end;
$$;

-- 5c) Voltar para o grátis (cancelou ou não pagou).
create or replace function public.admin_set_free(p_user uuid, p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'acesso negado' using errcode = '42501'; end if;
  insert into public.subscriptions (user_id, plan, price, paid_until, notes, updated_at)
  values (p_user, 'free', null, null, p_note, now())
  on conflict (user_id) do update
    set plan = 'free', price = null, paid_until = null, notes = coalesce(p_note, public.subscriptions.notes), updated_at = now();
  update public.profiles set plan = 'free' where id = p_user;
end;
$$;

-- 5d) Pagamentos de um período (para a receita do mês e o histórico).
create or replace function public.admin_payments(p_from date, p_to date)
returns table (id bigint, user_id uuid, full_name text, plan text, amount numeric, months int, method text, paid_at date, note text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'acesso negado' using errcode = '42501'; end if;
  return query
  select pa.id, pa.user_id, pr.full_name, pa.plan, pa.amount, pa.months, pa.method, pa.paid_at, pa.note
  from public.payments pa join public.profiles pr on pr.id = pa.user_id
  where pa.paid_at between p_from and p_to
  order by pa.paid_at desc, pa.id desc;
end;
$$;

-- 6) Quem pode CHAMAR as funções ----------------------------------------
-- Visitante sem login: ninguém. Logado: pode chamar, mas a função barra quem não é admin.
revoke all on function public.is_admin() from public, anon;
revoke all on function public.admin_users() from public, anon;
revoke all on function public.admin_register_payment(uuid, text, numeric, int, text, text) from public, anon;
revoke all on function public.admin_set_free(uuid, text) from public, anon;
revoke all on function public.admin_payments(date, date) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_users() to authenticated;
grant execute on function public.admin_register_payment(uuid, text, numeric, int, text, text) to authenticated;
grant execute on function public.admin_set_free(uuid, text) to authenticated;
grant execute on function public.admin_payments(date, date) to authenticated;

-- 7) Tornar a SUA conta de gestor admin (rode depois de criar a conta no app).
--    Troque o e-mail abaixo pelo e-mail de admin e rode só esta parte:
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'SEU-EMAIL-DE-ADMIN@exemplo.com'
-- on conflict do nothing;
