-- Version 1.8 : validation des inscriptions, ville, dernière connexion, Robot Cocon.

-- ---------- Ville, code postal et validation ----------
-- Les membres déjà inscrits restent validés (valeur par défaut).
alter table public.profiles
  add column city text not null default '' check (char_length(city) <= 80),
  add column postcode text not null default '' check (char_length(postcode) <= 10),
  add column approved boolean not null default true;
grant update (city, postcode) on public.profiles to authenticated;

-- Tant que l'administrateur n'a pas accepté une inscription, ce compte n'est pas « de la famille » :
-- il ne voit ni les membres ni les discussions.
create or replace function private.is_family() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and approved);
$$;

drop policy "la famille voit les fiches" on public.profiles;
create policy "la famille voit les fiches" on public.profiles
  for select to authenticated using ((select private.is_family()) and (approved or (select private.is_admin())));
drop policy "chacun modifie sa propre fiche" on public.profiles;
create policy "chacun modifie sa propre fiche" on public.profiles
  for update to authenticated using (id = (select auth.uid()) and (select private.is_family()))
  with check (id = (select auth.uid()));
grant execute on function private.is_admin() to authenticated;

-- Personne ne peut écrire à un compte en attente, ni le mettre dans un groupe.
create or replace function public.open_direct(other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); k text; cid uuid;
begin
  if not private.is_family() then raise exception 'Accès refusé'; end if;
  if other is null or other = me or not exists (select 1 from public.profiles p where p.id = other and p.approved) then
    raise exception 'Membre introuvable';
  end if;
  k := least(me, other)::text || ':' || greatest(me, other)::text;
  insert into public.conversations (kind, direct_key, created_by) values ('direct', k, me)
    on conflict (direct_key) do nothing;
  select c.id into cid from public.conversations c where c.direct_key = k;
  insert into public.conversation_members (conversation_id, user_id) values (cid, me), (cid, other)
    on conflict do nothing;
  return cid;
end $$;

create or replace function public.create_group(group_name text, members uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); cid uuid;
begin
  if not private.is_family() then raise exception 'Accès refusé'; end if;
  insert into public.conversations (kind, name, created_by) values ('group', btrim(group_name), me) returning id into cid;
  insert into public.conversation_members (conversation_id, user_id)
    select cid, p.id from public.profiles p where p.approved and (p.id = me or p.id = any (members));
  return cid;
end $$;

create or replace function public.add_to_group(cid uuid, members uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_group(cid);
  insert into public.conversation_members (conversation_id, user_id)
    select cid, p.id from public.profiles p where p.approved and p.id = any (members)
    on conflict do nothing;
end $$;

-- « ok », « pending » (en attente) ou « none » (inscription refusée, compte retiré).
create function public.my_access() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when approved then 'ok' else 'pending' end
                   from public.profiles where id = (select auth.uid())), 'none');
$$;

-- Pour refuser une inscription, l'administrateur retire simplement le compte.
create function public.admin_approve(member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  update public.profiles set approved = true where id = member and not approved;
  if not found then return; end if;
  insert into public.conversation_members (conversation_id, user_id)
    select id, member from public.conversations where kind = 'general'
    on conflict do nothing;
end $$;

-- Le serveur remplit toute la fiche : un compte en attente ne peut rien écrire lui-même.
drop function public.srv_enroll(uuid, text);
create function public.srv_enroll(uid uuid, new_pseudo text, new_full_name text, new_phone text,
                                  new_email text, new_city text, new_postcode text) returns void
language plpgsql security definer set search_path = '' as $$
declare first_one boolean;
begin
  perform pg_advisory_xact_lock(4207);
  first_one := not exists (select 1 from private.admins);
  insert into public.profiles (id, pseudo, full_name, phone, contact_email, city, postcode, approved)
    values (uid, btrim(new_pseudo), btrim(new_full_name), btrim(new_phone), btrim(new_email),
            btrim(new_city), btrim(new_postcode), first_one);
  if first_one then
    insert into private.admins (user_id) values (uid);
    insert into public.conversation_members (conversation_id, user_id)
      select id, uid from public.conversations where kind = 'general';
  end if;
end $$;

-- ---------- Dernière connexion ----------
-- Une table à part : la mise à jour chaque minute ne fait pas recharger les fiches et les photos.
create table public.last_seen (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.last_seen enable row level security;
revoke all on public.last_seen from anon, authenticated;
grant select on public.last_seen to authenticated;
grant all on public.last_seen to service_role;
create policy "la famille voit les dernières connexions" on public.last_seen
  for select to authenticated using ((select private.is_family()));

create function public.seen() returns void
language sql security definer set search_path = '' as $$
  insert into public.last_seen (user_id, at)
    select id, now() from public.profiles where id = (select auth.uid()) and approved
    on conflict (user_id) do update set at = excluded.at;
$$;

-- ---------- Robot Cocon ----------
-- Un message du robot n'a pas d'auteur. Les membres ne peuvent pas remplir cette colonne.
alter table public.messages add column robot boolean not null default false;

-- Appelé chaque heure ; n'écrit qu'à 11 h et à 18 h, heure de Paris (été comme hiver).
create function private.robot_message(moment timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  heure integer := extract(hour from moment at time zone 'Europe/Paris');
  texte text := 'N''oubliez pas de souhaiter un bon appétit ! 🍽️🥖🍎';
begin
  if heure not in (11, 18) then return; end if;
  if exists (select 1 from public.messages where robot and created_at > clock_timestamp() - interval '50 minutes') then return; end if;
  if heure = 18 and exists (select 1 from public.profiles where approved and (btrim(city) = '' or btrim(postcode) = '')) then
    texte := texte || ' Et pensez à compléter votre profil (ville et code postal).';
  end if;
  insert into public.messages (conversation_id, body, robot)
    select id, texte, true from public.conversations where kind = 'general';
end $$;

revoke execute on function private.robot_message(timestamptz) from public, anon, authenticated;
revoke execute on function
  public.my_access(), public.admin_approve(uuid), public.seen(),
  public.srv_enroll(uuid, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.my_access(), public.admin_approve(uuid), public.seen() to authenticated;
grant execute on function public.srv_enroll(uuid, text, text, text, text, text, text) to service_role;

create extension if not exists pg_cron;
select cron.schedule('robot-cocon', '0 * * * *', 'select private.robot_message()');
