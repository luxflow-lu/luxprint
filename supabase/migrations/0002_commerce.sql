-- LuxPrint — le commerce : créations, fichiers, adresses, panier, commandes, commande d'équipe.
--
-- Porté le 07/12/2026 des migrations 032, 033, 034, 035 et 066 de MUZIMERCH (avnir-studio-core),
-- par recopie : LuxPrint a SA base (projet Supabase « luxprint »), jamais celle d'AVNIR-Studio.
-- La 0001 est celle de @luxflow/contacts (contacts et demandes des formulaires).
-- Noms de tables et de colonnes en français, comme la 0001.
--
-- ⛔ NON APPLIQUÉE au 07/12 : le projet Supabase n'existe pas encore.
--
-- Les règles qui ont fait leurs preuves dans MUZIMERCH, gardées telles quelles :
--   • le PANIER ne stocke aucun prix : il est recalculé au tarif Printful du moment ;
--   • la COMMANDE fige tout (nom, prix, coût, marge, fichiers) ;
--   • aucune fabrication avant paiement : `printful_commande_id` exige `paiement in ('payee','remboursee')` ;
--   • total cohérent, remboursement borné, encaissement Stripe idempotent (identifiant unique) ;
--   • la commande est en LECTURE SEULE pour le client : création, encaissement et suivi passent
--     par le rôle de service, sinon un client pourrait se déclarer payé.

create or replace function public.modifie_le() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.modifie_le := now();
  return new;
end;
$$;

-- ─── Le catalogue proposé ────────────────────────────────────────────────────
-- Ce que LuxPrint choisit de vendre parmi le catalogue Printful Europe, et à quelle marge.
-- Donnée d'exploitation : AUCUNE politique, rôle de service seul (la marge ne se lit pas du navigateur).
create table if not exists public.produits_offerts (
  printful_produit_id      integer primary key,
  offert                   boolean not null default true,
  marge_pct                numeric(5,2) not null default 20 check (marge_pct >= 0 and marge_pct <= 1000),
  emplacements_autorises   jsonb not null default '[]'::jsonb check (jsonb_typeof(emplacements_autorises) = 'array'),
  ordre                    integer not null default 0,
  cree_le                  timestamptz not null default now(),
  modifie_le               timestamptz not null default now()
);

-- ─── Les fichiers du client (bibliothèque, 500 Mo par compte) ─────────────────
create table if not exists public.fichiers (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  chemin          text not null unique,
  url             text not null,
  nom             text not null default 'image',
  mime            text not null check (mime in ('image/png','image/jpeg','image/webp','image/gif')),
  octets          integer not null check (octets > 0),
  largeur         integer check (largeur is null or largeur > 0),
  hauteur         integer check (hauteur is null or hauteur > 0),
  sha256          text,
  cree_le         timestamptz not null default now()
);
create index if not exists fichiers_user_idx on public.fichiers (user_id, cree_le desc);
create index if not exists fichiers_user_sha_idx on public.fichiers (user_id, sha256);

-- ─── Les créations (un produit personnalisé : variante + tous ses emplacements) ─
create table if not exists public.creations (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid references auth.users(id) on delete set null,
  printful_produit_id   integer not null,
  printful_variante_id  integer not null,
  fichiers_impression   jsonb not null default '[]'::jsonb check (jsonb_typeof(fichiers_impression) = 'array'),
  calques               jsonb not null default '{}'::jsonb check (jsonb_typeof(calques) = 'object'),
  enregistree           boolean not null default false,
  nom                   text check (nom is null or char_length(nom) <= 120),
  gamme_id              uuid,
  apercu_tache_id       text,
  apercu_statut         text not null default 'en_attente' check (apercu_statut in ('en_attente','pret','echec')),
  apercu_images         jsonb not null default '[]'::jsonb,
  cree_le               timestamptz not null default now(),
  modifie_le            timestamptz not null default now()
);
create index if not exists creations_user_idx on public.creations (user_id, cree_le desc);
create index if not exists creations_enregistrees_idx on public.creations (user_id, modifie_le desc) where enregistree;
create index if not exists creations_gamme_idx on public.creations (user_id, gamme_id, modifie_le desc) where gamme_id is not null;

