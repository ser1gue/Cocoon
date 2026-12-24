-- Version 1.9 : bots programmés par l'administrateur, annonce des sondages, mode édition.

-- ---------- Messages : bots nommés et retouches de l'administrateur ----------
-- Les membres ne peuvent remplir aucune de ces colonnes.
alter table public.messages
  add column bot_name text,
  add column bot_emoji text,
  add column edited_by_admin boolean not null default false;

-- Un message de bot n'a pas d'auteur, même quand c'est l'administrateur qui le déclenche.
create or replace function private.stamp_message() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.author_id := case when new.robot then null else auth.uid() end;
  new.created_at := clock_timestamp();
  new.deleted_at := null;
  return new;
end $$;

-- ---------- Les bots ----------
create table public.bots (
  id bigint generated always as identity primary key,
  name text not null check (char_length(btrim(name)) between 2 and 24),
  emoji text not null default '' check (char_length(emoji) <= 8),
  message text not null check (char_length(btrim(message)) between 1 and 500),
  times text[] not null default '{}' check (cardinality(times) <= 6),
  on_poll boolean not null default false,
  active boolean not null default true,
  profile_reminder boolean not null default false,
  last_run timestamptz
);
alter table public.bots enable row level security;
revoke all on public.bots from anon, authenticated;
grant select on public.bots to authenticated;
grant all on public.bots to service_role;
create policy "l'administrateur voit les bots" on public.bots
  for select to authenticated using ((select private.is_admin()));

insert into public.bots (name, message, times, profile_reminder)
  values ('Robot Cocon', 'N''oubliez pas de souhaiter un bon appétit ! 🍽️🥖🍎', '{11:00,18:00}', true);
insert into public.bots (name, message, on_poll)
  values ('Robot Cocon', 'Un nouveau sondage vient d''être lancé, venez voter :', true);

