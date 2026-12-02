-- UK Exchange — RLS, droits minimum et comptes administrateurs.
--
-- À exécuter en une fois dans le SQL Editor Supabase (rôle postgres) ou via
-- `supabase db push`. Ne rien lancer avec la clé service_role depuis le navigateur.
-- Le script est réexécutable : un échec se relance après correction.
--
-- Ensuite, à faire à la main :
--   1. Authentication → Users → Add user (e-mail + mot de passe, Auto Confirm).
--   2. insert into public.admins (user_id) values ('UUID-DE-CET-UTILISATEUR');
--   3. Révoquer / régénérer la clé service_role : elle a été publiée dans le code client
--      et reste dans l'historique git. RLS ne la bloque pas tant qu'elle a des GRANT.
--      Cette migration retire ses GRANT sur transactions, rates et admins.
--   4. Renseigner VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY (clé anon seulement).
--
-- Les codes cadeaux restent en clair : l'admin doit pouvoir les utiliser.
-- Seul un administrateur authentifié peut les lire.

create table if not exists public.transactions (
  id bigint generated always as identity primary key,
  ref text not null,
  product text not null,
  country text,
  denomination numeric,
  crypto_amount numeric,
  payout numeric,
  pay_method text,
  contact text,
  card_code text,
  status text not null default 'en_attente',
  created_at timestamptz not null default now(),
  constraint transactions_status_check check (status in ('en_attente', 'validee', 'annulee'))
);

create table if not exists public.rates (
  id bigint generated always as identity primary key,
  product text not null,
  country_code text not null default '',
  rate numeric not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.transactions alter column status set default 'en_attente';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'transactions_status_check'
      and conrelid = 'public.transactions'::regclass
  ) then
    if exists (
      select 1
      from public.transactions
      where status is null
         or status not in ('en_attente', 'validee', 'annulee')
    ) then
      raise exception 'transactions.status contient une valeur inattendue. Corrigez-la puis relancez la migration.';
    end if;
    alter table public.transactions
      add constraint transactions_status_check
      check (status in ('en_attente', 'validee', 'annulee'));
  end if;
end $$;

create unique index if not exists transactions_ref_uidx on public.transactions (ref);
create index if not exists transactions_created_at_idx on public.transactions (created_at desc);

-- Un taux crypto est stocké avec country_code vide pour que l'upsert ait une clé stable.
delete from public.rates as older
using public.rates as newer
where older.ctid < newer.ctid
  and older.product = newer.product
  and coalesce(older.country_code, '') = coalesce(newer.country_code, '');

update public.rates set country_code = '' where country_code is null;
alter table public.rates alter column country_code set default '';
alter table public.rates alter column country_code set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'rates_product_country_key'
      and conrelid = 'public.rates'::regclass
  ) then
    alter table public.rates
      add constraint rates_product_country_key unique (product, country_code);
  end if;
end $$;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admins
    where user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_admin() from public, anon, authenticated, service_role;
grant execute on function private.is_admin() to authenticated;

create or replace function public.am_i_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.is_admin();
$$;

revoke all on function public.am_i_admin() from public, anon, authenticated, service_role;
grant execute on function public.am_i_admin() to authenticated;

comment on function private.is_admin() is
  'Vrai si auth.uid() est dans public.admins. SECURITY DEFINER, schéma non exposé.';

alter table public.transactions enable row level security;
alter table public.transactions force row level security;
alter table public.rates enable row level security;
alter table public.rates force row level security;
alter table public.admins enable row level security;
alter table public.admins force row level security;

drop policy if exists transactions_insert_public on public.transactions;
create policy transactions_insert_public
  on public.transactions
  for insert
  to anon, authenticated
  with check (status = 'en_attente');

drop policy if exists transactions_select_admin on public.transactions;
create policy transactions_select_admin
  on public.transactions
  for select
  to authenticated
  using ((select private.is_admin()));

drop policy if exists transactions_update_admin on public.transactions;
create policy transactions_update_admin
  on public.transactions
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists rates_select_public on public.rates;
create policy rates_select_public
  on public.rates
  for select
  to anon, authenticated
  using (true);

drop policy if exists rates_insert_admin on public.rates;
create policy rates_insert_admin
  on public.rates
  for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists rates_update_admin on public.rates;
create policy rates_update_admin
  on public.rates
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Aucune politique de lecture sur admins : la table n'est pas dans l'API.
-- postgres (bypassrls) lit la table via private.is_admin().

revoke all on table public.transactions from public, anon, authenticated, service_role;
revoke all on table public.rates from public, anon, authenticated, service_role;
revoke all on table public.admins from public, anon, authenticated, service_role;

grant insert (
  ref,
  product,
  country,
  denomination,
  crypto_amount,
  payout,
  pay_method,
  contact,
  card_code,
  status
) on table public.transactions to anon, authenticated;

grant select on table public.transactions to authenticated;
grant update (status) on table public.transactions to authenticated;

grant select on table public.rates to anon, authenticated;
grant insert (product, country_code, rate) on table public.rates to authenticated;
grant update (product, country_code, rate) on table public.rates to authenticated;

grant usage, select on all sequences in schema public to anon, authenticated;

-- Pour un backend de confiance uniquement, après rotation de la clé secrète :
-- grant select, insert, update, delete on public.transactions to service_role;
-- grant select, insert, update, delete on public.rates to service_role;