-- ─── Les adresses ────────────────────────────────────────────────────────────
create table if not exists public.adresses (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  nom_complet   text not null,
  societe       text,
  ligne1        text not null,
  ligne2        text,
  ville         text not null,
  region        text,
  code_postal   text not null,
  pays          text not null check (char_length(pays) = 2),
  telephone     text,
  email         text,
  par_defaut    boolean not null default false,
  cree_le       timestamptz not null default now(),
  modifie_le    timestamptz not null default now()
);
create index if not exists adresses_user_idx on public.adresses (user_id, cree_le desc);
create unique index if not exists adresses_un_defaut_uidx on public.adresses (user_id) where par_defaut;

-- ─── Le panier (sans prix) ───────────────────────────────────────────────────
create table if not exists public.paniers (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  statut      text not null default 'ouvert' check (statut in ('ouvert','commande','abandonne')),
  cree_le     timestamptz not null default now(),
  modifie_le  timestamptz not null default now()
);
create unique index if not exists paniers_un_ouvert_uidx on public.paniers (user_id) where statut = 'ouvert';

create table if not exists public.lignes_panier (
  id           uuid primary key default gen_random_uuid(),
  panier_id    uuid not null references public.paniers(id) on delete cascade,
  creation_id  uuid not null references public.creations(id) on delete cascade,
  quantite     integer not null default 1 check (quantite > 0 and quantite <= 99),
  cree_le      timestamptz not null default now(),
  unique (panier_id, creation_id)
);
create index if not exists lignes_panier_panier_idx on public.lignes_panier (panier_id);

-- ─── La commande d'équipe ────────────────────────────────────────────────────
-- Un responsable prépare un produit et un design, puis saisit les personnes (niveau 1) ou partage
-- un lien de collecte où chacun donne son nom et sa taille (niveau 2). À la clôture, elle devient
-- UNE commande, payée une fois, avec une facture au nom de la société.
--
-- Le lien porte un jeton aléatoire ; la base n'en garde que l'empreinte (sha256, hex), pour qu'une
-- fuite de la base ne donne pas les liens. Les participants n'ont pas de compte : ils écrivent
-- par une route serveur (rôle de service), jamais directement.
create table if not exists public.commandes_equipe (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null references auth.users(id) on delete cascade,
  titre                   text not null check (char_length(titre) between 1 and 120),
  creation_id             uuid references public.creations(id) on delete set null,
  printful_produit_id     integer not null,
  coloris                 text,
  tailles_proposees       jsonb not null default '[]'::jsonb check (jsonb_typeof(tailles_proposees) = 'array'),
  saisie                  text not null default 'personne' check (saisie in ('personne','taille')),
  texte_nominatif         boolean not null default false,
  texte_nominatif_libelle text check (texte_nominatif_libelle is null or char_length(texte_nominatif_libelle) <= 60),
  livraison               text not null default 'groupee' check (livraison in ('groupee','individuelle')),
  jeton_empreinte         text unique check (jeton_empreinte is null or jeton_empreinte ~ '^[0-9a-f]{64}$'),
  date_limite             timestamptz,
  message_participants    text check (message_participants is null or char_length(message_participants) <= 1000),
  statut                  text not null default 'brouillon'
    check (statut in ('brouillon','collecte','close','commandee','annulee')),
  commande_id             uuid,
  cree_le                 timestamptz not null default now(),
  modifie_le              timestamptz not null default now(),
  constraint commandes_equipe_collecte_a_un_lien
    check (statut <> 'collecte' or jeton_empreinte is not null)
);
create index if not exists commandes_equipe_user_idx on public.commandes_equipe (user_id, cree_le desc);

create table if not exists public.participants_equipe (
  id                  uuid primary key default gen_random_uuid(),
  commande_equipe_id  uuid not null references public.commandes_equipe(id) on delete cascade,
  nom                 text check (nom is null or char_length(nom) between 1 and 80),
  taille              text not null check (char_length(taille) between 1 and 12),
  quantite            integer not null default 1 check (quantite > 0 and quantite <= 99),
  texte_nominatif     text check (texte_nominatif is null or char_length(texte_nominatif) <= 40),
  email               text check (email is null or (email = lower(email) and char_length(email) between 3 and 254)),
  adresse             jsonb check (adresse is null or jsonb_typeof(adresse) = 'object'),
  source              text not null default 'responsable' check (source in ('responsable','lien','import')),
  cree_le             timestamptz not null default now(),
  modifie_le          timestamptz not null default now()
);
create index if not exists participants_equipe_commande_idx on public.participants_equipe (commande_equipe_id, cree_le);

