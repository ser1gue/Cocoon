// Fonction serveur : inscription avec le code familial, et actions de l'administrateur.
const URL_ = Deno.env.get("SUPABASE_URL")!;
// Clé secrète fournie par Supabase à la fonction (ancien ou nouveau format). Elle ne quitte jamais le serveur.
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
class Refus extends Error {}

const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

function call(path: string, method: string, body?: unknown, token = KEY) {
  const headers: Record<string, string> = { apikey: KEY, "Content-Type": "application/json" };
  // Les nouvelles clés « sb_secret_ » ne vont que dans apikey, jamais dans Authorization.
  if (!token.startsWith("sb_")) headers.Authorization = `Bearer ${token}`;
  return fetch(URL_ + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
async function rpc(name: string, args: unknown) {
  const r = await call(`/rest/v1/rpc/${name}`, "POST", args);
  const text = await r.text();
  if (!r.ok) throw new Error(`${name}: ${text}`);
  return text ? JSON.parse(text) : null;
}
const text = (v: unknown) => (typeof v === "string" ? v : "");

// Un numéro réduit à ses chiffres (même règle que dans le logiciel).
function numero(v: string) {
  if (!/^[\d\s.()+-]+$/.test(v)) return "";
  let n = v.replace(/[^\d+]/g, "");
  if (n.startsWith("+")) n = n.slice(1);
  else if (n.startsWith("00")) n = n.slice(2);
  else if (/^0\d{9}$/.test(n)) n = `33${n.slice(1)}`;
  n = n.replace(/^330(?=\d{9}$)/, "33");
  return /^\d{8,15}$/.test(n) ? n : "";
}
async function requireCode(code: unknown) {
  const check = await rpc("srv_check_code", { code: text(code) });
  if (check === "busy") throw new Refus("Trop d'essais avec un mauvais code. Réessayez dans 15 minutes.");
  if (check !== "ok") throw new Refus("Ce code familial n'est pas le bon.");
}

// Une date « AAAA-MM-JJ » qui existe, ni dans le futur ni trop ancienne.
function dateValide(v: string) {
  const d = new Date(`${v}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) && d.getTime() < Date.now() && v >= "1900-01-01";
}

// Inscription avec une adresse e-mail ou un numéro de téléphone (aucun SMS n'est envoyé).
async function register(b: Record<string, unknown>) {
  const given = text(b.email).trim().toLowerCase();
  const password = text(b.password);
  const phone = text(b.phone).trim();
  const fullName = text(b.full_name).trim().slice(0, 80);
  // Les versions d'avant la 2.0 envoient un pseudo ; ensuite il est fabriqué à partir du prénom.
  const pseudo = text(b.pseudo).trim();
  const city = text(b.city).trim();
  const postcode = text(b.postcode).trim();
  if (given && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(given) || given.endsWith(".invalid") || given.length > 120)) {
    throw new Refus("Cette adresse e-mail n'est pas valide.");
  }
  const digits = numero(phone);
  if (phone.length > 40 || (!given && phone && !digits)) throw new Refus("Ce numéro de téléphone n'est pas valide.");
  if (!given && !digits) throw new Refus("Écrivez une adresse e-mail ou un numéro de téléphone.");
  // Sans e-mail, le compte reçoit une adresse interne tirée du numéro, à laquelle rien n'est jamais envoyé.
  const email = given || `tel-${digits}@cocoon.invalid`;
  if (password.length < 8 || password.length > 72) throw new Refus("Le mot de passe doit faire au moins 8 caractères.");
  if (pseudo) {
    if ([...pseudo].length < 2 || [...pseudo].length > 24) throw new Refus("Le pseudo doit faire entre 2 et 24 caractères.");
  } else if ([...fullName].length < 2) throw new Refus("Écrivez votre prénom et votre nom.");
  if (city.length > 80) throw new Refus("Le nom de la ville est trop long.");
  if (postcode.length > 10) throw new Refus("Le code postal est trop long.");
  // Depuis la 3.0 : la date de naissance et l'avatar. Les versions d'avant ne les envoient pas.
  const birthday = text(b.birthday).trim();
  if (birthday && !dateValide(birthday)) throw new Refus("Cette date de naissance n'est pas valide.");
  const look = b.look && typeof b.look === "object" && !Array.isArray(b.look) && JSON.stringify(b.look).length <= 1500 ? b.look : null;

  await requireCode(b.code);

  const r = await call("/auth/v1/admin/users", "POST", { email, password, email_confirm: true });
  const user = await r.json();
  if (!r.ok) {
    if (r.status === 422 && /exist|registered/i.test(JSON.stringify(user))) {
      throw new Refus(given ? "Un compte existe déjà avec cette adresse e-mail." : "Un compte existe déjà avec ce numéro.");
    }
    if (/weak|password/i.test(JSON.stringify(user))) throw new Refus("Ce mot de passe est trop simple.");
    throw new Error(JSON.stringify(user));
  }
  try {
    await rpc("srv_enroll", {
      uid: user.id, new_pseudo: pseudo, new_full_name: fullName, new_phone: phone,
      new_email: given, new_city: city, new_postcode: postcode,
      ...(birthday || look ? { new_birthday: birthday || null, new_look: look } : {}),
    });
  } catch (e) {
    await call(`/auth/v1/admin/users/${user.id}`, "DELETE");
    if (/profiles_pseudo_key/.test(String(e))) throw new Refus("Ce pseudo est déjà pris.");
    throw e;
  }
  return { ok: true };
}

async function whoIs(req: Request): Promise<string> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const r = await call("/auth/v1/user", "GET", undefined, token);
  const user = r.ok ? await r.json() : null;
  if (!user?.id) throw new Refus("Accès refusé.");
  return user.id;
}
async function requireAdmin(req: Request): Promise<string> {
  const id = await whoIs(req);
  if (!(await rpc("srv_is_admin", { uid: id }))) throw new Refus("Accès refusé.");
  return id;
}
function target(b: Record<string, unknown>) {
  const id = text(b.member);
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Refus("Membre introuvable.");
  return id;
}

async function resetPassword(req: Request, b: Record<string, unknown>) {
  await requireAdmin(req);
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789"; // 31 signes, sans caractères ambigus
  let password = "";
  while (password.length < 12) {
    const [n] = crypto.getRandomValues(new Uint8Array(1));
    if (n < 248) password += alphabet[n % 31];
  }
  const r = await call(`/auth/v1/admin/users/${target(b)}`, "PUT", { password });
  if (!r.ok) throw new Error(await r.text());
  return { password };
}

async function removeMember(req: Request, b: Record<string, unknown>) {
  const me = await requireAdmin(req);
  const id = target(b);
  if (id === me) throw new Refus("Vous ne pouvez pas retirer votre propre compte.");
  const r = await call(`/auth/v1/admin/users/${id}`, "DELETE");
  if (!r.ok) throw new Error(await r.text());
  return { ok: true };
}

async function deleteMe(req: Request) {
  const id = await whoIs(req);
  if (await rpc("srv_is_admin", { uid: id })) throw new Refus("Le compte administrateur ne peut pas être supprimé ici.");
  const r = await call(`/auth/v1/admin/users/${id}`, "DELETE");
  if (!r.ok) throw new Error(await r.text());
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b = await req.json();
    if (b.action === "register") return reply(await register(b));
    if (b.action === "check_code") {
      await requireCode(b.code);
      return reply({ ok: true });
    }
    if (b.action === "reset_password") return reply(await resetPassword(req, b));
    if (b.action === "remove_member") return reply(await removeMember(req, b));
    if (b.action === "delete_me") return reply(await deleteMe(req));
    return reply({ error: "Action inconnue." });
  } catch (e) {
    if (e instanceof Refus) return reply({ error: e.message });
    console.error(e);
    return reply({ error: "Le serveur a rencontré un problème. Réessayez dans un instant." });
  }
});
