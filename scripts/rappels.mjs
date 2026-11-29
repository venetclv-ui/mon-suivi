// Envoi des rappels de pesée.
// Lancé par GitHub Actions toutes les 15 minutes (voir .github/workflows/rappels.yml).
// Pour chaque compte qui a activé le rappel : si c'est un des jours choisis, que l'heure est passée,
// que la personne ne s'est pas encore pesée aujourd'hui et qu'aucun rappel n'est
// déjà parti aujourd'hui, on envoie une notification.
//
// Secrets GitHub nécessaires :
//   FIREBASE_SERVICE_ACCOUNT  contenu complet du fichier JSON de compte de service Firebase
//   VAPID_PUBLIC_KEY          clé publique des notifications
//   VAPID_PRIVATE_KEY         clé privée des notifications
// Option : FORCE=1 envoie une notification de test à tous les comptes abonnés, sans condition.

import crypto from 'node:crypto';
import webpush from 'web-push';

const FORCE = process.env.FORCE === '1' || process.env.FORCE === 'true';
const MESSAGES = [
  "Un petit passage sur la balance ? Ça prend 10 secondes.",
  "C'est l'heure de la pesée du jour. Ta courbe t'attend !",
  "Pesée du jour : la régularité fait toute la différence.",
  "Petit rappel tout doux : n'oublie pas ta pesée."
];

/* ---------- Outils de date (fuseau de chaque personne) ---------- */
export function localParts(now, tz) {
  let zone = tz;
  try { new Intl.DateTimeFormat('fr-FR', { timeZone: zone }); } catch { zone = 'Europe/Paris'; }
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const t = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short' }).format(now);
  const day = String(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(wd) + 1); // 1 = lundi … 7 = dimanche
  return { date: d, time: t, day };
}

/* ---------- Décision : envoyer ou non ---------- */
// rem : { enabled, time "HH:MM", days "1,4" (1 = lundi … 7 = dimanche), tz, endpoint, lastSent "YYYY-MM-DD" }
// weights : objet { "YYYY-MM-DD": kg }
export function decide(rem, weights, now, force = false) {
  if (!rem || !rem.enabled || !rem.endpoint || !rem.p256dh || !rem.auth) return { action: 'skip', why: 'inactif' };
  const { date, time, day } = localParts(now, rem.tz || 'Europe/Paris');
  if (force) return { action: 'send', date, test: true };
  if (!/^\d{2}:\d{2}$/.test(rem.time || '')) return { action: 'skip', why: 'heure invalide' };
  const days = (rem.days || '1,2,3,4,5,6,7').split(',');
  if (!days.includes(day)) return { action: 'skip', why: 'pas un jour de rappel' };
  if (time < rem.time) return { action: 'skip', why: 'pas encore l\'heure' };
  if (rem.lastSent === date) return { action: 'skip', why: 'déjà envoyé' };
  if (weights && weights[date] != null) return { action: 'mark', date, why: 'déjà pesé' };
  return { action: 'send', date };
}

/* ---------- Accès à Firestore avec le compte de service ---------- */
function b64url(buf) { return Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); }

async function googleToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const sig = b64url(crypto.sign('RSA-SHA256', Buffer.from(head + '.' + body), sa.private_key));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + body + '.' + sig })
  });
  const j = await r.json();
  if (!r.ok) throw new Error('Connexion Google refusée : ' + JSON.stringify(j));
  return j.access_token;
}

const str = f => (f && typeof f.stringValue === 'string') ? f.stringValue : '';
function readReminder(fields) {
  const m = fields && fields.reminder && fields.reminder.mapValue && fields.reminder.mapValue.fields;
  if (!m) return null;
  return { enabled: !!(m.enabled && m.enabled.booleanValue), time: str(m.time), days: str(m.days), title: str(m.title), body: str(m.body), tz: str(m.tz), endpoint: str(m.endpoint), p256dh: str(m.p256dh), auth: str(m.auth), lastSent: str(m.lastSent) };
}
function readWeights(fields) {
  try { const d = JSON.parse(str(fields && fields.data) || '{}'); return d && typeof d.w === 'object' ? d.w : {}; } catch { return {}; }
}

async function main() {
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
  if (!sa.client_email || !sa.private_key || !sa.project_id) throw new Error('Secret FIREBASE_SERVICE_ACCOUNT manquant ou incomplet.');
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) throw new Error('Secrets VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY manquants.');
  webpush.setVapidDetails('https://github.com/' + (process.env.GITHUB_REPOSITORY || 'mon-suivi'), process.env.VAPID_PUBLIC_KEY.trim(), process.env.VAPID_PRIVATE_KEY.trim());

  const token = await googleToken(sa);
  const base = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents`;
  const H = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const patchReminder = (name, fieldsObj) => {
    const mask = Object.keys(fieldsObj).map(k => 'updateMask.fieldPaths=' + encodeURIComponent('reminder.' + k)).join('&');
    const fields = {}; for (const [k, v] of Object.entries(fieldsObj)) fields[k] = typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) };
    return fetch(`https://firestore.googleapis.com/v1/${name}?${mask}&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { reminder: { mapValue: { fields } } } }) });
  };

  let pageToken = '', total = 0, sent = 0;
  const now = new Date();
  do {
    const r = await fetch(`${base}/users?pageSize=300${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`, { headers: H });
    const j = await r.json();
    if (!r.ok) throw new Error('Lecture Firestore impossible : ' + JSON.stringify(j));
    for (const doc of j.documents || []) {
      total++;
      const rem = readReminder(doc.fields), id = doc.name.split('/').pop().slice(0, 6) + '…';
      const dec = decide(rem, readWeights(doc.fields), now, FORCE);
      if (dec.action === 'skip') { if (rem) console.log(`${id} : rien à faire (${dec.why})`); continue; }
      if (dec.action === 'mark') { await patchReminder(doc.name, { lastSent: dec.date }); console.log(`${id} : déjà pesé aujourd'hui, pas de rappel`); continue; }
      const payload = JSON.stringify({
        title: dec.test ? 'Test réussi 🎉' : (rem.title || 'Pesée du jour ⚖️').slice(0, 60),
        body: dec.test ? 'Les rappels de pesée fonctionnent sur ton iPhone.' : (rem.body || MESSAGES[Math.floor(Math.random() * MESSAGES.length)]).slice(0, 140),
        url: './#pesee'
      });
      try {
        await webpush.sendNotification({ endpoint: rem.endpoint, keys: { p256dh: rem.p256dh, auth: rem.auth } }, payload, { TTL: 6 * 3600, urgency: 'normal' });
        sent++;
        if (!dec.test) await patchReminder(doc.name, { lastSent: dec.date });
        console.log(`${id} : notification envoyée${dec.test ? ' (test)' : ''}`);
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) { await patchReminder(doc.name, { enabled: false }); console.log(`${id} : abonnement expiré, rappel désactivé`); }
        else console.log(`${id} : échec de l'envoi (${e.statusCode || ''} ${e.body || e.message})`);
      }
    }
    pageToken = j.nextPageToken || '';
  } while (pageToken);
  console.log(`Terminé : ${total} compte(s) lus, ${sent} notification(s) envoyée(s).`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(e => { console.error(e.message || e); process.exit(1); });
}
