// Vérifie les règles de confidentialité contre un serveur de test.
const { test } = require('node:test'); const assert = require('assert');
const { createClient } = require('@supabase/supabase-js');
const URL_ = process.env.SERVEUR || 'http://127.0.0.1:54321', KEY = process.env.CLE || 'LOCAL', CODE = process.env.CODE || 'TEST-CODE-2026';
const make = () => createClient(URL_, KEY, { auth: { persistSession: false } });
const fn = async (c, body) => (await c.functions.invoke('famille', { body })).data;
// Le tout premier compte est l'administrateur : c'est lui qui accepte les suivants.
let boss = null;
async function join(pseudo, { accept = true, ...more } = {}) {
  const email = `${pseudo.toLowerCase()}@example.com`, c = make();
  assert.deepEqual(await fn(c, { action: 'register', code: CODE, email, password: 'motdepasse1', pseudo, phone: '06 12 34 56 78', full_name: `${pseudo} Test`, ...more }), { ok: true });
  const { data, error } = await c.auth.signInWithPassword({ email, password: 'motdepasse1' }); assert.ifError(error);
  if (!boss) boss = c; else if (accept) assert.ifError((await boss.rpc('admin_approve', { member: data.user.id })).error);
  return Object.assign(c, { id: data.user.id, email });
}
test('confidentialité et droits', async () => {
  const anon = make();
  const a = await join('Admin'), b = await join('Bruno'), c = await join('Chloe');
  // Inscriptions refusées
  for (const [x, re] of [[{ code: CODE, password: 'motdepasse1', full_name: 'Sans Contact' }, /e-mail ou un numéro/], [{ code: 'faux', email: 'x@x.fr', password: 'motdepasse1', pseudo: 'Xx' }, /code/], [{ code: CODE, email: 'y@x.fr', password: 'motdepasse1', pseudo: 'BRUNO' }, /pseudo/], [{ code: CODE, email: b.email, password: 'motdepasse1', pseudo: 'Autre' }, /existe/], [{ code: CODE, email: 'z@x.fr', password: 'court', pseudo: 'Zz' }, /mot de passe/]])
    assert.match((await fn(anon, { action: 'register', ...(x.full_name === 'Sans Contact' ? {} : { phone: '0612345678' }), ...x })).error, re);
  // Un compte créé sans le code (inscription directe) ne voit rien
  const s = make(); const su = await s.auth.signUp({ email: 'intrus@example.com', password: 'motdepasse1' });
  for (const cl of [anon, s]) for (const t of ['profiles', 'messages', 'conversations', 'conversation_members']) { const r = await cl.from(t).select('*'); assert.ok(r.error || r.data.length === 0, t); }
  if (su.data.session) assert.ok((await s.rpc('open_direct', { other: a.id })).error);
  // Admin : le premier seulement, invisible des autres
  assert.equal((await a.rpc('am_admin')).data, true); assert.equal((await b.rpc('am_admin')).data, false);
  assert.ok((await b.rpc('admin_get_code')).error); assert.ok((await b.rpc('admin_set_code', { new_code: 'piratage-code' })).error);
  assert.match((await fn(b, { action: 'reset_password', member: a.id })).error, /refusé/); assert.match((await fn(anon, { action: 'remove_member', member: a.id })).error, /refusé/);
  for (const f of ['srv_enroll', 'srv_is_admin', 'srv_check_code']) assert.ok((await b.rpc(f, { uid: b.id, new_pseudo: 'x', code: CODE })).error);
  assert.ok(!JSON.stringify((await b.from('profiles').select('*')).data).includes('admin"'));
  // Fiche : modifiable uniquement par soi-même, même l'admin ne peut pas
  await a.from('profiles').update({ pseudo: 'Hacked' }).eq('id', b.id); await c.from('profiles').update({ pseudo: 'Hacked' }).eq('id', b.id);
  assert.equal((await b.from('profiles').select('pseudo').eq('id', b.id).single()).data.pseudo, 'Bruno');
  assert.ifError((await b.from('profiles').update({ phone: '06' }).eq('id', b.id)).error);
  assert.ok((await b.from('profiles').update({ avatar: 'https://x/y.png' }).eq('id', b.id)).error);
  assert.ok((await b.from('profiles').update({ id: a.id }).eq('id', b.id)).error);
  // Message privé b <-> c : a (admin) ne voit rien et n'écrit pas
  const dm = (await b.rpc('open_direct', { other: c.id })).data; assert.equal((await c.rpc('open_direct', { other: b.id })).data, dm);
  assert.ifError((await b.from('messages').insert({ conversation_id: dm, body: 'secret' })).error);
  assert.equal((await a.from('messages').select('*').eq('conversation_id', dm)).data.length, 0);
  assert.ok((await a.from('messages').insert({ conversation_id: dm, body: 'x' })).error);
  assert.ok((await b.from('messages').insert({ conversation_id: dm, body: 'x', author_id: c.id })).error);
  assert.ok((await b.from('messages').insert({ conversation_id: dm, body: ' \n ' })).error);
  assert.equal((await c.rpc('my_conversations')).data.find((x) => x.id === dm).unread, 1);
  await c.rpc('mark_read', { cid: dm }); assert.equal((await c.rpc('my_conversations')).data.find((x) => x.id === dm).unread, 0);
  assert.ok((await a.rpc('add_to_group', { cid: dm, members: [a.id] })).error); assert.ok((await a.from('conversation_members').insert({ conversation_id: dm, user_id: a.id })).error);
  // Suppression : seulement son propre message
  const mid = (await b.from('messages').select('id').eq('conversation_id', dm).single()).data.id;
  await c.rpc('delete_message', { mid }); assert.equal((await c.from('messages').select('body').eq('id', mid).single()).data.body, 'secret');
  await b.rpc('delete_message', { mid }); assert.equal((await c.from('messages').select('body').eq('id', mid).single()).data.body, '');
  // Groupe
  const g = (await b.rpc('create_group', { group_name: 'Noël', members: [c.id] })).data;
  assert.ok((await a.rpc('add_to_group', { cid: g, members: [a.id] })).error); assert.equal((await a.from('conversations').select('*').eq('id', g)).data.length, 0);
  assert.ifError((await c.rpc('add_to_group', { cid: g, members: [a.id] })).error); assert.equal((await a.from('conversations').select('*').eq('id', g)).data.length, 1);
  assert.ifError((await a.rpc('leave_group', { cid: g })).error); assert.equal((await a.from('conversations').select('*').eq('id', g)).data.length, 0);
  // Suppression de son propre compte
  assert.match((await fn(a, { action: 'delete_me' })).error, /administrateur/); assert.match((await fn(anon, { action: 'delete_me' })).error, /refusé/);
  const d = await join('Denis'); assert.deepEqual(await fn(d, { action: 'delete_me' }), { ok: true }); assert.equal((await a.from('profiles').select('id').eq('id', d.id)).data.length, 0);
  // Admin : mot de passe provisoire, retrait
  const { password } = await fn(a, { action: 'reset_password', member: c.id }); assert.match(password, /^\w{12}$/);
  assert.ok((await make().auth.signInWithPassword({ email: c.email, password: 'motdepasse1' })).error); assert.ifError((await make().auth.signInWithPassword({ email: c.email, password })).error);
  assert.match((await fn(a, { action: 'remove_member', member: a.id })).error, /propre compte/);
  assert.deepEqual(await fn(a, { action: 'remove_member', member: c.id }), { ok: true });
  assert.equal((await c.from('profiles').select('*')).data?.length ?? 0, 0); assert.equal((await c.from('messages').select('*')).data?.length ?? 0, 0);
});

