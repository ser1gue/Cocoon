-- Version A.0 (logiciel 3.0) : avatar, date de naissance à l'inscription, sondages pour tous, fête du prénom.
-- Ajouts seulement : la 2.0 continue de marcher.

-- L'avatar : la liste de ce que la personne a choisi (coiffure, habits, couleurs).
alter table public.profiles add column look jsonb check (look is null or (jsonb_typeof(look) = 'object' and pg_column_size(look) <= 2000));
grant update (look) on public.profiles to authenticated;

-- L'inscription reçoit aussi la date de naissance et l'avatar. Ces deux paramètres ont une valeur par défaut :
-- la fonction « famille » d'avant continue de marcher.
drop function public.srv_enroll(uuid, text, text, text, text, text, text);
create function public.srv_enroll(uid uuid, new_pseudo text, new_full_name text, new_phone text,
                                  new_email text, new_city text, new_postcode text,
                                  new_birthday date default null, new_look jsonb default null) returns void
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
  insert into public.profiles (id, pseudo, full_name, phone, contact_email, city, postcode, approved, birthday, look)
    values (uid, chosen, btrim(new_full_name), btrim(new_phone), btrim(new_email),
            btrim(new_city), btrim(new_postcode), first_one, new_birthday, new_look);
  if first_one then
    insert into private.admins (user_id) values (uid);
    insert into public.conversation_members (conversation_id, user_id)
      select id, uid from public.conversations where kind = 'general';
  end if;
end $$;
revoke execute on function public.srv_enroll(uuid, text, text, text, text, text, text, date, jsonb) from public, anon, authenticated;
grant execute on function public.srv_enroll(uuid, text, text, text, text, text, text, date, jsonb) to service_role;

