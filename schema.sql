-- Cartes de visite QR : base de données
-- Le client (porteur de carte) n'a pas de compte : il passe par son lien secret (slug + clé).
-- L'admin se connecte (Supabase Auth) et ne voit que les cartes, pas les prospects.

create table if not exists public.cartes (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  cle text not null default left(replace(gen_random_uuid()::text, '-', ''), 20),
  actif boolean not null default true,
  prenom text not null default '', nom text not null default '',
  poste text not null default '', societe text not null default '',
  telephone text not null default '', whatsapp text not null default '',
  email text not null default '', site text not null default '', adresse text not null default '',
  couleur text not null default '#3f4441' check (couleur ~ '^#[0-9a-fA-F]{6}$'),
  inverse boolean not null default false,
  logo text not null default '' check (length(logo) < 300000),
  cree_le timestamptz not null default now(),
  modifie_le timestamptz not null default now()
);

create table if not exists public.scans (
  id bigserial primary key,
  carte_id uuid not null references public.cartes on delete cascade,
  cree_le timestamptz not null default now()
);
create index if not exists scans_carte on public.scans (carte_id, id desc);

create table if not exists public.prospects (
  id bigserial primary key,
  carte_id uuid not null references public.cartes on delete cascade,
  nom text not null default '', telephone text not null default '', societe text not null default '',
  email text not null default '', besoin text not null default '', note text not null default '',
  cree_le timestamptz not null default now()
);
create index if not exists prospects_carte on public.prospects (carte_id, id desc);

create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);

alter table public.cartes enable row level security;
alter table public.scans enable row level security;
alter table public.prospects enable row level security;
alter table public.admins enable row level security;

-- Personne n'accède aux tables en direct, sauf l'admin sur les cartes.
revoke all on public.cartes, public.scans, public.prospects, public.admins from anon, authenticated;
grant select, insert, update, delete on public.cartes to authenticated;
grant select on public.admins to authenticated;

create or replace function public.est_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

drop policy if exists admin_cartes on public.cartes;
create policy admin_cartes on public.cartes for all to authenticated
  using (public.est_admin()) with check (public.est_admin());
drop policy if exists moi_admin on public.admins;
create policy moi_admin on public.admins for select to authenticated using (user_id = auth.uid());

-- Le tout premier compte qui le demande devient admin ; ensuite plus personne.
create or replace function public.devenir_admin() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  if not exists (select 1 from public.admins) then
    insert into public.admins (user_id) values (auth.uid());
  end if;
  return public.est_admin();
end $$;

-- Champs visibles par tout le monde (page publique)
create or replace function public._publique(c public.cartes) returns json
language sql immutable as $$
  select json_build_object('slug', c.slug, 'prenom', c.prenom, 'nom', c.nom, 'poste', c.poste, 'societe', c.societe,
    'telephone', c.telephone, 'whatsapp', c.whatsapp, 'email', c.email, 'site', c.site, 'adresse', c.adresse,
    'couleur', c.couleur, 'inverse', c.inverse, 'logo', c.logo)
$$;

create or replace function public.carte_publique(p_slug text) returns json
language sql stable security definer set search_path = public as $$
  select case when c.actif then public._publique(c) else json_build_object('inactif', true) end
  from public.cartes c where c.slug = p_slug
$$;

-- Appelée par la page ouverte au scan : note le scan (un par 5 s au plus) et renvoie la carte.
create or replace function public.noter_scan(p_slug text) returns json
language plpgsql security definer set search_path = public as $$
declare c public.cartes;
begin
  select * into c from public.cartes where slug = p_slug;
  if not found then return null; end if;
  if not c.actif then return json_build_object('inactif', true); end if;
  if not exists (select 1 from public.scans where carte_id = c.id and cree_le > now() - interval '5 seconds') then
    insert into public.scans (carte_id) values (c.id);
  end if;
  return public._publique(c);
end $$;

-- Lien secret du client
create or replace function public._carte(p_slug text, p_cle text) returns public.cartes
language sql stable security definer set search_path = public as $$
  select * from public.cartes where slug = p_slug and cle = p_cle and length(p_cle) >= 12
$$;

create or replace function public.ma_carte(p_slug text, p_cle text) returns json
language plpgsql security definer set search_path = public as $$
declare c public.cartes;
begin
  c := public._carte(p_slug, p_cle);
  if c.id is null then return null; end if;
  if not c.actif then return json_build_object('inactif', true); end if;
  return (public._publique(c)::jsonb || jsonb_build_object('dernier',
    coalesce((select max(id) from public.scans where carte_id = c.id), 0)))::json;