test('statuts : réservés à la famille', async () => {
  const join2 = (client, opts) => new Promise((done) => {
    const channel = client.channel('presence-famille', { config: { presence: { key: 'x' }, ...opts } });
    let seen = {};
    channel.on('presence', { event: 'sync' }, () => { seen = channel.presenceState(); });
    channel.subscribe((s) => { if (s !== 'CLOSED') setTimeout(() => done({ s, channel, seen: () => seen }), 1500); });
  });
  const membre = make(), intrus = make(), anon = make();
  const { error } = await membre.auth.signInWithPassword({ email: 'bruno@example.com', password: 'motdepasse1' }); assert.ifError(error);
  await intrus.auth.signUp({ email: 'intrus2@example.com', password: 'motdepasse1' });
  await membre.realtime.setAuth(); await intrus.realtime.setAuth();
  const ok = await join2(membre, { private: true });
  assert.equal(ok.s, 'SUBSCRIBED'); await ok.channel.track({ status: 'online' });
  for (const c of [anon, intrus]) { assert.notEqual((await join2(c, { private: true })).s, 'SUBSCRIBED'); await c.removeAllChannels(); }
  // Un canal public du même nom ne montre rien de la famille
  const pub = await join2(anon, {}); assert.ok(!JSON.stringify(pub.seen()).includes('online'));
  for (const c of [membre, intrus, anon]) await c.removeAllChannels();
});

test('vocaux et appels : réservés aux participants', async () => {
  const v = await join('Vera'), w = await join('Willy'), z = await join('Zoe');
  const dm = (await v.rpc('open_direct', { other: w.id })).data;
  const data = 'data:audio/webm;codecs=opus;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH=';
  const sent = await v.rpc('send_voice', { cid: dm, data, ms: 4200 }); assert.ifError(sent.error);
  const msg = (await w.from('messages').select('*').eq('id', sent.data).single()).data;
  assert.deepEqual([msg.body, msg.audio_ms, msg.author_id], ['Message vocal', 4200, v.id]);
  assert.equal((await w.from('message_audio').select('data').eq('message_id', sent.data).single()).data.data, data);
  // Une autre personne ne peut ni écouter, ni envoyer, ni écrire l'enregistrement directement
  assert.equal((await z.from('message_audio').select('*')).data.length, 0);
  assert.ok((await z.rpc('send_voice', { cid: dm, data, ms: 1000 })).error);
  assert.ok((await make().rpc('send_voice', { cid: dm, data, ms: 1000 })).error);
  assert.ok((await v.from('message_audio').insert({ message_id: sent.data, data })).error);
  assert.ok((await v.from('messages').insert({ conversation_id: dm, body: 'x', audio_ms: 10 })).error);
  for (const bad of [{ data: 'data:text/html;base64,AAAA', ms: 10 }, { data, ms: 999999 }, { data: data + 'A'.repeat(900000), ms: 10 }]) assert.ok((await v.rpc('send_voice', { cid: dm, ...bad })).error);
  // Supprimer : seulement le sien, et l'enregistrement disparaît
  await w.rpc('delete_message', { mid: sent.data }); assert.equal((await w.from('message_audio').select('*')).data.length, 1);
  await v.rpc('delete_message', { mid: sent.data }); assert.equal((await w.from('message_audio').select('*')).data.length, 0);
  // Appels : seuls les participants rejoignent ; chacun ne reçoit que sa propre sonnerie
  const open = (client, topic) => new Promise((done) => {
    const channel = client.channel(topic, { config: { private: true } });
    channel.subscribe((s) => { if (s !== 'CLOSED') done({ s, channel }); });
  });
  for (const c of [v, w, z]) await c.realtime.setAuth();
  assert.equal((await open(v, `appel:${dm}`)).s, 'SUBSCRIBED');
  assert.notEqual((await open(z, `appel:${dm}`)).s, 'SUBSCRIBED');
  assert.notEqual((await open(z, 'appel:nimporte')).s, 'SUBSCRIBED');
  assert.notEqual((await open(z, `sonnerie:${w.id}`)).s, 'SUBSCRIBED');
  let rung = null;
  const mine = w.channel(`sonnerie:${w.id}`, { config: { private: true } });
  mine.on('broadcast', { event: 'appel' }, ({ payload }) => { rung = payload; });
  await new Promise((done) => mine.subscribe((s) => { if (s === 'SUBSCRIBED') done(); }));
  await v.channel(`sonnerie:${w.id}`, { config: { private: true } }).httpSend('appel', { conversation: dm, from: v.id });
  await new Promise((done) => setTimeout(done, 2000));
  assert.equal(rung?.conversation, dm);
  for (const c of [v, w, z]) await c.removeAllChannels();
});

