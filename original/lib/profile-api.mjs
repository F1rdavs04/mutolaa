const fields = "id, first_name AS firstName, last_name AS lastName, created_at AS createdAt, revision";
const perPage = 25;
const noCache = { "Cache-Control": "private, no-store", "Vary": "Cookie, X-Mutolaa-Profile, X-Mutolaa-Manage", "X-Content-Type-Options": "nosniff" };

export function json(value, status = 200) {
  return Response.json(value, { status, headers: noCache });
}
export function error(status, message, field) {
  return json({ message, ...(field ? { field } : {}) }, status);
}
function access(request, env) {
  const id = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  const configured = env.MUTOLAA_ADMIN_EMAIL?.trim().toLowerCase();
  const signedIn = Boolean(id && email);
  return { signedIn, isAdmin: Boolean(signedIn && configured && email === configured) };
}
function adminOnly(request, env) {
  const user = access(request, env);
  if (!user.signedIn) return error(401, "Admin paneliga ChatGPT hisobingiz orqali kiring.");
  if (!user.isAdmin) return error(403, "Admin panelini faqat sayt egasi ochishi mumkin.");
}
// With Google sign-in the server supplies env.GOOGLE_SESSION and the browser's own key is ignored.
// The "google:" prefix keeps these profiles out of reach of any key a browser could send.
async function profileHash(request, env) {
  if (env.GOOGLE_SESSION) return env.GOOGLE_SESSION.account ? "google:" + env.GOOGLE_SESSION.account : null;
  return keyHash(request.headers.get("X-Mutolaa-Profile") || "");
}
async function keyHash(key) {
  if (!/^[a-f0-9]{64}$/.test(key)) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("mutolaa-profile-v1/" + key));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
}
function normalizedName(value) {
  if (typeof value !== "string" || /[\p{Cc}\p{Cf}]/u.test(value)) return "";
  const name = value.normalize("NFC").trim().replace(/\s+/gu, " ");
  if (Array.from(name).length > 64 || !/\p{L}/u.test(name)) return "";
  return /^[\p{L}\p{M} ʻʼ‘’'’.\x60‐‑-]+$/u.test(name) ? name : "";
}
function searchKey(value) {
  return value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").replace(/[ʻʼ‘’'\x60]/gu, "").replace(/[‐‑-]/gu, " ").replace(/\s+/gu, " ").trim();
}
export async function readJsonBody(request, maxBytes, emptyMessage, invalidMessage) {
  const origin = request.headers.get("origin");
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site") {
    return { failure: error(403, "Bu o‘zgarishni sayt ichidan bajaring.") };
  }
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") || "")) {
    return { failure: error(415, "JSON ma’lumot kutilmoqda.") };
  }
  if (+request.headers.get("content-length") > maxBytes) return { failure: error(413, "Ma’lumot juda uzun.") };
  const reader = request.body?.getReader();
  if (!reader) return { failure: error(400, emptyMessage) };
  let text = "", size = 0;
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maxBytes) { await reader.cancel(); return { failure: error(413, "Ma’lumot juda uzun.") }; }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return { body: JSON.parse(text + decoder.decode()) };
  } catch {
    return { failure: error(400, invalidMessage) };
  }
}
async function editBody(request) {
  const result = await readJsonBody(request, 4096, "Ism va familiyani kiriting.", "Ism va familiyani tekshiring.");
  if (result.failure) return result;
  const body = result.body;
  const first = normalizedName(body?.firstName), last = normalizedName(body?.lastName);
  if (!first) return { failure: error(422, "Ismingizni harflar bilan kiriting (64 belgigacha).", "firstName") };
  if (!last) return { failure: error(422, "Familiyangizni harflar bilan kiriting (64 belgigacha).", "lastName") };
  if (!Number.isSafeInteger(body.revision) || body.revision < 0) return { failure: error(400, "Profilni qayta oching.") };
  return { first, last, key: searchKey(first + " " + last), revision: body.revision, id: body.id };
}
const unavailable = () => error(503, "Ma’lumotlar bazasiga ulanib bo‘lmadi. Qayta urinib ko‘ring.");

