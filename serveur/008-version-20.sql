-- Version 2.0 : le logiciel s'appelle Cocoon, inscription par e-mail ou par numéro.
-- Les versions 1.9 encore installées continuent de fonctionner.

-- ---------- Inscription : le pseudo n'est plus demandé ----------
-- Sans pseudo, on prend le prénom, avec un chiffre s'il est déjà pris.
create or replace function public.srv_enroll(uid uuid, new_pseudo text, new_full_name text, new_phone text,
                                             new_email text, new_city text, new_postcode text) returns void
language plpgsql security definer set search_path = '' as $$
declare first_one boolean; base text; chosen text; n integer := 1;
begin
  perform pg_advisory_xact_lock(4207);
  first_one := not exists (select 1 from private.admins);
  chosen := btrim(new_pseudo);
  if chosen = '' then
    base := btrim(left(split_part(btrim(regexp_replace(new_full_name, '\s+', ' ', 'g')), ' ', 1), 20));
    if char_length(base) < 2 then base := btrim(left(btrim(regexp_replace(new_full_name, '\s+', ' ', 'g')), 20)); end if;
    if char_length(base) < 2 then base := 'Membre'; end if;
    chosen := base;
    while exists (select 1 from public.profiles where lower(pseudo) = lower(chosen)) loop
      n := n + 1;
      chosen := base || ' ' || n;
    end loop;
  end if;
  insert into public.profiles (id, pseudo, full_name, phone, contact_email, city, postcode, approved)
    values (uid, chosen, btrim(new_full_name), btrim(new_phone), btrim(new_email),
            btrim(new_city), btrim(new_postcode), first_one);
  if first_one then
    insert into private.admins (user_id) values (uid);
    insert into public.conversation_members (conversation_id, user_id)
      select id, uid from public.conversations where kind = 'general';
  end if;
end $$;

-- ---------- Le nouveau nom : Cocoon ----------
update public.bots set name = replace(name, 'Robot Cocon', 'Robot Cocoon') where name like '%Robot Cocon%';
update public.messages set bot_name = replace(bot_name, 'Robot Cocon', 'Robot Cocoon') where bot_name like '%Robot Cocon%';
-- Le titre et le nom du salon, seulement là où le mot « Cocon » y est écrit.
update public.app_settings set data = data
    || case when data ? 'title' then jsonb_build_object('title', replace(replace(data->>'title', 'COCON', 'COCOON'), 'Cocon', 'Cocoon')) else '{}'::jsonb end
    || case when data ? 'salon' then jsonb_build_object('salon', replace(replace(data->>'salon', 'COCON', 'COCOON'), 'Cocon', 'Cocoon')) else '{}'::jsonb end,
    updated_at = clock_timestamp()
  where id;
update public.conversations set name = replace(replace(name, 'COCON', 'COCOON'), 'Cocon', 'Cocoon') where kind = 'general';