test('photos, réactions, lecture privée et réglages', async () => {
  const p = await join('Paul'), q = await join('Quentin'), r = await join('Rosa');
  const admin = make();
  assert.ifError((await admin.auth.signInWithPassword({ email: 'admin@example.com', password: 'motdepasse1' })).error);
  const dm = (await p.rpc('open_direct', { other: q.id })).data;
  // Photo : participants seulement
  const data = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
  const sent = await p.rpc('send_photo', { cid: dm, data, w: 640, h: 480 }); assert.ifError(sent.error);
  const msg = (await q.from('messages').select('*').eq('id', sent.data).single()).data;
  assert.deepEqual([msg.body, msg.image_w, msg.image_h, msg.author_id, msg.reactions], ['Photo', 640, 480, p.id, {}]);
  assert.equal((await q.from('message_image').select('data').eq('message_id', sent.data).single()).data.data, data);
  assert.equal((await r.from('message_image').select('*')).data.length, 0);
  assert.equal((await admin.from('message_image').select('*')).data.length, 0);
  assert.ok((await r.rpc('send_photo', { cid: dm, data, w: 1, h: 1 })).error);
  assert.ok((await make().rpc('send_photo', { cid: dm, data, w: 1, h: 1 })).error);
  assert.ok((await p.from('message_image').insert({ message_id: sent.data, data })).error);
  assert.ok((await p.from('messages').insert({ conversation_id: dm, body: 'x', image_w: 5 })).error);
  for (const bad of [{ data: 'data:text/html;base64,AAAA', w: 1, h: 1 }, { data, w: 0, h: 1 }, { data: data + 'A'.repeat(700000), w: 1, h: 1 }]) assert.ok((await p.rpc('send_photo', { cid: dm, ...bad })).error);
  // Réactions
  assert.ifError((await q.rpc('react', { mid: sent.data, emoji: '❤️' })).error);
  assert.ifError((await p.rpc('react', { mid: sent.data, emoji: '👍' })).error);
  assert.ok((await q.rpc('react', { mid: sent.data, emoji: '<b>' })).error);
  assert.ok((await r.rpc('react', { mid: sent.data, emoji: '👍' })).error);
  assert.ok((await make().rpc('react', { mid: sent.data, emoji: '👍' })).error);
  assert.ok((await q.from('messages').update({ reactions: {} }).eq('id', sent.data)).error);
  const reactions = async () => (await p.from('messages').select('reactions').eq('id', sent.data).single()).data.reactions;
  assert.deepEqual(await reactions(), { [p.id]: '👍', [q.id]: '❤️' });
  await q.rpc('react', { mid: sent.data, emoji: null }); assert.deepEqual(await reactions(), { [p.id]: '👍' });
  // Lecture : l'heure des autres n'existe nulle part côté membre, les compteurs restent justes
  assert.ok((await p.from('conversation_members').select('last_read_at')).error);
  assert.ok((await p.from('reads').select('*')).error);
  const unread = async () => (await q.rpc('my_conversations')).data.find((c) => c.id === dm).unread;
  assert.equal(await unread(), 1); await q.rpc('mark_read', { cid: dm }); assert.equal(await unread(), 0);
  // Réglages : lus par la famille, modifiés par l'administrateur seul
  assert.ok((await q.rpc('admin_set_settings', { new_data: { title: 'Pirate' } })).error);
  assert.ok((await q.from('app_settings').update({ data: {} }).eq('id', true)).error);
  assert.ok((await q.rpc('admin_stats')).error);
  assert.ifError((await admin.rpc('admin_set_settings', { new_data: { title: 'Les Durand', salon: 'La table', annonce: 'Dimanche midi' } })).error);
  assert.equal((await q.from('app_settings').select('data').single()).data.data.title, 'Les Durand');
  assert.equal((await q.from('conversations').select('name').eq('kind', 'general').single()).data.name, 'La table');
  assert.ok((await admin.rpc('admin_set_settings', { new_data: { title: 'x'.repeat(41) } })).error);
  const anon = await make().from('app_settings').select('*'); assert.ok(anon.error || anon.data.length === 0);
  assert.ifError((await admin.rpc('admin_set_settings', { new_data: {} })).error);
  assert.equal((await q.from('conversations').select('name').eq('kind', 'general').single()).data.name, 'Salon général');
  assert.ok((await admin.rpc('admin_stats')).data.photos >= 1);
  // Suppression : la photo et les réactions disparaissent ; l'admin ne modère que le salon général
  await admin.rpc('delete_message', { mid: sent.data }); assert.equal((await q.from('message_image').select('*')).data.length, 1);
  await p.rpc('delete_message', { mid: sent.data }); assert.equal((await q.from('message_image').select('*')).data.length, 0);
  assert.deepEqual(await reactions(), {});
  const general = (await q.from('conversations').select('id').eq('kind', 'general').single()).data.id;
  assert.ifError((await q.from('messages').insert({ conversation_id: general, body: 'à retirer' })).error);
  const gid = (await q.from('messages').select('id').eq('body', 'à retirer').single()).data.id;
  await r.rpc('delete_message', { mid: gid }); assert.equal((await q.from('messages').select('body').eq('id', gid).single()).data.body, 'à retirer');
  await admin.rpc('delete_message', { mid: gid }); assert.equal((await q.from('messages').select('body').eq('id', gid).single()).data.body, '');
});

