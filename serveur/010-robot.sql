-- L'administrateur fait dire un message au robot du salon, tout de suite. Son nom vient du réglage partagé « robot ».
create function public.admin_bot_say(said text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  words text := btrim(coalesce(said, ''));
  nom text := coalesce(nullif(btrim((select data->'robot'->>'nom' from public.app_settings)), ''), 'Robot Cocoon');
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  if char_length(words) not between 1 and 500 then raise exception 'Le message doit faire de 1 à 500 caractères'; end if;
  insert into public.messages (conversation_id, body, robot, bot_name, bot_emoji)
    select id, words, true, left(nom, 24), '' from public.conversations where kind = 'general';
end $$;
revoke execute on function public.admin_bot_say(text) from public, anon;
grant execute on function public.admin_bot_say(text) to authenticated;