-- Un participant ne s'ajoute ni ne se modifie quand la commande n'est plus ouverte : la date limite
-- passée ou la clôture figent la liste, même si une route se trompe.
create or replace function public.participants_equipe_liste_ouverte() returns trigger
language plpgsql set search_path = '' as $$
declare
  ce record;
begin
  select statut, date_limite into ce from public.commandes_equipe
   where id = coalesce(new.commande_equipe_id, old.commande_equipe_id);
  if ce.statut not in ('brouillon','collecte') then
    raise exception 'commande d''équipe close : la liste ne change plus' using errcode = 'check_violation';
  end if;
  if tg_op <> 'DELETE' and coalesce(new.source, 'responsable') = 'lien'
     and ce.date_limite is not null and now() > ce.date_limite then
    raise exception 'date limite passée' using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists participants_equipe_liste_ouverte on public.participants_equipe;
create trigger participants_equipe_liste_ouverte
  before insert or update or delete on public.participants_equipe
  for each row execute function public.participants_equipe_liste_ouverte();

-- Paliers de prix dégressif : la remise porte sur NOTRE marge, jamais sous le coût Printful.
-- Rôle de service seul (lecture publique par une route, qui les affiche).
create table if not exists public.paliers_equipe (
  quantite_min     integer primary key check (quantite_min >= 1),
  remise_marge_pct numeric(5,2) not null check (remise_marge_pct >= 0 and remise_marge_pct <= 100)
);

-- ─── Les commandes ───────────────────────────────────────────────────────────
create sequence if not exists public.commandes_numero_seq start 10001;

create table if not exists public.commandes (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid references auth.users(id) on delete set null,
  panier_id              uuid references public.paniers(id) on delete set null,
  commande_equipe_id     uuid references public.commandes_equipe(id) on delete set null,
  email_client           text not null,
  numero                 text unique not null default ('LP-' || nextval('public.commandes_numero_seq')),
  -- Achat d'entreprise : facture avec TVA. Le numéro est vérifié par VIES ; `tva_verifiee` garde le
  -- résultat de la vérification au moment de la commande (VIES peut être indisponible).
  societe                text,
  numero_tva             text check (numero_tva is null or numero_tva ~ '^[A-Z]{2}[0-9A-Z+*.]{2,13}$'),
  tva_verifiee           boolean,
  sous_total_cents       integer not null check (sous_total_cents >= 0),
  port_cents             integer not null default 0 check (port_cents >= 0),
  taxe_cents             integer not null default 0 check (taxe_cents >= 0),
  remise_cents           integer not null default 0 check (remise_cents >= 0),
  total_cents            integer not null check (total_cents >= 0),
  devise                 text not null default 'EUR',
  stripe_paiement_id     text unique,
  paiement               text not null default 'en_attente'
    check (paiement in ('en_attente','payee','refusee','remboursee','abandonnee')),
  payee_le               timestamptz,
  rembourse_cents        integer not null default 0 check (rembourse_cents >= 0),
  printful_commande_id   text unique,
  fabrication            text not null default 'aucune'
    check (fabrication in ('aucune','brouillon','confirmee','fabriquee','expediee','annulee','echec')),
  livraison              jsonb,
  mode_livraison         text,
  numero_suivi           text,
  url_suivi              text,
  expediee_le            timestamptz,
  cree_le                timestamptz not null default now(),
  modifie_le             timestamptz not null default now(),
  constraint commandes_total_coherent
    check (total_cents = sous_total_cents + port_cents + taxe_cents - remise_cents),
  constraint commandes_remboursement_borne
    check (rembourse_cents <= total_cents),
  constraint commandes_fabrication_apres_paiement
    check (printful_commande_id is null or paiement in ('payee','remboursee'))
);
create index if not exists commandes_user_idx on public.commandes (user_id, cree_le desc);
create index if not exists commandes_paiement_idx on public.commandes (paiement, cree_le desc);

alter table public.commandes_equipe
  drop constraint if exists commandes_equipe_commande_fk;
alter table public.commandes_equipe
  add constraint commandes_equipe_commande_fk
  foreign key (commande_id) references public.commandes(id) on delete set null;