test('sondages : vote secret pour tous, pourcentages après le vote', async () => {
  const s = await join('Samia'), t = await join('Theo'), u = await join('Ugo'), admin = make();
  assert.ifError((await admin.auth.signInWithPassword({ email: 'admin@example.com', password: 'motdepasse1' })).error);
  // La famille publie (depuis la A.0), jamais quelqu'un de l'extérieur, avec une question et de 2 à 12 choix
  assert.ok((await make().rpc('create_poll', { question: 'Pirate ?', options: ['oui', 'non'] })).error);
  for (const bad of [{ question: ' ', options: ['a', 'b'] }, { question: 'Q', options: ['a', ' '] }, { question: 'Q', options: Array.from({ length: 13 }, (_, i) => `${i}`) }, { question: 'Q', options: ['a', 'x'.repeat(81)] }]) assert.ok((await admin.rpc('create_poll', bad)).error);
  assert.ifError((await admin.rpc('create_poll', { question: ' Dimanche ? ', options: ['Oui', ' Non ', ''] })).error);
  const msg = (await s.from('messages').select('*').eq('body', 'Sondage : Dimanche ?').single()).data;
  const pid = msg.poll_id; assert.ok(pid);
  const see = async (c) => (await c.rpc('get_polls', { ids: [pid] })).data[0];
  assert.deepEqual(await see(s), { id: pid, question: 'Dimanche ?', options: ['Oui', 'Non'], closed: false, voted: false, total: 0, counts: null });
  // Un seul vote, définitif ; les totaux à partir de 3 votes, et seulement pour qui a voté
  assert.ifError((await s.rpc('vote', { poll: pid, pick: 0 })).error);
  assert.match((await s.rpc('vote', { poll: pid, pick: 1 })).error.message, /déjà voté/);
  assert.ifError((await t.rpc('vote', { poll: pid, pick: 1 })).error);
  assert.deepEqual([(await see(t)).counts, (await see(t)).total, (await see(t)).voted], [null, 2, true]);
  for (const pick of [-1, 2]) assert.ok((await u.rpc('vote', { poll: pid, pick })).error);
  assert.ok((await make().rpc('vote', { poll: pid, pick: 0 })).error);
  assert.ifError((await u.rpc('vote', { poll: pid, pick: 1 })).error);
  assert.deepEqual((await see(t)).counts, [1, 2]);
  // L'administrateur voit exactement la même chose que les autres : ni noms, ni totaux avant d'avoir voté
  const boss = await see(admin); assert.deepEqual([boss.counts, boss.voted, Object.keys(boss).sort()], [null, false, ['closed', 'counts', 'id', 'options', 'question', 'total', 'voted']]);
  for (const c of [t, admin]) for (const table of ['ballots', 'tallies']) assert.ok((await c.from(table).select('*')).error);
  assert.ok((await t.from('polls').update({ question: 'x' }).eq('id', pid)).error);
  assert.ok((await t.from('messages').insert({ conversation_id: msg.conversation_id, body: 'x', poll_id: pid })).error);
  const anon = await make().from('polls').select('*'); assert.ok(anon.error || anon.data.length === 0);
  assert.ok((await make().rpc('get_polls', { ids: [pid] })).error);
  // Fin du sondage (résultats pour tous), puis suppression
  assert.ok((await t.rpc('close_poll', { poll: pid })).error);
  assert.ifError((await admin.rpc('close_poll', { poll: pid })).error);
  assert.deepEqual((await see(admin)).counts, [1, 2]);
  assert.ok((await admin.rpc('vote', { poll: pid, pick: 0 })).error);
  await t.rpc('delete_message', { mid: msg.id }); assert.equal((await see(t)).id, pid);
  await admin.rpc('delete_message', { mid: msg.id }); assert.deepEqual((await t.rpc('get_polls', { ids: [pid] })).data, []);
});

