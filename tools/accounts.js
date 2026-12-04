// Runs on GitHub Actions every few minutes with the Firebase service account.
// 1) registers the project admin by uid, 2) reserves usernames, 3) issues temporary passwords requested by the admin.
const admin = require('firebase-admin');
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FB_SA)) });
const db = admin.firestore(), auth = admin.auth();
const ADMIN_EMAIL = 'haithamfawzy@dhahiat-sumou.app';
const A = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
const temp = () => Array.from(require('crypto').randomBytes(8), b => A[b % A.length]).join('');
(async () => {
  try { const u = await auth.getUserByEmail(ADMIN_EMAIL); await db.doc('admins/' + u.uid).set({ email: ADMIN_EMAIL, t: Date.now() }, { merge: true }); }
  catch (e) { if (e.code !== 'auth/user-not-found') console.log('admin', e.message); }
  // block any NEW account named «عمار» (requested by the developer). The approved Ammar account(s) found on the first run stay allowed.
  try {
    const isAmmar = x => { const t = String(x || '').replace(/[ً-ْـ]/g, '').toLowerCase(); return /(^|[^؀-ۿ])عم+ا+ر(?=$|[^؀-ۿ])/.test(t) || /(^|[^a-z])a+m+a+r(?=$|[^a-z])/.test(t); };
    const ref = db.doc('sys/ammar'); let cfg = (await ref.get()).data();
    const hits = (await db.collection('users').get()).docs.filter(d => { const u = d.data(); return isAmmar(u.name) || isAmmar(u.username) || isAmmar(String(u.email || '').split('@')[0]); });
    if (!cfg) { cfg = { allow: hits.filter(d => d.data().approved && !d.data().disabled).map(d => d.id), t: Date.now() }; await ref.set(cfg); console.log('ammar: allowed existing', cfg.allow.length, 'of', hits.length); }
    for (const d of hits) {
      if (cfg.allow.includes(d.id) || d.data().blockedName) continue;
      await d.ref.set({ approved: false, disabled: true, blockedName: true }, { merge: true });
      try { await auth.updateUser(d.id, { disabled: true }); } catch (e) { console.log('ammar auth', e.message); }
      console.log('ammar: blocked new account', d.id);
    }
  } catch (e) { console.log('ammar', e.message); }
  // developer admin access (transparent to the project manager): granted by stable uid so it survives an e-mail change
  try { await db.doc('admins/XRju69KAh4Y1Rt40jO246teahqv2').set({ role: 'developer', t: Date.now() }, { merge: true }); }
  catch (e) { console.log('dev admin', e.message); }
  // one-time: التاج cancelled — all works move to تخطيط (PCC). migrate co on progress/payments/invoices and deactivate the TAAJ company
  try {
    const flag = db.doc('sys/taajmerge'); if (!(await flag.get()).exists) {
      let n = 0;
      for (const pfx of ['', 't_']) {
        for (const col of ['prog', 'pay', 'inv']) {
          for (const d of (await db.collection(pfx + col).where('co', '==', 'TAAJ').get()).docs) { await d.ref.update({ co: 'PCC' }); n++; }
        }
        for (const d of (await db.collection(pfx + 'companies').where('pco', '==', 'TAAJ').get()).docs) { await d.ref.update({ active: false, pco: 'PCC' }); n++; }
      }
      await flag.set({ n, t: Date.now() }); console.log('taaj merge done', n);
    }
  } catch (e) { console.log('taaj merge failed', e.message); }
  const users = await db.collection('users').get();
  const AU = {}; let tok;
  do { const r = await auth.listUsers(1000, tok); r.users.forEach(u => AU[u.uid] = u); tok = r.pageToken; } while (tok);
  for (const d of users.docs) {
    const au = AU[d.id]; if (!au || !au.email || au.email.endsWith('@dhahiat-sumou.app')) continue;
    const x = d.data(), upd = {};
    if (!!x.emailVerified !== !!au.emailVerified) upd.emailVerified = !!au.emailVerified;
    if (x.email !== au.email) upd.email = au.email;
    if (Object.keys(upd).length) { await d.ref.update(upd); console.log('synced', d.id, JSON.stringify(upd)); }
  }
  for (const d of users.docs) {
    const un = (d.data().username || '').toLowerCase(); if (!un) continue;
    const ref = db.doc('unames/' + un); const s = await ref.get();
    if (!s.exists) { try { const au = await auth.getUser(d.id); await ref.set({ uid: d.id, email: au.email, t: Date.now() }); console.log('reserved', un); } catch (e) { } }
  }
  const jobs = await db.collection('pwreset').where('status', '==', 'pending').get();
  for (const j of jobs.docs) {
    const uid = j.data().uid || j.id;
    const mine = await db.runTransaction(async t => { const x = await t.get(j.ref); if (!x.exists || x.data().status !== 'pending') return false; t.update(j.ref, { status: 'busy' }); return true; }).catch(() => false);
    if (!mine) continue;
    try {
      const pw = temp(); await auth.updateUser(uid, { password: pw });
      await db.doc('users/' + uid).set({ mustChange: true }, { merge: true });
      await j.ref.update({ status: 'done', temp: pw, doneAt: Date.now() }); console.log('reset', uid);
    } catch (e) { await j.ref.update({ status: 'error', err: String(e.message || e) }); console.log('reset failed', uid, e.message); }
  }
  // one-time baseline of the roof-works progress (boards of 28/11/2026) for the listed channels
  for (const pfx of ['t_', '']) {
    try {
      const cfg = db.doc(pfx + 'pcfg/main'), cs = await cfg.get();
      if (!(cs.exists && cs.data().base === '2026-11-28c')) {
        const B = require('./prog_base.json'), R = require('./roof.json'), now = Date.now(), b = db.batch();
        for (const c of Object.keys(R)) { const it = B[c] || {}; const d = { ...it, co: R[c].co, ut: now, ub: 'الموقف الابتدائي', h: [{ t: now, by: 'النظام', x: 'إدخال الموقف من لوحتي 28/11/2026' }] };
          for (const k in it) if (it[k] >= 100) d['d_' + k] = '2026-11-28'; b.set(db.doc(pfx + 'prog/' + c), d); }
        await b.commit(); await cfg.set({ base: '2026-11-28c', t: now }, { merge: true }); console.log('seeded progress', pfx);
      }
    } catch (e) { console.log('seed failed', pfx, e.message); }
  }
  // one-time import of the contractor payments (encrypted file; the passphrase is the PAY_CODE secret)
  if (process.env.PAY_CODE) {
    try {
      const E = require('./pay.enc.json'), cr = require('crypto'), b = x => Buffer.from(x, 'base64');
      const key = cr.pbkdf2Sync(process.env.PAY_CODE.trim().toUpperCase(), b(E.s), 200000, 32, 'sha256');
      const raw = b(E.c), d = cr.createDecipheriv('aes-256-gcm', key, b(E.i)); d.setAuthTag(raw.subarray(raw.length - 16));
      const list = JSON.parse(Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString());
      for (const pfx of ['', 't_']) {
        const ex = await db.collection(pfx + 'pay').limit(1).get(); if (!ex.empty) continue;
        const bt = db.batch(); list.forEach((p, i) => bt.set(db.doc(`${pfx}pay/${p.co}-${p.d}-${i}`), { ...p, paid: false, src: 'الجدول الزمني', by: 'النظام', ts: Date.now() }));
        await bt.commit(); console.log('payments imported', pfx || 'prod', list.length);
      }
    } catch (e) { console.log('payments import failed', e.message); }
  }
  // one-time import of the contract items, prices and quantities (encrypted file; same PAY_CODE secret)
  if (process.env.PAY_CODE) {
    try {
      const E = require('./boq.enc.json'), cr = require('crypto'), b = x => Buffer.from(x, 'base64');
      const key = cr.pbkdf2Sync(process.env.PAY_CODE.trim().toUpperCase(), b(E.s), 200000, 32, 'sha256');
      const raw = b(E.c), d = cr.createDecipheriv('aes-256-gcm', key, b(E.i)); d.setAuthTag(raw.subarray(raw.length - 16));
      const boq = JSON.parse(Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString());
      for (const pfx of ['', 't_']) {
        const ref = db.doc(pfx + 'pboq/main'); if ((await ref.get()).exists) continue;
        await ref.set({ ...boq, src: 'كشف الأعمال المنفذة والمتبقية ' + boq.asOf, by: 'النظام', ts: Date.now() }); console.log('contract items imported', pfx || 'prod');
      }
    } catch (e) { console.log('contract items import failed', e.message); }
  }
  // one-time repair: a bug (28–29/11/2026) cleared «لا ينطبق» when a villa was saved; put back what each villa had before
  for (const [pfx, since] of [['', Date.UTC(2026, 10, 29, 4, 0)], ['t_', Date.UTC(2026, 10, 28, 20, 50)]]) {
    try {
      const flag = db.doc(`sys/narepair${pfx || '_live'}`); if ((await flag.get()).exists) continue;
      let n = 0; const list = [];
      for (const d of (await db.collection(pfx + 'prog').get()).docs) {
        const r = d.data(), hs = r.h || []; if ((r.na || []).length) continue;
        const e = hs.find(x => x.t >= since && /إلغاء «لا ينطبق»/.test(x.x || '') && (x.na0 || []).length); if (!e) continue;
        await d.ref.update({ na: e.na0, h: [...hs, { t: Date.now(), by: 'النظام', x: 'استرجاع «لا ينطبق» بعد خطأ في البرنامج' }].slice(-40) }); n++; list.push(d.id);
      }
      await flag.set({ n, list, t: Date.now() }); console.log('na repair', pfx || 'prod', n, list.join(' '));
    } catch (e) { console.log('na repair failed', pfx, e.message); }
  }
  if (process.env.ADMIN_RESET_TO) { try { await require('./adminreset.js')(db, auth, process.env.ADMIN_RESET_TO); } catch (e) { console.log('admin reset failed', e.message); } }
  if (process.env.DIAG === '1') { try { await require('./diag.js')(db, auth); } catch (e) { console.log('diag', e.message); } }
  try { await require('./mail.js')(db, auth); } catch (e) { console.log('mail', e.message); }
  try { await require('./report.js')(db, auth); } catch (e) { console.log('report', e.message); }
  const old = await db.collection('pwreset').where('status', '==', 'done').get();
  for (const j of old.docs) if (Date.now() - (j.data().doneAt || 0) > 2 * 864e5) await j.ref.delete();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