create table if not exists public.lignes_commande (
  id                     uuid primary key default gen_random_uuid(),
  commande_id            uuid not null references public.commandes(id) on delete cascade,
  creation_id            uuid references public.creations(id) on delete set null,
  participant_id         uuid references public.participants_equipe(id) on delete set null,
  printful_produit_id    integer not null,
  printful_variante_id   integer not null,
  nom_produit            text not null,
  libelle_variante       text,
  -- Pour une commande d'équipe : le nom de la personne, imprimé sur le bordereau de la ligne.
  destinataire           text,
  vignette_url           text,
  fichiers_impression    jsonb not null default '[]'::jsonb,
  quantite               integer not null default 1 check (quantite > 0),
  prix_unitaire_cents    integer not null check (prix_unitaire_cents >= 0),
  cout_produit_cents     integer check (cout_produit_cents >= 0),
  cout_impression_cents  integer not null default 0 check (cout_impression_cents >= 0),
  marge_pct              numeric(5,2),
  remise_marge_pct       numeric(5,2) not null default 0,
  cree_le                timestamptz not null default now()
);
create index if not exists lignes_commande_commande_idx on public.lignes_commande (commande_id);

-- ─── Horodatage ──────────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['produits_offerts','creations','adresses','paniers','commandes_equipe',
                           'participants_equipe','commandes'] loop
    execute format('drop trigger if exists %I_modifie_le on public.%I', t, t);
    execute format('create trigger %I_modifie_le before update on public.%I
                    for each row execute function public.modifie_le()', t, t);
  end loop;
end $$;

-- ─── Accès (RLS) ─────────────────────────────────────────────────────────────
alter table public.produits_offerts     enable row level security;
alter table public.fichiers             enable row level security;
alter table public.creations            enable row level security;
alter table public.adresses             enable row level security;
alter table public.paniers              enable row level security;
alter table public.lignes_panier        enable row level security;
alter table public.commandes_equipe     enable row level security;
alter table public.participants_equipe  enable row level security;
alter table public.paliers_equipe       enable row level security;
alter table public.commandes            enable row level security;
alter table public.lignes_commande      enable row level security;

-- produits_offerts, paliers_equipe : aucune politique (rôle de service seul).

drop policy if exists fichiers_les_siens on public.fichiers;
create policy fichiers_les_siens on public.fichiers
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists creations_les_siennes on public.creations;
create policy creations_les_siennes on public.creations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists adresses_les_siennes on public.adresses;
create policy adresses_les_siennes on public.adresses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists paniers_le_sien on public.paniers;
create policy paniers_le_sien on public.paniers
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists lignes_panier_du_sien on public.lignes_panier;
create policy lignes_panier_du_sien on public.lignes_panier
  for all
  using (exists (select 1 from public.paniers p where p.id = panier_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.paniers p where p.id = panier_id and p.user_id = auth.uid()));

-- Le responsable gère sa commande d'équipe et ses participants, sauf le statut « commandee »,
-- qui ne s'écrit que par le rôle de service (au paiement).
drop policy if exists commandes_equipe_les_siennes on public.commandes_equipe;
create policy commandes_equipe_les_siennes on public.commandes_equipe
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id and statut <> 'commandee' and commande_id is null);

drop policy if exists participants_equipe_du_responsable on public.participants_equipe;
create policy participants_equipe_du_responsable on public.participants_equipe
  for all
  using (exists (select 1 from public.commandes_equipe c where c.id = commande_equipe_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.commandes_equipe c where c.id = commande_equipe_id and c.user_id = auth.uid()));

drop policy if exists commandes_lecture_les_siennes on public.commandes;
create policy commandes_lecture_les_siennes on public.commandes
  for select using (auth.uid() = user_id);

drop policy if exists lignes_commande_lecture on public.lignes_commande;
create policy lignes_commande_lecture on public.lignes_commande
  for select
  using (exists (select 1 from public.commandes c where c.id = commande_id and c.user_id = auth.uid()));

-- ─── Stockage des fichiers ───────────────────────────────────────────────────
-- Public en lecture : Printful va chercher le fichier d'impression par son URL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fichiers', 'fichiers', true, 26214400, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists fichiers_lecture_publique on storage.objects;
create policy fichiers_lecture_publique on storage.objects
  for select using (bucket_id = 'fichiers');

drop policy if exists fichiers_ecriture_dans_son_dossier on storage.objects;
create policy fichiers_ecriture_dans_son_dossier on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fichiers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists fichiers_suppression_dans_son_dossier on storage.objects;
create policy fichiers_suppression_dans_son_dossier on storage.objects
  for delete to authenticated
  using (bucket_id = 'fichiers' and (storage.foldername(name))[1] = auth.uid()::text);