test('répondre à un message : même conversation seulement', async () => {
  const k = await join('Karim'), l = await join('Lea'), m = await join('Malo');
  const dm = (await k.rpc('open_direct', { other: l.id })).data, other = (await k.rpc('open_direct', { other: m.id })).data;
  const first = (await l.from('messages').insert({ conversation_id: dm, body: 'Qui vient ?' }).select('id').single()).data.id;
  assert.ifError((await k.from('messages').insert({ conversation_id: dm, body: 'Moi', reply_to: first })).error);
  const seen = (await l.from('messages').select('body, reply_to, quoted:reply_to(id, author_id, body)').eq('body', 'Moi').single()).data;
  assert.deepEqual(seen.quoted, { id: first, author_id: l.id, body: 'Qui vient ?' });
  // Pas de réponse vers une autre conversation
  assert.ok((await k.from('messages').insert({ conversation_id: other, body: 'fuite', reply_to: first })).error);
  assert.ok((await m.from('messages').insert({ conversation_id: other, body: 'fuite', reply_to: first })).error);
  // Vocal ou photo : rattaché après coup, par son auteur seulement
  const data = 'data:audio/webm;codecs=opus;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH=';
  const voice = (await k.rpc('send_voice', { cid: dm, data, ms: 1000 })).data;
  const reply = async () => (await k.from('messages').select('reply_to').eq('id', voice).single()).data.reply_to;
  await l.rpc('set_reply', { mid: voice, parent: first }); assert.equal(await reply(), null);
  assert.ifError((await k.rpc('set_reply', { mid: voice, parent: first })).error); assert.equal(await reply(), first);
  const elsewhere = (await k.from('messages').insert({ conversation_id: other, body: 'ailleurs' }).select('id').single()).data.id;
  const second = (await k.rpc('send_voice', { cid: dm, data, ms: 1000 })).data;
  assert.ok((await k.rpc('set_reply', { mid: second, parent: elsewhere })).error);
  assert.ok((await k.from('messages').update({ reply_to: null }).eq('id', voice)).error);
});

test('validation des inscriptions, dernière connexion et robot', async () => {
  const chef = make();
  assert.ifError((await chef.auth.signInWithPassword({ email: 'admin@example.com', password: 'motdepasse1' })).error);
  const vera = await join('Gaston'), nino = await join('Hugo', { accept: false, city: 'Brest', postcode: '29200' });
  const general = (await vera.from('conversations').select('id').eq('kind', 'general').single()).data.id;
  assert.ifError((await vera.from('messages').insert({ conversation_id: general, body: 'entre nous' })).error);
  // En attente : ni membres, ni messages, ni rien à écrire
  assert.equal((await nino.rpc('my_access')).data, 'pending');
  for (const t of ['profiles', 'messages', 'conversations', 'conversation_members', 'app_settings', 'polls', 'last_seen']) {
    const x = await nino.from(t).select('*'); assert.ok(x.error || x.data.length === 0, t);
  }
  assert.deepEqual((await nino.rpc('my_conversations')).data, []);
  assert.ok((await nino.rpc('open_direct', { other: vera.id })).error);
  assert.ok((await nino.rpc('create_group', { group_name: 'x', members: [vera.id] })).error);
  assert.ok((await nino.from('messages').insert({ conversation_id: general, body: 'coucou' })).error);
  assert.ok((await nino.rpc('vote', { poll: 1, pick: 0 })).error);
  assert.ok((await nino.rpc('admin_approve', { member: nino.id })).error);
  assert.ok((await nino.from('profiles').update({ approved: true }).eq('id', nino.id)).error);
  await nino.rpc('seen'); assert.equal((await chef.from('last_seen').select('*').eq('user_id', nino.id)).data.length, 0);
  // Les membres ne le voient pas et ne peuvent pas lui écrire ; l'administrateur le voit avec ses coordonnées
  assert.equal((await vera.from('profiles').select('*').eq('id', nino.id)).data.length, 0);
  assert.ok((await vera.rpc('open_direct', { other: nino.id })).error);
  assert.ok((await vera.rpc('admin_approve', { member: nino.id })).error);
  const card = (await chef.from('profiles').select('*').eq('id', nino.id).single()).data;
  assert.deepEqual([card.approved, card.phone, card.contact_email, card.full_name, card.city, card.postcode], [false, '06 12 34 56 78', 'hugo@example.com', 'Hugo Test', 'Brest', '29200']);
  assert.ifError((await chef.rpc('admin_approve', { member: nino.id })).error);
  assert.equal((await nino.rpc('my_access')).data, 'ok');
  assert.ok((await nino.from('messages').select('body').eq('conversation_id', general)).data.some((m) => m.body === 'entre nous'));
  // Dernière connexion : écrite par soi seulement, lue par la famille
  assert.ifError((await nino.rpc('seen')).error);
  assert.equal((await vera.from('last_seen').select('*').eq('user_id', nino.id)).data.length, 1);
  assert.ok((await vera.from('last_seen').insert({ user_id: vera.id })).error);
  assert.ok((await vera.from('last_seen').update({ at: new Date().toISOString() }).eq('user_id', nino.id)).error);
  assert.ok((await make().rpc('seen')).error);
  // Refus : le compte disparaît
  const omar = await join('Iris', { accept: false });
  assert.deepEqual(await fn(chef, { action: 'remove_member', member: omar.id }), { ok: true });
  assert.equal((await omar.rpc('my_access')).data, 'none');
  // Personne ne peut se faire passer pour le robot
  assert.ok((await vera.from('messages').insert({ conversation_id: general, body: 'faux', robot: true })).error);
  assert.ok((await vera.rpc('robot_message')).error);
});

