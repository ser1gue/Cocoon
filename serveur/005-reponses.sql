-- Version 1.7 : répondre à un message précis. Ajouts seulement.

alter table public.messages add column reply_to bigint references public.messages(id) on delete set null;
grant insert (reply_to) on public.messages to authenticated;

-- On ne répond qu'à un message de la même conversation.
create function private.check_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reply_to is not null and not exists (
    select 1 from public.messages m where m.id = new.reply_to and m.conversation_id = new.conversation_id) then
    raise exception 'Réponse refusée';
  end if;
  return new;
end $$;
revoke execute on function private.check_reply() from public, anon, authenticated;
create trigger check_reply before insert or update of reply_to on public.messages
  for each row execute function private.check_reply();

-- Pour un vocal ou une photo envoyés en réponse : l'auteur seul, une fois, juste après l'envoi.
create function public.set_reply(mid bigint, parent bigint) returns void
language sql security definer set search_path = '' as $$
  update public.messages set reply_to = parent
  where id = mid and author_id = auth.uid() and reply_to is null and deleted_at is null
    and created_at > now() - interval '5 minutes';
$$;
revoke execute on function public.set_reply(bigint, bigint) from public, anon;
grant execute on function public.set_reply(bigint, bigint) to authenticated;