export async function requestLearner(request, env) {
  const key = await profileHash(request, env);
  return key ? env.DB.prepare("SELECT " + fields + " FROM learners WHERE device_hash = ?").bind(key).first() : null;
}
export async function resourceAccess(request, env) {
  const target=request.headers.get('X-Mutolaa-Manage');
  let learner;
  if(target!==null){
    const denied=adminOnly(request,env);if(denied)return {failure:denied};
    if(!/^[1-9]\d{0,14}$/.test(target))return {failure:error(400,'Profil raqami xato.')};
    learner=await env.DB.prepare("SELECT "+fields+" FROM learners WHERE id = ?").bind(Number(target)).first();
    if(!learner)return {failure:error(404,'Tanlangan profil topilmadi.')};
  }else learner=await requestLearner(request,env);
  if(!learner)return {failure:error(401,'Profilingizga kiring.')};
  const expected=request.headers.get('X-Mutolaa-Expected-Profile');
  if(expected!==null&&String(learner.id)!==expected)return {failure:error(409,'Profil o‘zgardi. Sahifani qayta oching.')};
  return {learner};
}
export async function myProfile(request, env) {
  try {
    if(request.headers.has('X-Mutolaa-Manage')){
      const {learner,failure}=await resourceAccess(request,env);
      return failure||json({...access(request,env),profile:learner,managing:true});
    }
    const google = env.GOOGLE_SESSION && { signedIn: Boolean(env.GOOGLE_SESSION.account), firstName: env.GOOGLE_SESSION.firstName || "", lastName: env.GOOGLE_SESSION.lastName || "" };
    return json({ ...access(request, env), ...(google ? { google } : {}), profile: await requestLearner(request, env) });
  } catch { return unavailable(); }
}
export async function editProfile(request, env, ownerEdit = false) {
  if(!ownerEdit&&request.headers.has('X-Mutolaa-Manage'))return error(403,'Profil nomini admin ro‘yxatidan tahrirlang.');
  if (ownerEdit) { const denied = adminOnly(request, env); if (denied) return denied; }
  const device = ownerEdit ? null : await profileHash(request, env);
  if (!ownerEdit && !device) return error(401, "Profilni qayta oching.");
  const data = await editBody(request);
  if (data.failure) return data.failure;
  if (ownerEdit && !(Number.isSafeInteger(data.id) && data.id > 0 && data.revision > 0)) return error(400, "O‘quvchini ro‘yxatdan tanlang.");
  const condition = ownerEdit ? "id = ?" : "device_hash = ?";
  const target = ownerEdit ? data.id : device;
  try {
    let mutation;
    if (data.revision === 0) {
      mutation = env.DB.prepare("INSERT INTO learners (device_hash, first_name, last_name, search_name, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(device_hash) DO NOTHING")
        .bind(device, data.first, data.last, data.key, Date.now());
    } else {
      mutation = env.DB.prepare("UPDATE learners SET first_name = ?, last_name = ?, search_name = ?, revision = revision + 1 WHERE " + condition + " AND revision = ?")
        .bind(data.first, data.last, data.key, target, data.revision);
    }
    const query = env.DB.prepare("SELECT " + fields + " FROM learners WHERE " + condition).bind(target);
    const [, selected] = await env.DB.batch([mutation, query]);
    const profile = selected.results[0];
    if (!profile) return error(404, "Profil topilmadi.");
    if (profile.firstName !== data.first || profile.lastName !== data.last) {
      return json({ message: "Ism yoki familiya boshqa oynada o‘zgargan. Yangilangan ma’lumotni tekshiring.", profile }, 409);
    }
    return json({ profile });
  } catch { return unavailable(); }
}
// Moves a profile made before Google sign-in, with all its work, to the signed-in Google account.
export async function linkProfile(request, env) {
  const account = env.GOOGLE_SESSION ? await profileHash(request, env) : null;
  if (!account) return error(401, "Google hisobingiz bilan kiring.");
  const input = await readJsonBody(request, 1024, "Profilni tanlang.", "Profilni qayta tanlang.");
  if (input.failure) return input.failure;
  const previous = typeof input.body?.key === "string" ? await keyHash(input.body.key) : null;
  if (!previous) return error(400, "Profilni qayta tanlang.");
  try {
    const [, selected] = await env.DB.batch([
      env.DB.prepare("UPDATE learners SET device_hash = ? WHERE device_hash = ? AND NOT EXISTS (SELECT 1 FROM learners WHERE device_hash = ?)").bind(account, previous, account),
      env.DB.prepare("SELECT " + fields + " FROM learners WHERE device_hash = ?").bind(account)]);
    const profile = selected.results[0];
    return profile ? json({ profile }) : error(404, "Bu profil topilmadi yoki boshqa Google hisobiga bog‘langan.");
  } catch { return unavailable(); }
}
export async function deleteLearner(request, env) {
  const denied = adminOnly(request, env);
  if (denied) return denied;
  const origin = request.headers.get('origin');
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get('sec-fetch-site') === 'cross-site') return error(403, 'Bu o‘zgarishni sayt ichidan bajaring.');
  const id = Number(new URL(request.url).searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id <= 0) return error(400, 'Profil raqami xato.');
  try {
    if (!await env.DB.prepare('SELECT id FROM learners WHERE id = ?').bind(id).first()) return error(404, 'Profil topilmadi.');
    const tables = ['writing_entries', 'writing_editions', 'study_records', 'speaking_recordings'];
    await env.DB.batch([...tables.map(t => env.DB.prepare('DELETE FROM ' + t + ' WHERE learner_id = ?').bind(id)),
      env.DB.prepare('DELETE FROM learners WHERE id = ?').bind(id)]);
    await env.BUCKET.deletePrefix('profiles/' + id + '/');
    return json({ deleted: id });
  } catch { return unavailable(); }
}
// The latest exercises of each listed learner: tests, essays and spoken answers.
async function recentActivity(env, ids) {
  const found = new Map(ids.map(id => [id, []]));
  if (!ids.length) return found;
  const owners = "learner_id IN (" + ids.map(() => "?").join(",") + ")";
  const newest = (columns, source) => env.DB.prepare("SELECT * FROM (SELECT learner_id AS learner, " + columns + ", row_number() OVER (PARTITION BY learner_id ORDER BY at DESC) AS place FROM (" + source + ")) WHERE place <= 3").bind(...ids);
  const results = await env.DB.batch([
    newest("kind, title, done, answered, total, at",
      `SELECT learner_id, coalesce(json_extract(value,'$.subject'),'reading') AS kind, json_extract(value,'$.name') AS title, json_extract(value,'$.finished') IS NOT NULL AS done,
        (SELECT count(*) FROM json_each(study_records.value,'$.answers') AS answer WHERE trim(answer.value) <> '') AS answered, json_extract(value,'$.count') AS total,
        coalesce(json_extract(value,'$.finished'),json_extract(value,'$.since'),json_extract(value,'$.started')) AS at
      FROM study_records WHERE collection='study' AND substr(resource_key,1,18)='mutolaa.studio.v1.' AND json_valid(value) AND ` + owners),
    newest("kind, title, words, at", "SELECT learner_id, 'writing' AS kind, 'Task ' || task || CASE WHEN trim(title) <> '' THEN ' · ' || title ELSE '' END AS title, words, updated_at AS at FROM writing_entries WHERE revision > 0 AND " + owners),
    newest("kind, question, at", "SELECT learner_id, 'speaking' AS kind, question, created_at AS at FROM speaking_recordings WHERE active = 1 AND " + owners),
  ]);
  for (const { learner, place, question, ...item } of results.flatMap(r => r.results)) {
    if (question) item.title = question.startsWith("su") ? "SpeakUp · " + Number(question.slice(2).split("-")[0]) + "-mavzu" : Number(question.slice(1).split("-")[0]) + "-kun";
    found.get(learner).push(item);
  }
  for (const list of found.values()) list.sort((a, b) => b.at - a.at).splice(3);
  return found;
}
export async function listLearners(request, env) {
  const denied = adminOnly(request, env);
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const query = searchKey((params.get("q") || "").slice(0,160));
  const rawBefore = params.get("before");
  const before = rawBefore === null ? null : Number(rawBefore);
  if (before !== null && (!Number.isSafeInteger(before) || before <= 0)) return error(400, "Sahifa raqami xato.");
  const terms = [...new Set(query.split(" ").filter(Boolean))].slice(0,12);
  const clauses = terms.map(() => "instr(search_name, ?) > 0");
  const where = xs => xs.length ? " WHERE " + xs.join(" AND ") : "";
  const bind = (sql, args) => { const statement = env.DB.prepare(sql); return args.length ? statement.bind(...args) : statement; };
  try {
    const count = bind("SELECT count(*) AS total FROM learners" + where(clauses), terms);
    const conditions = before === null ? clauses : [...clauses, "id < ?"];
    const values = before === null ? terms : [...terms, before];
    const page = bind("SELECT " + fields + " FROM learners" + where(conditions) + " ORDER BY id DESC LIMIT ?", [...values, perPage + 1]);
    const [aggregate, result] = await env.DB.batch([count, page]);
    const rows = result.results.slice(0, perPage);
    const activity = await recentActivity(env, rows.map(r => r.id));
    return json({ rows: rows.map(r => ({ ...r, activity: activity.get(r.id) })), total: aggregate.results[0].total, next: result.results.length > perPage ? rows.at(-1).id : null });
  } catch { return unavailable(); }
}
