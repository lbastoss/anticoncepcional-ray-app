// Envia o lembrete push se já passou do horário e o comprimido de hoje não foi marcado.
// Roda pelo GitHub Actions a cada 15 min no período da noite (ver .github/workflows/lembrete.yml).
import admin from 'firebase-admin';
import webpush from 'web-push';
import { DEFAULT_SETTINGS, shouldRemind, toMinutes } from '../js/cycle.js';
import { brNow, message } from './lib.js';

const DRY = process.env.DRY_RUN === '1';

async function main() {
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:lucasbastos.corretor@gmail.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
  const db = admin.firestore();
  const { key, min } = brNow(process.env.NOW_ISO ? new Date(process.env.NOW_ISO) : new Date());
  console.log(`Agora (BR): ${key} ${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`);

  const users = await db.collection('users').get();
  for (const doc of users.docs) {
    const data = doc.data();
    const subs = data.pushSubs || [];
    if (!subs.length) continue;
    const s = { ...DEFAULT_SETTINGS, ...data.settings };
    const today = await doc.ref.collection('days').doc(key).get();
    const logs = today.exists ? { [key]: today.data() } : {};
    if (!shouldRemind(s, logs, key, min)) { console.log(`${doc.id}: nada a enviar`); continue; }

    const payload = JSON.stringify(message(s.name, min - toMinutes(s.time)));
    for (const raw of subs) {
      if (DRY) { console.log(`${doc.id}: [dry-run] ${payload}`); continue; }
      try {
        await webpush.sendNotification(JSON.parse(raw), payload, { TTL: 900, urgency: 'high' });
        console.log(`${doc.id}: enviado`);
      } catch (e) {
        console.warn(`${doc.id}: falhou (${e.statusCode})`);
        if (e.statusCode === 404 || e.statusCode === 410) {
          await doc.ref.update({ pushSubs: admin.firestore.FieldValue.arrayRemove(raw) });
        }
      }
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
