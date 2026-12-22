-- Logiciel Familial : base de données (Supabase / PostgreSQL)

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- ---------- Données réservées au serveur ----------
create table private.settings (
  id boolean primary key default true check (id),
  invite_code text not null
);
create table private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table private.failed_codes (at timestamptz not null default now());

-- ---------- Tables ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  pseudo text not null check (pseudo = btrim(pseudo) and char_length(pseudo) between 2 and 24),
  avatar text check (avatar is null or (char_length(avatar) <= 120000 and avatar ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')),
  full_name text not null default '' check (char_length(full_name) <= 80),
  phone text not null default '' check (char_length(phone) <= 40),
  contact_email text not null default '' check (char_length(contact_email) <= 120),
  address text not null default '' check (char_length(address) <= 300),
  birthday date,
  socials jsonb not null default '{}' check (jsonb_typeof(socials) = 'object' and pg_column_size(socials) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_pseudo_key on public.profiles (lower(pseudo));

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('general', 'direct', 'group')),
  name text check (name is null or char_length(name) between 1 and 40),
  direct_key text unique,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((kind = 'direct') = (direct_key is not null)),
  check (kind = 'direct' or name is not null)
);
create unique index one_general on public.conversations (kind) where kind = 'general';

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_members_user on public.conversation_members (user_id);

create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null check (char_length(body) <= 4000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (deleted_at is not null or btrim(body, E' \t\r\n') <> '')
);
create index messages_conversation on public.messages (conversation_id, id desc);
create index messages_author on public.messages (author_id);

insert into public.conversations (kind, name) values ('general', 'Salon général');

-- ---------- Qui a le droit de quoi ----------
create function private.is_family() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()));
$$;

create function private.in_conversation(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = cid and user_id = (select auth.uid()));
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = (select auth.uid()));
$$;

alter table private.settings enable row level security;
alter table private.admins enable row level security;
alter table private.failed_codes enable row level security;
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

revoke all on public.profiles, public.conversations, public.conversation_members, public.messages from anon, authenticated;
grant select on public.profiles, public.conversations, public.conversation_members, public.messages to authenticated;
grant update (pseudo, avatar, full_name, phone, contact_email, address, birthday, socials) on public.profiles to authenticated;
grant insert (conversation_id, body) on public.messages to authenticated;
grant all on public.profiles, public.conversations, public.conversation_members, public.messages to service_role;

create policy "la famille voit les fiches" on public.profiles
  for select to authenticated using ((select private.is_family()));
create policy "chacun modifie sa propre fiche" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "voir ses conversations" on public.conversations
  for select to authenticated using (private.in_conversation(id));
create policy "voir les participants de ses conversations" on public.conversation_members
  for select to authenticated using (private.in_conversation(conversation_id));
create policy "lire ses conversations" on public.messages
  for select to authenticated using (private.in_conversation(conversation_id));
create policy "ecrire en son nom dans ses conversations" on public.messages
  for insert to authenticated
  with check (author_id = (select auth.uid()) and private.in_conversation(conversation_id));

-- L'auteur et la date sont toujours fixés par le serveur.
create function private.stamp_message() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.author_id := auth.uid();
  new.created_at := clock_timestamp();
  new.deleted_at := null;
  return new;
end $$;
create trigger stamp_message before insert on public.messages
  for each row execute function private.stamp_message();

create function private.touch_profile() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
create trigger touch_profile before update on public.profiles
  for each row execute function private.touch_profile();