-- Toute la famille peut lancer un sondage.
create or replace function public.create_poll(question text, options text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  asked text := btrim(coalesce(create_poll.question, ''));
  choices text[];
  pid bigint;
begin
  if not private.is_family() then raise exception 'Accès refusé'; end if;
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

-- L'administrateur peut corriger un sondage même après des votes. Si les choix changent, les votes repartent
-- de zéro : le serveur ne sait pas qui avait choisi quoi.
create or replace function public.admin_edit_poll(poll bigint, new_question text, new_options text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  asked text := btrim(coalesce(new_question, ''));
  choices text[];
  old text[];
begin
  if not private.is_admin() then raise exception 'Accès refusé'; end if;
  select p.options into old from public.polls p where p.id = admin_edit_poll.poll and not p.closed for update;
  if not found then raise exception 'Sondage introuvable ou terminé'; end if;
  select array_agg(btrim(o) order by n) into choices
    from unnest(new_options) with ordinality as t(o, n) where btrim(o) <> '';
  if char_length(asked) not between 1 and 200 then raise exception 'La question doit faire de 1 à 200 caractères'; end if;
  if coalesce(cardinality(choices), 0) not between 2 and 12 then raise exception 'Sondage refusé : il faut de 2 à 12 choix'; end if;
  if exists (select 1 from unnest(choices) c where char_length(c) > 80) then raise exception 'Chaque choix : 80 caractères au plus'; end if;
  update public.polls p set question = asked, options = choices, updated_at = clock_timestamp() where p.id = admin_edit_poll.poll;
  if choices is distinct from old then
    delete from private.ballots b where b.poll_id = admin_edit_poll.poll;
    update private.tallies t set counts = array_fill(0, array[cardinality(choices)]) where t.poll_id = admin_edit_poll.poll;
  end if;
  update public.messages m set body = 'Sondage : ' || asked where m.poll_id = admin_edit_poll.poll;
end $$;

-- La fête du prénom : à 9 h (heure de Paris), le robot la souhaite dans le salon général. Seulement quand
-- l'administrateur a coché « Souhaiter les fêtes » dans Administration.
create table private.fetes (
  mois smallint not null, jour smallint not null, prenom text not null,
  primary key (prenom)
);
alter table private.fetes enable row level security;
create table private.fetes_dites (jour date primary key);
alter table private.fetes_dites enable row level security;

create function private.sans_accent(t text) returns text language sql immutable set search_path = '' as $$
  select translate(lower(btrim(t)), 'àâäáãéèêëíìîïóòôöõúùûüýÿçñ', 'aaaaaeeeeiiiiooooouuuuyycn')
$$;

-- Le jour de fête d'une personne : son prénom, sans compter « Papy », « Tata »… (même règle que dans le logiciel).
create function private.fete_de(nom_complet text, pseudo text) returns setof private.fetes
language plpgsql stable set search_path = '' as $$
declare texte text; mot text;
begin
  foreach texte in array array[nom_complet, pseudo] loop
    select w into mot from regexp_split_to_table(private.sans_accent(coalesce(texte, '')), '\s+') with ordinality as s(w, n)
      where w <> '' and w not in ('papy','papi','mamie','mamy','meme','pepe','tata','tonton','maman','papa','oncle','tante','papou','mamou','grand-mere','grand-pere')
      order by n limit 1;
    continue when mot is null;
    return query select * from private.fetes f where f.prenom = mot;
    if found then return; end if;
    return query select * from private.fetes f where f.prenom = split_part(mot, '-', 1);
    if found then return; end if;
  end loop;
end $$;

create function private.run_fetes(moment timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  here timestamp := moment at time zone 'Europe/Paris';
  noms text[];
begin
  if extract(hour from here) <> 9 then return; end if;
  if not coalesce((select s.data->>'fetes' = 'true' from public.app_settings s), false) then return; end if;
  select array_agg(p.pseudo order by p.pseudo) into noms
    from public.profiles p cross join lateral private.fete_de(p.full_name, p.pseudo) f
    where p.approved and f.mois = extract(month from here) and f.jour = extract(day from here);
  if noms is null then return; end if;
  insert into private.fetes_dites (jour) values (here::date) on conflict do nothing;
  if not found then return; end if;
  insert into public.messages (conversation_id, body, robot)
    select c.id, '🌼 Bonne fête ' || case when cardinality(noms) = 1 then noms[1]
      else array_to_string(noms[1:cardinality(noms) - 1], ', ') || ' et ' || noms[cardinality(noms)] end || ' !', true
    from public.conversations c where c.kind = 'general';
end $$;
revoke execute on function private.sans_accent(text), private.fete_de(text, text), private.run_fetes(timestamptz) from public, anon, authenticated;

select cron.schedule('robot-fetes', '0 * * * *', 'select private.run_fetes()');

-- Le calendrier (recopié de src/fetes-data.js par « node build/fetes.js »).
-- début du calendrier
insert into private.fetes (mois, jour, prenom) values
  (1,1,'marie'),(1,2,'basile'),(1,3,'genevieve'),(1,4,'odilon'),(1,5,'edouard'),(1,6,'melaine'),(1,7,'raymond'),(1,8,'lucien'),
  (1,9,'alix'),(1,10,'guillaume'),(1,11,'paulin'),(1,12,'tatiana'),(1,13,'yvette'),(1,14,'nina'),(1,15,'remi'),(1,16,'marcel'),
  (1,17,'roseline'),(1,18,'prisca'),(1,19,'marius'),(1,20,'sebastien'),(1,21,'agnes'),(1,22,'vincent'),(1,23,'barnard'),(1,26,'paule'),
  (1,27,'angele'),(1,29,'gildas'),(1,30,'martine'),(1,31,'marcelle'),(2,1,'ella'),(2,2,'theophane'),(2,3,'blaise'),(2,4,'veronique'),
  (2,5,'agathe'),(2,6,'gaston'),(2,7,'eugenie'),(2,8,'jacqueline'),(2,9,'apolline'),(2,10,'arnaud'),(2,12,'felix'),(2,13,'beatrice'),
  (2,14,'valentin'),(2,15,'claude'),(2,16,'julienne'),(2,17,'alexis'),(2,18,'bernadette'),(2,19,'gabin'),(2,20,'aimee'),(2,22,'isabelle'),
  (2,23,'lazare'),(2,24,'modeste'),(2,25,'romeo'),(2,26,'nestor'),(2,27,'honorine'),(2,28,'romain'),(2,29,'auguste'),(3,1,'aubin'),
  (3,3,'guenole'),(3,4,'casimir'),(3,5,'olive'),(3,6,'colette'),(3,7,'felicite'),(3,9,'francoise'),(3,10,'vivien'),(3,11,'rosine'),
  (3,12,'justine'),(3,13,'rodrigue'),(3,14,'mathilde'),(3,15,'louise'),(3,16,'benedicte'),(3,17,'patrick'),(3,18,'cyrille'),(3,19,'joseph'),
  (3,20,'herbert'),(3,21,'clemence'),(3,22,'lea'),(3,23,'victorien'),(3,25,'humbert'),(3,26,'larissa'),(3,27,'habib'),(3,28,'gontran'),
  (3,29,'gwladys'),(3,30,'amedee'),(3,31,'benjamin'),(4,1,'hugues'),(4,2,'sandrine'),(4,3,'richard'),(4,4,'isidore'),(4,5,'irene'),
  (4,6,'marcellin'),(4,8,'julie'),(4,9,'gautier'),(4,10,'fulbert'),(4,11,'stanislas'),(4,12,'jules'),(4,13,'ida'),(4,14,'maxime'),
  (4,15,'paterne'),(4,16,'benoit-joseph'),(4,18,'parfait'),(4,19,'emma'),(4,20,'odette'),(4,21,'anselme'),(4,22,'alexandre'),(4,23,'georges'),
  (4,24,'fidele'),(4,25,'marc'),(4,26,'alida'),(4,27,'zita'),(4,28,'valerie'),(4,30,'robert'),(5,2,'boris'),(5,3,'philippe'),
  (5,4,'sylvain'),(5,5,'judith'),(5,6,'prudence'),(5,7,'gisele'),(5,8,'desire'),(5,9,'pacome'),(5,10,'solange'),(5,11,'estelle'),
  (5,12,'achille'),(5,13,'rolande'),(5,14,'matthias'),(5,15,'denise'),(5,16,'honore'),(5,17,'pascal'),(5,18,'eric'),(5,19,'yves'),
  (5,20,'bernardin'),(5,21,'constantin'),(5,22,'emile'),(5,23,'didier'),(5,24,'donatien'),(5,25,'sophie'),(5,26,'berenger'),(5,28,'germain'),
  (5,29,'aymar'),(5,30,'ferdinand'),(5,30,'jeanne'),(5,31,'perrine'),(6,1,'justin'),(6,2,'blandine'),(6,3,'kevin'),(6,4,'clotilde'),
  (6,5,'igor'),(6,6,'norbert'),(6,7,'gilbert'),(6,8,'medard'),(6,9,'diane'),(6,10,'landry'),(6,11,'barnabe'),(6,12,'guy'),
  (6,13,'antoine'),(6,14,'elisee'),(6,15,'germaine'),(6,16,'aurelien'),(6,17,'herve'),(6,18,'leonce'),(6,19,'romuald'),(6,20,'silvere'),
  (6,21,'rodolphe'),(6,22,'alban'),(6,23,'audrey'),(6,24,'jean-baptiste'),(6,25,'prosper'),(6,26,'anthelme'),(6,27,'fernand'),(6,28,'irenee'),
  (6,29,'pierre'),(6,29,'paul'),(6,30,'martial'),(7,1,'thierry'),(7,2,'martinien'),(7,3,'thomas'),(7,4,'florent'),(7,5,'antoine-marie'),
  (7,6,'mariette'),(7,7,'raoul'),(7,8,'thibault'),(7,9,'amandine'),(7,10,'ulrich'),(7,11,'benoit'),(7,12,'olivier'),(7,13,'henri'),
  (7,13,'joel'),(7,14,'camille'),(7,15,'donald'),(7,16,'elvire'),(7,17,'charlotte'),(7,18,'frederic'),(7,19,'arsene'),(7,20,'marina'),
  (7,21,'victor'),(7,22,'marie-madeleine'),(7,23,'brigitte'),(7,24,'christine'),(7,25,'jacques'),(7,26,'anne'),(7,26,'joachim'),(7,27,'nathalie'),
  (7,28,'samson'),(7,29,'marthe'),(7,30,'juliette'),(7,31,'ignace'),(8,1,'alphonse'),(8,2,'julien'),(8,3,'lydie'),(8,4,'jean-marie'),
  (8,5,'abel'),(8,6,'octavien'),(8,7,'gaetan'),(8,8,'dominique'),(8,9,'amour'),(8,10,'laurent'),(8,11,'claire'),(8,12,'clarisse'),
  (8,13,'hippolyte'),(8,14,'evrard'),(8,16,'armel'),(8,17,'hyacinthe'),(8,18,'helene'),(8,19,'jean-eudes'),(8,20,'bernard'),(8,21,'christophe'),
  (8,22,'fabrice'),(8,23,'rose'),(8,24,'barthelemy'),(8,25,'louis'),(8,26,'natacha'),(8,27,'monique'),(8,28,'augustin'),(8,29,'sabine'),
  (8,30,'fiacre'),(8,31,'aristide'),(9,1,'gilles'),(9,2,'ingrid'),(9,3,'gregoire'),(9,4,'rosalie'),(9,5,'raissa'),(9,6,'bertrand'),
  (9,7,'reine'),(9,8,'adrien'),(9,9,'alain'),(9,10,'ines'),(9,11,'adelphe'),(9,12,'apollinaire'),(9,13,'aime'),(9,14,'materne'),
  (9,15,'roland'),(9,16,'edith'),(9,17,'renaud'),(9,18,'nadege'),(9,19,'emilie'),(9,20,'davy'),(9,21,'matthieu'),(9,22,'maurice'),
  (9,23,'constant'),(9,24,'thecle'),(9,25,'hermann'),(9,26,'come'),(9,26,'damien'),(9,28,'venceslas'),(9,29,'michel'),(9,29,'gabriel'),
  (9,29,'raphael'),(9,30,'jerome'),(10,1,'therese'),(10,2,'leger'),(10,3,'gerard'),(10,4,'francois'),(10,5,'fleur'),(10,6,'bruno'),
  (10,7,'serge'),(10,8,'pelagie'),(10,9,'denis'),(10,10,'ghislain'),(10,11,'firmin'),(10,12,'wilfried'),(10,13,'geraud'),(10,14,'juste'),
  (10,15,'aurelie'),(10,16,'edwige'),(10,17,'baudouin'),(10,18,'luc'),(10,19,'rene'),(10,20,'adeline'),(10,21,'celine'),(10,22,'elodie'),
  (10,24,'florentin'),(10,25,'enguerran'),(10,26,'dimitri'),(10,27,'emeline'),(10,28,'simon'),(10,28,'jude'),(10,29,'narcisse'),(10,30,'bienvenue'),
  (10,31,'quentin'),(11,1,'toussaint'),(11,2,'defunts'),(11,3,'hubert'),(11,4,'charles'),(11,5,'sylvie'),(11,6,'bertille'),(11,7,'carine'),
  (11,8,'geoffroy'),(11,9,'theodore'),(11,10,'leon'),(11,11,'martin'),(11,12,'christian'),(11,13,'brice'),(11,14,'sidoine'),(11,15,'albert'),
  (11,16,'marguerite'),(11,17,'elisabeth'),(11,18,'aude'),(11,19,'tanguy'),(11,20,'edmond'),(11,22,'cecile'),(11,23,'clement'),(11,24,'flora'),
  (11,25,'catherine'),(11,26,'delphine'),(11,27,'severin'),(11,29,'saturnin'),(11,30,'andre'),(12,1,'florence'),(12,1,'eloi'),(12,2,'viviane'),
  (12,3,'xavier'),(12,4,'barbara'),(12,5,'gerald'),(12,6,'nicolas'),(12,7,'ambroise'),(12,8,'elfie'),(12,10,'romaric'),(12,11,'daniel'),
  (12,12,'chantal'),(12,13,'lucie'),(12,14,'odile'),(12,15,'ninon'),(12,16,'alice'),(12,17,'gael'),(12,18,'gatien'),(12,19,'urbain'),
  (12,20,'theophile'),(12,22,'francoise-xaviere'),(12,23,'armand'),(12,24,'adele'),(12,25,'emmanuel'),(12,26,'etienne'),(12,28,'innocents'),(12,29,'david'),
  (12,30,'roger'),(12,31,'sylvestre'),(12,31,'melanie'),(6,24,'jean'),(6,24,'yann'),(6,24,'yoann'),(6,24,'johan'),(8,15,'manon'),
  (8,15,'marion'),(8,15,'maryse'),(8,15,'myriam'),(8,11,'clara'),(8,10,'laure'),(8,10,'laura'),(8,10,'laurence'),(12,26,'stephane'),
  (12,26,'stephanie'),(9,21,'mathieu'),(9,21,'matheo'),(9,21,'matteo'),(10,18,'lucas'),(4,1,'hugo'),(9,29,'michele'),(9,29,'michelle'),
  (9,29,'gabrielle'),(7,17,'caroline'),(11,16,'margaux'),(11,16,'margot'),(8,24,'nathan'),(7,26,'anais'),(7,26,'anna'),(7,26,'annie'),
  (6,13,'anthony'),(12,20,'theo'),(7,3,'tom'),(4,22,'alexandra'),(1,26,'pauline'),(4,2,'sandra'),(3,19,'josiane'),(3,19,'josette'),
  (8,11,'suzanne'),(1,3,'ginette'),(1,26,'paulette'),(10,28,'simone'),(3,6,'nicole'),(12,11,'danielle'),(7,13,'joelle'),(7,24,'christelle'),
  (7,24,'christiane'),(11,30,'andree'),(10,19,'renee'),(5,19,'yvonne'),(5,17,'pascale'),(3,17,'patricia'),(1,7,'raymonde'),(7,13,'enzo'),
  (11,10,'leo'),(5,1,'jeremy'),(5,1,'jeremie'),(1,7,'cedric'),(1,7,'virginie'),(11,15,'arthur'),(5,4,'florian'),(2,14,'valentine'),
  (5,18,'corinne'),(11,27,'severine'),(8,14,'maximilien'),(12,31,'melissa'),(8,25,'loic'),(12,17,'gaelle'),(11,3,'gwenael'),(5,19,'erwan'),
  (1,20,'sebastienne'),(1,20,'fabien'),(1,20,'fabienne');
-- fin du calendrier
