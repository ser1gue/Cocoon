-- Version 1.7 : sondages à vote secret dans le salon général. Ajouts seulement : les versions précédentes
-- continuent de fonctionner, elles affichent « Sondage : … » comme un message ordinaire.
-- Secret : on enregistre QUI a voté d'un côté et les TOTAUX de l'autre, jamais le choix d'une personne.

create table public.polls (
  id bigint generated always as identity primary key,
  question text not null check (char_length(question) between 1 and 200),
  options text[] not null check (cardinality(options) between 2 and 12),
  closed boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.polls enable row level security;
revoke all on public.polls from anon, authenticated;
grant select on public.polls to authenticated;
grant all on public.polls to service_role;
create policy "la famille voit les sondages" on public.polls
  for select to authenticated using ((select private.is_family()));

create table private.ballots (
  poll_id bigint not null references public.polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (poll_id, user_id)
);
alter table private.ballots enable row level security;

create table private.tallies (
  poll_id bigint primary key references public.polls(id) on delete cascade,
  counts integer[] not null
);
alter table private.tallies enable row level security;

alter table public.messages add column poll_id bigint references public.polls(id) on delete set null;
create index messages_poll on public.messages (poll_id) where poll_id is not null;

-- L'administrateur publie un sondage dans le salon général.
create function public.create_poll(question text, options text[]) returns void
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
end $$;

-- Un seul vote par personne, définitif : puisqu'on ne garde pas le choix, on ne peut pas le changer.
create function public.vote(poll bigint, pick integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_family() then raise exception 'Accès refusé'; end if;
  perform 1 from public.polls p
    where p.id = poll and not p.closed and pick >= 0 and pick < cardinality(p.options) for update;
  if not found then raise exception 'Vote refusé : ce sondage est terminé ou introuvable'; end if;
  insert into private.ballots (poll_id, user_id) values (poll, auth.uid()) on conflict do nothing;
  if not found then raise exception 'Vote refusé : vous avez déjà voté'; end if;
  update private.tallies t set counts[pick + 1] = t.counts[pick + 1] + 1 where t.poll_id = poll;
  update public.polls set updated_at = clock_timestamp() where id = poll;
end $$;

create function public.close_poll(poll bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  update public.polls set closed = true, updated_at = clock_timestamp() where id = poll;
end $$;

-- Les totaux sont donnés après avoir voté et à partir de 3 votes (sinon on devinerait le choix des autres),
-- ou quand le sondage est terminé. Même règle pour tout le monde, administrateur compris.
create function public.get_polls(ids bigint[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_family() then raise exception 'Accès refusé'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'question', p.question, 'options', p.options, 'closed', p.closed,
      'voted', b.user_id is not null, 'total', n.total,
      'counts', case when p.closed or (b.user_id is not null and n.total >= 3) then to_jsonb(t.counts) end
    ) order by p.id)
    from public.polls p
    join private.tallies t on t.poll_id = p.id
    cross join lateral (select coalesce(sum(c), 0)::integer as total from unnest(t.counts) c) n
    left join private.ballots b on b.poll_id = p.id and b.user_id = auth.uid()
    where p.id = any (ids)), '[]');
end $$;

-- Supprimer le message d'un sondage supprime aussi le sondage et ses votes.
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
  delete from public.polls where id = (select poll_id from public.messages where id = mid);
  update public.messages
    set body = '', deleted_at = now(), audio_ms = null, image_w = null, image_h = null, reactions = '{}'
    where id = mid;
end $$;

revoke execute on function
  public.create_poll(text, text[]), public.vote(bigint, integer), public.close_poll(bigint), public.get_polls(bigint[])
  from public, anon;
grant execute on function
  public.create_poll(text, text[]), public.vote(bigint, integer), public.close_poll(bigint), public.get_polls(bigint[])
  to authenticated;

alter publication supabase_realtime add table public.polls;