test('version 1.9 : bots, annonce des sondages et mode édition', async () => {
  const admin = make();
  assert.ifError((await admin.auth.signInWithPassword({ email: 'admin@example.com', password: 'motdepasse1' })).error);
  const nina = await join('Noemie'), paul = await join('Pascal');
  const general = (await nina.from('conversations').select('id').eq('kind', 'general').single()).data.id;
  const sql = (q) => require('child_process').execFileSync('psql', [process.env.BASE || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-qXAt', '-v', 'ON_ERROR_STOP=1', '-c', q]).toString().trim();
  const lines = async () => (await nina.from('messages').select('*').eq('conversation_id', general).order('id')).data;
  // Les bots : réservés à l'administrateur
  assert.equal((await nina.from('bots').select('*')).data?.length ?? 0, 0);
  const good = { name: 'Chef', emoji: '🍲', message: 'À table !', times: ['12:00', '19:30'] };
  assert.ok((await nina.rpc('admin_save_bot', { bot: good })).error);
  assert.ok((await nina.rpc('admin_delete_bot', { bot_id: 1 })).error);
  assert.ok((await nina.from('bots').insert({ name: 'Pirate', message: 'x' })).error);
  for (const bad of [{ name: 'x' }, { message: ' ' }, { times: [] }, { times: ['25:00'] }, { times: ['12:02'] }]) assert.ok((await admin.rpc('admin_save_bot', { bot: { ...good, ...bad } })).error, JSON.stringify(bad));
  const seeded = (await admin.from('bots').select('*').order('id')).data;
  assert.deepEqual(seeded.slice(0, 2).map((b) => [b.name, b.times, b.on_poll, b.profile_reminder]), [['Robot Cocoon', ['11:00', '18:00'], false, true], ['Robot Cocoon', [], true, false]]);
  const chef = (await admin.rpc('admin_save_bot', { bot: good })).data; assert.ok(chef);
  // Ils parlent à l'heure prévue (heure de Paris), une seule fois
  const before = (await lines()).length;
  sql("select private.run_bots('2027-01-15 11:02:00 Europe/Paris')");
  sql("select private.run_bots('2027-01-15 11:04:00 Europe/Paris')");
  sql("select private.run_bots('2027-01-15 12:00:00 Europe/Paris')");
  sql("select private.run_bots('2027-01-15 15:45:00 Europe/Paris')");
  sql("select private.run_bots('2027-01-15 18:00:00 Europe/Paris')");
  const said = (await lines()).slice(before);
  assert.deepEqual(said.map((m) => [m.bot_name, m.bot_emoji, m.robot, m.author_id]), [['Robot Cocoon', '', true, null], ['Chef', '🍲', true, null], ['Robot Cocoon', '', true, null]]);
  assert.ok(!said[0].body.includes('profil')); assert.ok(said[2].body.includes('compléter votre profil'));
  // En pause, puis supprimé
  assert.ifError((await admin.rpc('admin_save_bot', { bot: { ...good, id: chef, active: false } })).error);
  sql("select private.run_bots('2027-01-16 12:00:00 Europe/Paris')"); assert.equal((await lines()).length, before + 3);
  assert.ifError((await admin.rpc('admin_delete_bot', { bot_id: chef })).error);
  assert.equal((await admin.from('bots').select('*').eq('id', chef)).data.length, 0);
  // Un bot annonce le nouveau sondage
  assert.ifError((await admin.rpc('create_poll', { question: 'Noël où ?', options: ['Brest', 'Lyon'] })).error);
  const [poll, news] = (await lines()).slice(-2);
  assert.ok(poll.poll_id); assert.equal(news.robot, true); assert.equal(news.author_id, null); assert.ok(news.body.endsWith(' « Noël où ? »'), news.body);
  // Sondage : modifiable tant que personne n'a voté
  assert.ok((await nina.rpc('admin_edit_poll', { poll: poll.poll_id, new_question: 'x', new_options: ['a', 'b'] })).error);
  assert.ifError((await admin.rpc('admin_edit_poll', { poll: poll.poll_id, new_question: 'Noël chez qui ?', new_options: ['Mamie', 'Nous', 'Ailleurs'] })).error);
  assert.deepEqual((await nina.rpc('get_polls', { ids: [poll.poll_id] })).data[0].options, ['Mamie', 'Nous', 'Ailleurs']);
  assert.ifError((await nina.rpc('vote', { poll: poll.poll_id, pick: 2 })).error);
  // Depuis la A.0 : encore modifiable après un vote. Question seule : les votes restent. Choix changés : ils repartent de zéro.
  const total = async () => (await nina.rpc('get_polls', { ids: [poll.poll_id] })).data[0];
  assert.ifError((await admin.rpc('admin_edit_poll', { poll: poll.poll_id, new_question: 'Autre', new_options: ['Mamie', 'Nous', 'Ailleurs'] })).error);
  assert.deepEqual([(await total()).total, (await total()).voted], [1, true]);
  assert.ifError((await admin.rpc('admin_edit_poll', { poll: poll.poll_id, new_question: 'Autre', new_options: ['a', 'b'] })).error);
  assert.deepEqual([(await total()).total, (await total()).voted], [0, false]);
  assert.ifError((await nina.rpc('vote', { poll: poll.poll_id, pick: 1 })).error);
  // Messages : l'administrateur corrige, et c'est écrit
  const mine = (await nina.from('messages').insert({ conversation_id: general, body: 'bonjor' }).select('id').single()).data.id;
  assert.ok((await paul.rpc('admin_edit_message', { mid: mine, new_body: 'pirate' })).error);
  assert.ok((await nina.rpc('admin_edit_message', { mid: mine, new_body: 'pirate' })).error);
  assert.ok((await nina.from('messages').update({ body: 'x' }).eq('id', mine)).error);
  assert.ok((await nina.from('messages').insert({ conversation_id: general, body: 'x', bot_name: 'Robot Cocoon' })).error);
  assert.ok((await nina.from('messages').insert({ conversation_id: general, body: 'x', edited_by_admin: true })).error);
  const read = async () => (await nina.from('messages').select('body, edited_by_admin, author_id').eq('id', mine).single()).data;
  assert.ifError((await admin.rpc('admin_edit_message', { mid: mine, new_body: 'bonjour' })).error);
  assert.deepEqual(await read(), { body: "bonjour\n(modifié par l'administrateur)", edited_by_admin: true, author_id: nina.id });
  assert.ifError((await admin.rpc('admin_edit_message', { mid: mine, new_body: "Bonjour !\n(modifié par l'administrateur)" })).error);
  assert.equal((await read()).body, "Bonjour !\n(modifié par l'administrateur)");
  // Jamais dans une conversation privée des autres, ni celle qu'il partage avec eux
  const theirs = (await nina.rpc('open_direct', { other: paul.id })).data;
  const hidden = (await nina.from('messages').insert({ conversation_id: theirs, body: 'privé' }).select('id').single()).data.id;
  assert.ok((await admin.rpc('admin_edit_message', { mid: hidden, new_body: 'x' })).error);
  const boss = (await admin.auth.getUser()).data.user.id;
  const ours = (await nina.rpc('open_direct', { other: boss })).data;
  const toBoss = (await nina.from('messages').insert({ conversation_id: ours, body: 'à toi' }).select('id').single()).data.id;
  assert.ok((await admin.rpc('admin_edit_message', { mid: toBoss, new_body: 'x' })).error);
  // Fiches : l'administrateur peut les corriger, les membres non
  assert.ok((await paul.rpc('admin_update_profile', { member: nina.id, changes: { pseudo: 'Pirate' } })).error);
  assert.ifError((await admin.rpc('admin_update_profile', { member: nina.id, changes: { pseudo: 'Ninette', city: 'Lyon', postcode: '69001' } })).error);
  const card = (await paul.from('profiles').select('pseudo, city, postcode, full_name').eq('id', nina.id).single()).data;
  assert.deepEqual(card, { pseudo: 'Ninette', city: 'Lyon', postcode: '69001', full_name: 'Noemie Test' });
  assert.ok((await admin.rpc('admin_update_profile', { member: nina.id, changes: { avatar: 'https://x/y.png' } })).error);
  for (const f of ['admin_save_bot', 'admin_delete_bot', 'admin_edit_message', 'admin_update_profile', 'admin_edit_poll']) assert.equal(sql(`select has_function_privilege('anon', oid, 'execute') from pg_proc where proname = '${f}'`), 'f', f);
});

test('version 2.0 : code vérifié seul, inscription par numéro, pseudo tiré du prénom', async () => {
  const anon = make();
  assert.deepEqual(await fn(anon, { action: 'check_code', code: `  ${CODE.toLowerCase()} ` }), { ok: true });
  assert.match((await fn(anon, { action: 'check_code', code: 'faux-code' })).error, /code familial/);
  const signUp = async (more, login) => {
    const c = make();
    assert.deepEqual(await fn(c, { action: 'register', code: CODE, password: 'motdepasse1', ...more }), { ok: true });
    const { data, error } = await c.auth.signInWithPassword({ email: login, password: 'motdepasse1' }); assert.ifError(error);
    assert.ifError((await boss.rpc('admin_approve', { member: data.user.id })).error);
    return (await c.from('profiles').select('pseudo, full_name, phone, contact_email').eq('id', data.user.id).single()).data;
  };
  // Les trois écritures d'un même numéro donnent le même compte.
  assert.deepEqual(await signUp({ full_name: 'Zoé  Martin', phone: '07 11 22 33 44' }, 'tel-33711223344@cocoon.invalid'),
    { pseudo: 'Zoé', full_name: 'Zoé  Martin', phone: '07 11 22 33 44', contact_email: '' });
  for (const phone of ['+33 7 11 22 33 44', '0033 7 11.22.33.44', '+33 (0)7 11 22 33 44']) {
    assert.match((await fn(anon, { action: 'register', code: CODE, password: 'motdepasse1', full_name: 'Autre Personne', phone })).error, /existe déjà avec ce numéro/);
  }
  assert.equal((await signUp({ full_name: 'Zoé Durand', email: 'Zoe.Durand@example.com' }, 'zoe.durand@example.com')).pseudo, 'Zoé 2');
  assert.match((await fn(anon, { action: 'register', code: CODE, password: 'motdepasse1', full_name: 'Faux Numéro', phone: 'abc' })).error, /numéro de téléphone n'est pas valide/);
  assert.match((await fn(anon, { action: 'register', code: CODE, password: 'motdepasse1', full_name: 'Faux', email: 'tel-33700000000@cocoon.invalid' })).error, /e-mail n'est pas valide/);
  assert.match((await fn(anon, { action: 'register', code: CODE, password: 'motdepasse1', phone: '0700000000' })).error, /prénom et votre nom/);
});

test('version A.0 : avatar, date de naissance, sondages pour tous, fête du prénom', async () => {
  const sql = (q) => require('child_process').execFileSync('psql', [process.env.BASE || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-qXAt', '-v', 'ON_ERROR_STOP=1', '-c', q]).toString().trim();
  const look = { peau: '#f7c8a2', cheveux: 'long', haut: 'robe', col: '#d4434e', acc: ['sac'] };
  const max = await join('Mathilde', { birthday: '1990-05-17', look });
  const card = async (c, id) => (await c.from('profiles').select('birthday, look, pseudo').eq('id', id).single()).data;
  assert.deepEqual(await card(max, max.id), { birthday: '1990-05-17', look, pseudo: 'Mathilde' });
  // Une date impossible est refusée ; un avatar qui n'est pas une liste de choix est ignoré.
  const anon = make();
  for (const birthday of ['1990-02-30', '2990-01-01', '17/05/1990']) {
    assert.match((await fn(anon, { action: 'register', code: CODE, password: 'motdepasse1', full_name: 'Date Fausse', phone: '0711000001', birthday })).error, /date de naissance/);
  }
  const lea = await join('Leonie', { look: 'pirate' });
  assert.equal((await card(lea, lea.id)).look, null);
  // Chacun change son avatar, jamais celui d'un autre ; la famille le voit.
  assert.ifError((await lea.from('profiles').update({ look: { ...look, cheveux: 'court' } }).eq('id', lea.id)).error);
  await max.from('profiles').update({ look: { cheveux: 'chauve' } }).eq('id', lea.id);
  assert.equal((await card(max, lea.id)).look.cheveux, 'court');
  for (const bad of [[1, 2], 'x', { a: 'x'.repeat(3000) }]) assert.ok((await lea.from('profiles').update({ look: bad }).eq('id', lea.id)).error, JSON.stringify(bad).slice(0, 20));
  // Toute la famille lance des sondages ; les modifier ou les terminer reste à l'administrateur.
  assert.ifError((await lea.rpc('create_poll', { question: 'Cinéma ?', options: ['Oui', 'Non'] })).error);
  const pid = (await lea.from('polls').select('id').eq('question', 'Cinéma ?').single()).data.id;
  assert.ok((await lea.rpc('admin_edit_poll', { poll: pid, new_question: 'x', new_options: ['a', 'b'] })).error);
  assert.ok((await lea.rpc('close_poll', { poll: pid })).error);
  // La fête : à 9 h à Paris, une seule fois, et seulement si l'administrateur l'a activée.
  const general = (await max.from('conversations').select('id').eq('kind', 'general').single()).data.id;
  const wishes = async () => (await max.from('messages').select('body, robot').eq('conversation_id', general).like('body', '🌼%')).data;
  const run = (t) => sql(`select private.run_fetes('${t} Europe/Paris')`);
  sql("update public.app_settings set data = data - 'fetes'");
  run('2027-03-14 09:00:00'); assert.equal((await wishes()).length, 0);
  sql("update public.app_settings set data = data || '{\"fetes\": true}'");
  run('2027-03-14 08:00:00'); run('2027-03-14 10:00:00'); run('2027-03-13 09:00:00'); assert.equal((await wishes()).length, 0);
  run('2027-03-14 09:00:00'); run('2027-03-14 09:30:00');
  assert.deepEqual(await wishes(), [{ body: '🌼 Bonne fête Mathilde !', robot: true }]);
  // « Papy » ne compte pas, les accents non plus.
  assert.equal(sql("select mois || '-' || jour from private.fete_de('Papy Étienne Le Gall', 'x')"), '12-26');
  assert.equal(sql("select mois || '-' || jour from private.fete_de('', 'Jean-Pierre')"), '6-24');
  assert.equal(sql("select count(*) from private.fete_de('Moumoune', 'Moumoune')"), '0');
  for (const f of ['run_fetes', 'fete_de']) assert.equal(sql(`select has_function_privilege('authenticated', oid, 'execute') from pg_proc where proname = '${f}'`), 'f', f);
});

test('le robot du salon : « Dire maintenant » réservé à l’administrateur', async () => {
  const chef = boss, lulu = await join('Lulu');
  const general = (await chef.from('conversations').select('id').eq('kind', 'general').single()).data.id;
  assert.ok((await lulu.rpc('admin_bot_say', { said: 'pirate' })).error);
  assert.ok((await make().rpc('admin_bot_say', { said: 'pirate' })).error);
  assert.ok((await chef.rpc('admin_bot_say', { said: '   ' })).error);
  assert.ifError((await chef.rpc('admin_set_settings', { new_data: { title: 'Cocoon', robot: { nom: 'Pépin', place: 9 } } })).error);
  assert.ifError((await chef.rpc('admin_bot_say', { said: '  Repas dimanche  ' })).error);
  const m = (await lulu.from('messages').select('body, robot, bot_name, author_id').eq('conversation_id', general).order('id', { ascending: false }).limit(1).single()).data;
  assert.deepEqual(m, { body: 'Repas dimanche', robot: true, bot_name: 'Pépin', author_id: null });
});
