// Instant account e-mails: listens to the `mailq` queue and sends each new e-mail within seconds
// (verify / change address / password reset). Runs for ~5.5 hours per GitHub Actions run; the next run is already queued.
const admin = require('firebase-admin');
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FB_SA)) });
const db = admin.firestore(), auth = admin.auth();
const mail = require('./mail.js');
try { require('./push.js')(admin, db); } catch (e) { console.log('push init', e.message); }
const END = Date.now() + (+process.env.WATCH_MIN || 335) * 6e4;
let busy = false, again = false;
async function run() {
  if (busy) { again = true; return; }
  busy = true;
  try { do { again = false; await mail.queue(db, auth); } while (again); } catch (e) { console.log('queue', e.message); }
  busy = false;
}
db.collection('mailq').where('status', '==', 'new').onSnapshot(s => { if (!s.empty) run(); }, e => { console.log('listen failed', e.message); process.exit(1); });
// temporary passwords requested by the admin (🔑 in «إدارة المستخدمين»): done within seconds; the password is shown only in the admin's panel
const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const temp = () => Array.from(require('crypto').randomBytes(8), b => A[b % A.length]).join('');
let pwBusy = false;
async function pwJobs() {
  if (pwBusy) return; pwBusy = true;
  try {
    for (const j of (await db.collection('pwreset').where('status', '==', 'pending').get()).docs) {
      const ok = await db.runTransaction(async t => { const x = await t.get(j.ref); if (!x.exists || x.data().status !== 'pending') return false; t.update(j.ref, { status: 'busy' }); return true; }).catch(() => false);
      if (!ok) continue; const uid = j.data().uid || j.id;
      try { const pw = temp(); await auth.updateUser(uid, { password: pw }); await db.doc('users/' + uid).set({ mustChange: true }, { merge: true });
        await j.ref.update({ status: 'done', temp: pw, doneAt: Date.now() }); console.log('temporary password issued', uid); }
      catch (e) { await j.ref.update({ status: 'error', err: String(e.message || e) }); console.log('temporary password failed', uid, e.message); }
    }
  } catch (e) { console.log('pw jobs', e.message); }
  pwBusy = false;
}
db.collection('pwreset').where('status', '==', 'pending').onSnapshot(s => { if (!s.empty) pwJobs(); }, e => console.log('pw listen failed', e.message));
setInterval(() => { run(); pwJobs(); }, 60e3); // safety net if a change notification is missed
setInterval(() => { if (Date.now() > END && !busy) { console.log('watch window over'); process.exit(0); } }, 15e3);
console.log('watching mailq…');
