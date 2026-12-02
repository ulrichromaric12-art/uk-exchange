-- Colonnes de cours pour les ventes crypto.
-- Quantité : crypto_amount (déjà là). Versement XOF : payout (déjà là).
-- usd_price = cours du marché en dollars pour 1 unité, utilisé au moment de la demande.
-- usd_amount = quantité × usd_price.
-- Nullables : les cartes cadeaux et les anciennes lignes n'ont pas ces valeurs.
-- À exécuter après 20261202010000_enable_rls_and_admin_auth.sql.

alter table public.transactions add column if not exists usd_price numeric;
alter table public.transactions add column if not exists usd_amount numeric;

comment on column public.transactions.usd_price is
  'Cours USD du marché pour 1 unité de crypto, figé à la création de la demande.';
comment on column public.transactions.usd_amount is
  'Valeur en dollars : crypto_amount × usd_price.';

grant insert (usd_price, usd_amount) on table public.transactions to anon, authenticated;
