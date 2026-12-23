-- Version 1.4 : lecture privée, photos, réactions, réglages de l'administrateur.
-- Les versions 1.3 du logiciel continuent de fonctionner.

-- ---------- L'heure de lecture n'est plus visible des autres participants ----------
create table private.reads (
  conversation_id uuid not null,
  user_id uuid not null,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id),
  foreign key (conversation_id, user_id) references public.conversation_members on delete cascade
);
alter table private.reads enable row level security;
insert into private.reads select conversation_id, user_id, last_read_at from public.conversation_members;

create function private.start_reading() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.reads (conversation_id, user_id) values (new.conversation_id, new.user_id);
  return new;
end $$;
revoke execute on function private.start_reading() from public, anon, authenticated;
create trigger start_reading after insert on public.conversation_members
  for each row execute function private.start_reading();

create or replace function public.my_conversations()
returns table (id uuid, kind text, name text, created_by uuid, member_ids uuid[],
               last_body text, last_author uuid, last_deleted boolean, last_at timestamptz, unread bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, c.kind, c.name, c.created_by,
    (select array_agg(m.user_id) from public.conversation_members m where m.conversation_id = c.id),
    left(l.body, 120), l.author_id, l.deleted_at is not null, coalesce(l.created_at, c.created_at),
    (select count(*) from public.messages x
      where x.conversation_id = c.id and x.created_at > me.last_read_at
        and x.author_id is distinct from me.user_id and x.deleted_at is null)
  from private.reads me
  join public.conversations c on c.id = me.conversation_id
  left join lateral (
    select body, author_id, deleted_at, created_at from public.messages
    where conversation_id = c.id order by messages.id desc limit 1) l on true
  where me.user_id = (select auth.uid());
$$;

create or replace function public.mark_read(cid uuid) returns void
language sql security definer set search_path = '' as $$
  update private.reads set last_read_at = clock_timestamp()
  where conversation_id = cid and user_id = auth.uid();
$$;

alter table public.conversation_members drop column last_read_at;

-- ---------- Photos et réactions ----------
alter table public.messages
  add column image_w integer check (image_w between 1 and 4000),
  add column image_h integer check (image_h between 1 and 4000),
  add column reactions jsonb not null default '{}';

create table public.message_image (
  message_id bigint primary key references public.messages(id) on delete cascade,
  data text not null check (char_length(data) <= 700000 and data ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')
);
alter table public.message_image enable row level security;
revoke all on public.message_image from anon, authenticated;
grant select on public.message_image to authenticated;
grant all on public.message_image to service_role;
create policy "voir les photos de ses conversations" on public.message_image
  for select to authenticated using (exists (
    select 1 from public.messages m
    where m.id = message_id and m.deleted_at is null and private.in_conversation(m.conversation_id)));

create function public.send_photo(cid uuid, data text, w integer, h integer) returns bigint
language plpgsql security definer set search_path = '' as $$
declare mid bigint;
begin
  if not private.in_conversation(cid) then raise exception 'Accès refusé'; end if;
  if w is null or h is null then raise exception 'Photo refusée'; end if;
  insert into public.messages (conversation_id, body) values (cid, 'Photo') returning id into mid;
  update public.messages set image_w = w, image_h = h where id = mid;
  insert into public.message_image (message_id, data) values (mid, send_photo.data);
  return mid;
end $$;

-- Une réaction par personne et par message. « null » la retire.
create function public.react(mid bigint, emoji text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.messages m
                 where m.id = mid and m.deleted_at is null and private.in_conversation(m.conversation_id)) then
    raise exception 'Accès refusé';
  end if;
  if emoji is not null and emoji not in ('❤️', '👍', '😂', '😮', '😢', '🎉') then
    raise exception 'Réaction refusée';
  end if;
  update public.messages
    set reactions = case when emoji is null then reactions - auth.uid()::text
                         else reactions || jsonb_build_object(auth.uid()::text, emoji) end
    where id = mid;
end $$;

-- L'administrateur peut aussi retirer un message du salon général.
create or replace function public.delete_message(mid bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.messages m join public.conversations c on c.id = m.conversation_id
    where m.id = mid and private.in_conversation(m.conversation_id)
      and (m.author_id = auth.uid() or (c.kind = 'general' and private.is_admin()))) then
    return;
  end if;
  delete from public.message_audio where message_id = mid;
  delete from public.message_image where message_id = mid;
  update public.messages
    set body = '', deleted_at = now(), audio_ms = null, image_w = null, image_h = null, reactions = '{}'
    where id = mid;
end $$;

-- ---------- Réglages choisis par l'administrateur, vus par toute la famille ----------
create table public.app_settings (
  id boolean primary key default true check (id),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 100000),
  updated_at timestamptz not null default now()
);
insert into public.app_settings default values;
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to authenticated;
grant all on public.app_settings to service_role;
create policy "la famille lit les réglages" on public.app_settings
  for select to authenticated using ((select private.is_family()));

create function public.admin_set_settings(new_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare salon text := btrim(coalesce(new_data->>'salon', ''));
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  if char_length(coalesce(new_data->>'title', '')) > 40 or char_length(salon) > 40
     or char_length(coalesce(new_data->>'annonce', '')) > 300 then
    raise exception 'Texte trop long : 40 caractères pour les noms, 300 pour l''annonce';
  end if;
  update public.app_settings set data = new_data, updated_at = clock_timestamp() where id;
  update public.conversations set name = coalesce(nullif(salon, ''), 'Salon général') where kind = 'general';
end $$;

-- Place occupée, pour surveiller la limite de l'offre gratuite (500 Mo).
create function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  return jsonb_build_object(
    'octets', pg_database_size(current_database()),
    'photos', (select count(*) from public.message_image),
    'vocaux', (select count(*) from public.message_audio));
end $$;

revoke execute on function
  public.send_photo(uuid, text, integer, integer), public.react(bigint, text),
  public.admin_set_settings(jsonb), public.admin_stats() from public, anon;
grant execute on function
  public.send_photo(uuid, text, integer, integer), public.react(bigint, text),
  public.admin_set_settings(jsonb), public.admin_stats() to authenticated;

alter publication supabase_realtime add table public.app_settings;
