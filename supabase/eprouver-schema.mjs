/**
 * Éprouve le schéma de LuxPrint sur un vrai Postgres (PGlite, en mémoire), sans Docker ni projet Supabase.
 *
 *   node supabase/eprouver-schema.mjs
 *
 * Supabase fournit `auth.users`, `auth.uid()`, les rôles `anon`/`authenticated` et le schéma `storage` :
 * on les simule au plus près, puis on applique 0001 (paquet @luxflow/contacts) et 0002, et on vérifie
 * que chaque garde-fou MORD : une règle qui ne refuse jamais rien ne prouve rien.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';

const ici = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const migration0001 = join(dirname(require.resolve('@luxflow/contacts/package.json')), 'migrations/0001_contacts_et_demandes.sql');

const db = new PGlite();

// ─── Ce que Supabase fournit ─────────────────────────────────────────────────
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select string_to_array(name, '/') $$;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
`);

await db.exec(readFileSync(migration0001, 'utf8'));
await db.exec(readFileSync(join(ici, 'migrations/0002_commerce.sql'), 'utf8'));
await db.exec(`
  grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
  grant usage on all sequences in schema public to authenticated, service_role;
`);
// Rejouer la migration ne doit rien casser (if not exists, drop … if exists).
await db.exec(readFileSync(join(ici, 'migrations/0002_commerce.sql'), 'utf8'));

let echecs = 0;
const ok = (nom) => console.log(`  ✓ ${nom}`);
const ko = (nom, detail) => { echecs++; console.log(`  ✗ ${nom}${detail ? ` — ${detail}` : ''}`); };

async function refuse(nom, sql, params = []) {
  try { await db.query(sql, params); ko(nom, 'accepté'); }
  catch { ok(nom); }
}
async function accepte(nom, sql, params = []) {
  try { const r = await db.query(sql, params); ok(nom); return r; }
  catch (e) { ko(nom, e.message); return null; }
}
async function enTantQue(userId, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
}

const { rows: [{ id: alice }] } = await db.query(`insert into auth.users (email) values ('alice@exemple.lu') returning id`);
const { rows: [{ id: bob }] } = await db.query(`insert into auth.users (email) values ('bob@exemple.lu') returning id`);

console.log('Commandes');
const total = `insert into public.commandes (email_client, sous_total_cents, port_cents, taxe_cents, total_cents) values ('a@b.lu', 1000, 500, 0, $1) returning id, numero`;
await refuse('un total incohérent est refusé', total, [1400]);
const c = await accepte('un total cohérent est accepté', total, [1500]);
const commande = c?.rows[0];
if (commande && /^LP-\d{5,}$/.test(commande.numero)) ok(`numéro de commande « ${commande.numero} »`); else ko('numéro de commande', commande?.numero);
await refuse('aucune fabrication Printful avant paiement',
  `update public.commandes set printful_commande_id = 'pf_1' where id = $1`, [commande?.id]);
await accepte('fabrication permise une fois payée',
  `update public.commandes set paiement = 'payee', payee_le = now(), printful_commande_id = 'pf_1' where id = $1`, [commande?.id]);
await refuse('remboursement au-delà du total refusé',
  `update public.commandes set rembourse_cents = 1600 where id = $1`, [commande?.id]);
await refuse('encaissement Stripe en double refusé', `
  with a as (insert into public.commandes (email_client, sous_total_cents, total_cents, stripe_paiement_id) values ('x@y.lu', 1, 1, 'pi_1') returning 1)
  insert into public.commandes (email_client, sous_total_cents, total_cents, stripe_paiement_id) values ('x@y.lu', 1, 1, 'pi_1')`);
await refuse('n° de TVA mal formé refusé',
  `insert into public.commandes (email_client, sous_total_cents, total_cents, numero_tva) values ('a@b.lu', 1, 1, 'lu 123')`);
await accepte('n° de TVA LU accepté',
  `insert into public.commandes (email_client, sous_total_cents, total_cents, numero_tva, societe) values ('a@b.lu', 1, 1, 'LU12345678', 'Maison Lumen')`);

console.log('Panier');
await accepte('un panier ouvert', `insert into public.paniers (user_id) values ($1)`, [alice]);
await refuse('un seul panier ouvert par personne', `insert into public.paniers (user_id) values ($1)`, [alice]);

console.log('Accès (RLS)');
await db.query(`update public.commandes set user_id = $1 where id = $2`, [alice, commande?.id]);
await enTantQue(alice, async () => {
  const r = await db.query(`select id from public.commandes`);
  r.rows.length === 1 ? ok('le client voit sa commande, et elle seule') : ko('le client voit sa commande', `${r.rows.length} lignes`);
  const m = await db.query(`update public.commandes set paiement = 'payee' where id = $1 returning id`, [commande?.id]).catch(() => ({ rows: [] }));
  m.rows.length === 0 ? ok('le client ne peut pas se déclarer payé (aucune ligne modifiée)') : ko('le client s\'est déclaré payé');
  const offre = await db.query(`select * from public.produits_offerts`);
  offre.rows.length === 0 ? ok('la marge (produits_offerts) est illisible du navigateur') : ko('marge lisible');
});
await enTantQue(bob, async () => {
  const r = await db.query(`select id from public.commandes`);
  r.rows.length === 0 ? ok('un autre client ne voit rien') : ko('un autre client voit', `${r.rows.length} lignes`);
});

console.log('Commande d\'équipe');
const ce = (await db.query(
  `insert into public.commandes_equipe (user_id, titre, printful_produit_id, tailles_proposees) values ($1, 'Sweat de l''atelier', 146, '["S","M","L"]') returning id`, [alice])).rows[0].id;
await refuse('pas de collecte sans lien', `update public.commandes_equipe set statut = 'collecte' where id = $1`, [ce]);
await refuse('une empreinte de jeton mal formée est refusée', `update public.commandes_equipe set jeton_empreinte = 'abc' where id = $1`, [ce]);
await accepte('collecte ouverte avec un lien et une date limite',
  `update public.commandes_equipe set statut = 'collecte', jeton_empreinte = repeat('a', 64), date_limite = now() + interval '7 days' where id = $1`, [ce]);
await accepte('un participant s\'ajoute par le lien',
  `insert into public.participants_equipe (commande_equipe_id, nom, taille, source) values ($1, 'Camille', 'M', 'lien')`, [ce]);
await enTantQue(bob, async () => {
  const r = await db.query(`select id from public.participants_equipe`);
  r.rows.length === 0 ? ok('un tiers ne voit pas les participants') : ko('un tiers voit les participants');
});
await enTantQue(alice, async () => {
  const r = await db.query(`select id from public.participants_equipe`);
  r.rows.length === 1 ? ok('le responsable voit ses participants') : ko('le responsable voit', `${r.rows.length}`);
  await refuse('le responsable ne peut pas marquer « commandee » lui-même',
    `update public.commandes_equipe set statut = 'commandee' where id = '${ce}'`);
});
await db.query(`update public.commandes_equipe set date_limite = now() - interval '1 minute' where id = $1`, [ce]);
await refuse('date limite passée : le lien n\'ajoute plus personne',
  `insert into public.participants_equipe (commande_equipe_id, nom, taille, source) values ($1, 'Lou', 'S', 'lien')`, [ce]);
await accepte('… mais le responsable peut encore compléter',
  `insert into public.participants_equipe (commande_equipe_id, nom, taille, source) values ($1, 'Lou', 'S', 'responsable')`, [ce]);
await db.query(`update public.commandes_equipe set statut = 'close' where id = $1`, [ce]);
await refuse('commande close : plus aucun ajout',
  `insert into public.participants_equipe (commande_equipe_id, nom, taille) values ($1, 'Noé', 'L')`, [ce]);
await refuse('commande close : plus aucune modification',
  `update public.participants_equipe set taille = 'XL' where commande_equipe_id = $1`, [ce]);
await refuse('remise de palier au-delà de 100 % refusée',
  `insert into public.paliers_equipe (quantite_min, remise_marge_pct) values (10, 150)`);

console.log(echecs === 0 ? '\nSchéma éprouvé : tous les garde-fous mordent.' : `\n${echecs} échec(s).`);
process.exit(echecs === 0 ? 0 : 1);
