-- Messages vocaux et appels en direct. Ajouts seulement : les anciennes versions du logiciel continuent de fonctionner.
alter table public.messages add column audio_ms integer check (audio_ms between 1 and 125000);

-- L'enregistrement est gardé à part, pour n'être téléchargé qu'au moment de l'écoute.
create table public.message_audio (
  message_id bigint primary key references public.messages(id) on delete cascade,
  data text not null check (char_length(data) <= 900000 and data ~ '^data:audio/webm(;codecs=opus)?;base64,[A-Za-z0-9+/=]+$')
);
alter table public.message_audio enable row level security;
revoke all on public.message_audio from anon, authenticated;
grant select on public.message_audio to authenticated;
grant all on public.message_audio to service_role;
create policy "écouter les vocaux de ses conversations" on public.message_audio
  for select to authenticated using (exists (
    select 1 from public.messages m
    where m.id = message_id and m.deleted_at is null and private.in_conversation(m.conversation_id)));

create function public.send_voice(cid uuid, data text, ms integer) returns bigint
language plpgsql security definer set search_path = '' as $$
declare mid bigint;
begin
  if not private.in_conversation(cid) then raise exception 'Accès refusé'; end if;
  insert into public.messages (conversation_id, body) values (cid, 'Message vocal') returning id into mid;
  update public.messages set audio_ms = ms where id = mid;
  insert into public.message_audio (message_id, data) values (mid, send_voice.data);
  return mid;
end $$;
revoke execute on function public.send_voice(uuid, text, integer) from public, anon;
grant execute on function public.send_voice(uuid, text, integer) to authenticated;

-- Supprimer un message vocal efface aussi l'enregistrement.
create or replace function public.delete_message(mid bigint) returns void
language sql security definer set search_path = '' as $$
  delete from public.message_audio a using public.messages m
  where a.message_id = mid and m.id = mid and m.author_id = auth.uid() and private.in_conversation(m.conversation_id);
  update public.messages set body = '', deleted_at = now(), audio_ms = null
  where id = mid and author_id = auth.uid() and private.in_conversation(conversation_id);
$$;

-- Appels : « appel:<conversation> » pour les participants, « sonnerie:<personne> » pour faire sonner.
create function private.topic_allowed(topic text, sending boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare target text := split_part(topic, ':', 2);
begin
  if target !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  if split_part(topic, ':', 1) = 'appel' then return private.in_conversation(target::uuid); end if;
  if split_part(topic, ':', 1) = 'sonnerie' then
    return private.is_family() and (sending or target::uuid = (select auth.uid()));
  end if;
  return false;
end $$;
revoke execute on function private.topic_allowed(text, boolean) from public, anon;
grant execute on function private.topic_allowed(text, boolean) to authenticated;

do $$ begin
  if to_regclass('realtime.messages') is null then return; end if;
  create policy "appels : recevoir" on realtime.messages for select to authenticated
    using (extension in ('broadcast', 'presence') and private.topic_allowed(realtime.topic(), false));
  create policy "appels : envoyer" on realtime.messages for insert to authenticated
    with check (extension in ('broadcast', 'presence') and private.topic_allowed(realtime.topic(), true));
end $$;