create function public.admin_save_bot(bot jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  bid bigint := (bot->>'id')::bigint;
  poll boolean := coalesce((bot->>'on_poll')::boolean, false);
  hours text[];
  label text := btrim(coalesce(bot->>'name', ''));
  said text := btrim(coalesce(bot->>'message', ''));
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  select coalesce(array_agg(distinct t order by t), '{}') into hours
    from jsonb_array_elements_text(coalesce(bot->'times', '[]'::jsonb)) t;
  if poll then hours := '{}'; end if;
  if char_length(label) not between 2 and 24 then raise exception 'Le nom du bot doit faire de 2 à 24 caractères'; end if;
  if char_length(said) not between 1 and 500 then raise exception 'Le message doit faire de 1 à 500 caractères'; end if;
  if exists (select 1 from unnest(hours) t where t !~ '^([01][0-9]|2[0-3]):[0-5][05]$') then raise exception 'Heure refusée'; end if;
  if not poll and cardinality(hours) not between 1 and 6 then raise exception 'Bot refusé : choisissez de 1 à 6 heures'; end if;
  if bid is null then
    if (select count(*) from public.bots) >= 20 then raise exception 'Bot refusé : 20 au maximum'; end if;
    insert into public.bots (name, emoji, message, times, on_poll, active)
      values (label, coalesce(bot->>'emoji', ''), said, hours, poll, coalesce((bot->>'active')::boolean, true))
      returning id into bid;
  else
    update public.bots b set name = label, emoji = coalesce(bot->>'emoji', ''), message = said, times = hours, on_poll = poll,
        active = coalesce((bot->>'active')::boolean, b.active), last_run = null
      where b.id = bid;
    if not found then raise exception 'Bot introuvable'; end if;
  end if;
  return bid;
end $$;

create function public.admin_delete_bot(bot_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  delete from public.bots where id = bot_id;
end $$;

-- Appelé toutes les 5 minutes : écrit les messages prévus à cette heure-là, heure de Paris.
create function private.run_bots(moment timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  here timestamp := moment at time zone 'Europe/Paris';
  slot text := to_char(here, 'HH24:') || lpad(((extract(minute from here)::integer / 5) * 5)::text, 2, '0');
  b public.bots%rowtype;
  said text;
begin
  for b in select * from public.bots where active and not on_poll and slot = any (times)
      and (last_run is null or last_run < moment - interval '10 minutes') for update loop
    said := b.message;
    if b.profile_reminder and extract(hour from here) >= 14
       and exists (select 1 from public.profiles where approved and (btrim(city) = '' or btrim(postcode) = '')) then
      said := said || ' Et pensez à compléter votre profil (ville et code postal).';
    end if;
    insert into public.messages (conversation_id, body, robot, bot_name, bot_emoji)
      select id, said, true, b.name, b.emoji from public.conversations where kind = 'general';
    update public.bots set last_run = moment where id = b.id;
  end loop;
end $$;

-- ---------- Un bot annonce chaque nouveau sondage ----------
create or replace function public.create_poll(question text, options text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  asked text := btrim(coalesce(create_poll.question, ''));
  choices text[];
  pid bigint;
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  select array_agg(btrim(o) order by n) into choices
    from unnest(create_poll.options) with ordinality as t(o, n) where btrim(o) <> '';
  if char_length(asked) not between 1 and 200 then raise exception 'La question doit faire de 1 à 200 caractères'; end if;
  if coalesce(cardinality(choices), 0) not between 2 and 12 then raise exception 'Sondage refusé : il faut de 2 à 12 choix'; end if;
  if exists (select 1 from unnest(choices) c where char_length(c) > 80) then raise exception 'Chaque choix : 80 caractères au plus'; end if;
  insert into public.polls (question, options) values (asked, choices) returning id into pid;
  insert into private.tallies (poll_id, counts) values (pid, array_fill(0, array[cardinality(choices)]));
  insert into public.messages (conversation_id, body, poll_id)
    select id, 'Sondage : ' || asked, pid from public.conversations where kind = 'general';
  insert into public.messages (conversation_id, body, robot, bot_name, bot_emoji)
    select c.id, b.message || ' « ' || asked || ' »', true, b.name, b.emoji
    from public.conversations c cross join public.bots b
    where c.kind = 'general' and b.active and b.on_poll order by b.id;
end $$;

-- ---------- Mode édition ----------
-- Les messages des autres : seulement dans le salon général, comme pour la suppression.
-- La mention reste écrite dans le message : les anciennes versions du logiciel la montrent aussi.
create function public.admin_edit_message(mid bigint, new_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.messages%rowtype;
  said text := btrim(replace(coalesce(new_body, ''), '(modifié par l''administrateur)', ''), E' \t\r\n');
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  select * into m from public.messages where id = mid for update;
  if not found or m.deleted_at is not null or not private.in_conversation(m.conversation_id) then
    raise exception 'Message introuvable';
  end if;
  if not m.robot and m.author_id is distinct from auth.uid()
     and not exists (select 1 from public.conversations c where c.id = m.conversation_id and c.kind = 'general') then
    raise exception 'Modification refusée hors du salon général';
  end if;
  if m.audio_ms is not null or m.image_w is not null or m.poll_id is not null or m.body = 'Appel vocal' then
    raise exception 'Modification refusée pour ce genre de message';
  end if;
  if char_length(said) not between 1 and 3900 then raise exception 'Le message doit faire de 1 à 3900 caractères'; end if;
  if m.robot or m.author_id = auth.uid() then
    update public.messages set body = said where id = mid;
  else
    update public.messages set body = said || E'\n(modifié par l''administrateur)', edited_by_admin = true where id = mid;
  end if;
end $$;

create function public.admin_update_profile(member uuid, changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  update public.profiles p set
    pseudo = btrim(coalesce(changes->>'pseudo', p.pseudo)),
    full_name = btrim(coalesce(changes->>'full_name', p.full_name)),
    phone = btrim(coalesce(changes->>'phone', p.phone)),
    contact_email = btrim(coalesce(changes->>'contact_email', p.contact_email)),
    city = btrim(coalesce(changes->>'city', p.city)),
    postcode = btrim(coalesce(changes->>'postcode', p.postcode)),
    avatar = case when changes ? 'avatar' then changes->>'avatar' else p.avatar end,
    birthday = case when changes ? 'birthday' then nullif(changes->>'birthday', '')::date else p.birthday end,
    socials = case when changes ? 'socials' then changes->'socials' else p.socials end
  where p.id = member;
  if not found then raise exception 'Membre introuvable'; end if;
end $$;

-- Un sondage ne se réécrit que tant que personne n'a voté : sinon les votes changeraient de sens.
create function public.admin_edit_poll(poll bigint, new_question text, new_options text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  asked text := btrim(coalesce(new_question, ''));
  choices text[];
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  perform 1 from public.polls p where p.id = admin_edit_poll.poll and not p.closed for update;
  if not found then raise exception 'Sondage introuvable ou terminé'; end if;
  if exists (select 1 from private.ballots b where b.poll_id = admin_edit_poll.poll) then
    raise exception 'Modification refusée : des personnes ont déjà voté';
  end if;
  select array_agg(btrim(o) order by n) into choices
    from unnest(new_options) with ordinality as t(o, n) where btrim(o) <> '';
  if char_length(asked) not between 1 and 200 then raise exception 'La question doit faire de 1 à 200 caractères'; end if;
  if coalesce(cardinality(choices), 0) not between 2 and 12 then raise exception 'Sondage refusé : il faut de 2 à 12 choix'; end if;
  if exists (select 1 from unnest(choices) c where char_length(c) > 80) then raise exception 'Chaque choix : 80 caractères au plus'; end if;
  update public.polls p set question = asked, options = choices, updated_at = clock_timestamp() where p.id = admin_edit_poll.poll;
  update private.tallies t set counts = array_fill(0, array[cardinality(choices)]) where t.poll_id = admin_edit_poll.poll;
  update public.messages m set body = 'Sondage : ' || asked where m.poll_id = admin_edit_poll.poll;
end $$;

revoke execute on function private.run_bots(timestamptz), private.stamp_message() from public, anon, authenticated;
revoke execute on function
  public.admin_save_bot(jsonb), public.admin_delete_bot(bigint), public.admin_edit_message(bigint, text),
  public.admin_update_profile(uuid, jsonb), public.admin_edit_poll(bigint, text, text[])
  from public, anon;
grant execute on function
  public.admin_save_bot(jsonb), public.admin_delete_bot(bigint), public.admin_edit_message(bigint, text),
  public.admin_update_profile(uuid, jsonb), public.admin_edit_poll(bigint, text, text[])
  to authenticated;

select cron.schedule('robot-cocon', '*/5 * * * *', 'select private.run_bots()');
select cron.schedule('robot-menage', '30 3 * * *', 'delete from cron.job_run_details where end_time < now() - interval ''7 days''');
drop function private.robot_message(timestamptz);