-- ---------- Actions du tchat ----------
create function public.my_conversations()
returns table (id uuid, kind text, name text, created_by uuid, member_ids uuid[],
               last_body text, last_author uuid, last_deleted boolean, last_at timestamptz, unread bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, c.kind, c.name, c.created_by,
    (select array_agg(m.user_id) from public.conversation_members m where m.conversation_id = c.id),
    left(l.body, 120), l.author_id, l.deleted_at is not null, coalesce(l.created_at, c.created_at),
    (select count(*) from public.messages x
      where x.conversation_id = c.id and x.created_at > me.last_read_at
        and x.author_id is distinct from me.user_id and x.deleted_at is null)
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id
  left join lateral (
    select body, author_id, deleted_at, created_at from public.messages
    where conversation_id = c.id order by messages.id desc limit 1) l on true
  where me.user_id = (select auth.uid());
$$;

create function public.open_direct(other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); k text; cid uuid;
begin
  if not private.is_family() then raise exception 'Accès refusé'; end if;
  if other is null or other = me or not exists (select 1 from public.profiles p where p.id = other) then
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

create function public.create_group(group_name text, members uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); cid uuid;
begin
  if not private.is_family() then raise exception 'Accès refusé'; end if;
  insert into public.conversations (kind, name, created_by) values ('group', btrim(group_name), me) returning id into cid;
  insert into public.conversation_members (conversation_id, user_id)
    select cid, p.id from public.profiles p where p.id = me or p.id = any (members);
  return cid;
end $$;

create function private.require_group(cid uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.in_conversation(cid)
     or not exists (select 1 from public.conversations c where c.id = cid and c.kind = 'group') then
    raise exception 'Groupe introuvable';
  end if;
end $$;

create function public.add_to_group(cid uuid, members uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_group(cid);
  insert into public.conversation_members (conversation_id, user_id)
    select cid, p.id from public.profiles p where p.id = any (members)
    on conflict do nothing;
end $$;

create function public.rename_group(cid uuid, new_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_group(cid);
  update public.conversations set name = btrim(new_name) where id = cid;
end $$;

create function public.leave_group(cid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_group(cid);
  delete from public.conversation_members where conversation_id = cid and user_id = auth.uid();
  delete from public.conversations c where c.id = cid
    and not exists (select 1 from public.conversation_members m where m.conversation_id = cid);
end $$;

create function public.mark_read(cid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.conversation_members set last_read_at = clock_timestamp()
  where conversation_id = cid and user_id = auth.uid();
$$;

create function public.delete_message(mid bigint) returns void
language sql security definer set search_path = '' as $$
  update public.messages set body = '', deleted_at = now()
  where id = mid and author_id = auth.uid() and private.in_conversation(conversation_id);
$$;

-- ---------- Administration ----------
create function public.am_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_admin(); $$;

create function public.admin_get_code() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  return (select invite_code from private.settings);
end $$;

create function public.admin_set_code(new_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  if char_length(btrim(new_code)) not between 10 and 60 then
    raise exception 'Le code doit contenir au moins 10 caractères';
  end if;
  update private.settings set invite_code = btrim(new_code) where id;
end $$;

-- ---------- Réservé à la fonction serveur « famille » ----------
create function public.srv_check_code(code text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.failed_codes where at < now() - interval '15 minutes';
  if (select count(*) from private.failed_codes) >= 30 then return 'busy'; end if;
  if exists (select 1 from private.settings where lower(invite_code) = lower(btrim(code))) then return 'ok'; end if;
  insert into private.failed_codes default values;
  return 'bad';
end $$;

-- Le tout premier compte créé devient l'administrateur.
create function public.srv_enroll(uid uuid, new_pseudo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(4207);
  insert into public.profiles (id, pseudo) values (uid, btrim(new_pseudo));
  insert into public.conversation_members (conversation_id, user_id)
    select id, uid from public.conversations where kind = 'general';
  if not exists (select 1 from private.admins) then
    insert into private.admins (user_id) values (uid);
  end if;
end $$;

create function public.srv_is_admin(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = uid);
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_family(), private.in_conversation(uuid) to authenticated;
grant execute on function
  public.my_conversations(), public.open_direct(uuid), public.create_group(text, uuid[]),
  public.add_to_group(uuid, uuid[]), public.rename_group(uuid, text), public.leave_group(uuid),
  public.mark_read(uuid), public.delete_message(bigint),
  public.am_admin(), public.admin_get_code(), public.admin_set_code(text) to authenticated;
grant execute on function public.srv_check_code(text), public.srv_enroll(uuid, text), public.srv_is_admin(uuid) to service_role;

-- ---------- Temps réel ----------
do $$ begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;
alter publication supabase_realtime add table public.profiles, public.conversations, public.conversation_members, public.messages;

-- ---------- Statuts (en ligne, ne pas déranger) ----------
-- Seuls les membres de la famille peuvent voir et annoncer une présence.
do $$ begin
  if to_regclass('realtime.messages') is null then return; end if;
  create policy "famille : voir les statuts" on realtime.messages for select to authenticated
    using (realtime.topic() = 'presence-famille' and extension = 'presence' and (select private.is_family()));
  create policy "famille : annoncer son statut" on realtime.messages for insert to authenticated
    with check (realtime.topic() = 'presence-famille' and extension = 'presence' and (select private.is_family()));
end $$;