end $$;

create or replace function public.modifier_ma_carte(p_slug text, p_cle text, d jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare c public.cartes;
begin
  c := public._carte(p_slug, p_cle);
  if c.id is null or not c.actif then return null; end if;
  update public.cartes set
    prenom = left(coalesce(d->>'prenom', prenom), 60), nom = left(coalesce(d->>'nom', nom), 60),
    poste = left(coalesce(d->>'poste', poste), 80), societe = left(coalesce(d->>'societe', societe), 80),
    telephone = left(coalesce(d->>'telephone', telephone), 30), whatsapp = left(coalesce(d->>'whatsapp', whatsapp), 30),
    email = left(coalesce(d->>'email', email), 120), site = left(coalesce(d->>'site', site), 200),
    adresse = left(coalesce(d->>'adresse', adresse), 200),
    couleur = case when coalesce(d->>'couleur', '') ~ '^#[0-9a-fA-F]{6}$' then d->>'couleur' else couleur end,
    inverse = coalesce((d->>'inverse')::boolean, inverse),
    logo = case when d ? 'logo' and length(coalesce(d->>'logo', '')) < 300000 then coalesce(d->>'logo', '') else logo end,
    modifie_le = now()
  where id = c.id returning * into c;
  return public._publique(c);
end $$;

create or replace function public.dernier_scan(p_slug text, p_cle text, p_apres bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare c public.cartes; s public.scans;
begin
  c := public._carte(p_slug, p_cle);
  if c.id is null or not c.actif then return null; end if;
  select * into s from public.scans where carte_id = c.id and id > p_apres order by id desc limit 1;
  if not found then return '{}'::json; end if;
  return json_build_object('id', s.id, 'heure', to_char(s.cree_le at time zone 'Africa/Algiers', 'HH24:MI'));
end $$;

create or replace function public.ajouter_prospect(p_slug text, p_cle text, d jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare c public.cartes; n bigint;
begin
  c := public._carte(p_slug, p_cle);
  if c.id is null or not c.actif then return null; end if;
  insert into public.prospects (carte_id, nom, telephone, societe, email, besoin, note)
  values (c.id, left(coalesce(d->>'nom', ''), 80), left(coalesce(d->>'telephone', ''), 30), left(coalesce(d->>'societe', ''), 120),
          left(coalesce(d->>'email', ''), 120), left(coalesce(d->>'besoin', ''), 200), left(coalesce(d->>'note', ''), 1000))
  returning id into n;
  return n;
end $$;

create or replace function public.mes_prospects(p_slug text, p_cle text) returns json
language plpgsql stable security definer set search_path = public as $$
declare c public.cartes;
begin
  c := public._carte(p_slug, p_cle);
  if c.id is null then return null; end if;
  return coalesce((select json_agg(json_build_object('id', p.id, 'nom', p.nom, 'telephone', p.telephone, 'societe', p.societe,
    'email', p.email, 'besoin', p.besoin, 'note', p.note, 'le', p.cree_le) order by p.id desc)
    from public.prospects p where p.carte_id = c.id), '[]'::json);
end $$;

create or replace function public.supprimer_prospect(p_slug text, p_cle text, p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare c public.cartes;
begin
  c := public._carte(p_slug, p_cle);
  if c.id is null then return false; end if;
  delete from public.prospects where id = p_id and carte_id = c.id;
  return found;
end $$;

-- Droits d'appel des fonctions
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.carte_publique(text), public.noter_scan(text), public.ma_carte(text, text),
  public.modifier_ma_carte(text, text, jsonb), public.dernier_scan(text, text, bigint),
  public.ajouter_prospect(text, text, jsonb), public.mes_prospects(text, text),
  public.supprimer_prospect(text, text, bigint) to anon, authenticated;
grant execute on function public.est_admin(), public.devenir_admin() to authenticated;

-- Lien court du client : …/e#code (10 caractères), à la place de slug + clé
alter table public.cartes add column if not exists code text unique default left(replace(gen_random_uuid()::text, '-', ''), 10);
update public.cartes set code = left(replace(gen_random_uuid()::text, '-', ''), 10) where code is null;
alter table public.cartes alter column code set not null;
create or replace function public.ouvrir_code(p_code text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('s', slug, 'k', cle) from public.cartes where code = p_code and length(p_code) >= 8
$$;
revoke execute on function public.ouvrir_code(text) from public;
grant execute on function public.ouvrir_code(text) to anon, authenticated;
