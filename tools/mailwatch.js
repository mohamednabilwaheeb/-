// Instant account e-mails: listens to the `mailq` queue and sends each new e-mail within seconds
// (verify / change address / password reset). Runs for ~5.5 hours per GitHub Actions run; the next run is already queued.
const admin = require('firebase-admin');
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FB_SA)) });
const db = admin.firestore(), auth = admin.auth();
const mail = require('./mail.js');
const END = Date.now() + (+process.env.WATCH_MIN || 335) * 6e4;
let busy = false, again = false;
async function run() {
  if (busy) { again = true; return; }
  busy = true;
  try { do { again = false; await mail.queue(db, auth); } while (again); } catch (e) { console.log('queue', e.message); }
  busy = false;
}
db.collection('mailq').where('status', '==', 'new').onSnapshot(s => { if (!s.empty) run(); }, e => { console.log('listen failed', e.message); process.exit(1); });
setInterval(run, 60e3); // safety net if a change notification is missed
setInterval(() => { if (Date.now() > END && !busy) { console.log('watch window over'); process.exit(0); } }, 15e3);
console.log('watching mailq…');
