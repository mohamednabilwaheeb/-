// Instant push notifications (FCM) for the Android app — arrive even when the app is closed.
//  • a contractor sends today's report      → Taam team (+ admins)
//  • a new account request                  → admins
//  • new Snag List activity (max 1 per author per 15 min) → Taam team, except the author
// Device tokens are saved by the app as rph/pt_<uid>_<hash> {kind:'push', uid, tok, role, cid, t}.
module.exports = function startPush(admin, db) {
  const msg = admin.messaging();
  const once = async key => { try { await db.collection('sys').doc('push_' + key.replace(/[\/\s]/g, '_').slice(0, 300)).create({ t: Date.now() }); return true; } catch (e) { return false; } };
  const coName = async (pfx, cid) => { try { return (await db.doc(pfx + 'companies/' + cid).get()).data().name || 'المقاول'; } catch (e) { return 'المقاول'; } };

  async function recipients(pfx, want) {
    const docs = (await db.collection(pfx + 'rph').where('kind', '==', 'push').get()).docs.map(d => ({ ref: d.ref, ...d.data() }));
    const byTok = {}; for (const d of docs) if (!byTok[d.tok] || (d.t || 0) > (byTok[d.tok].t || 0)) byTok[d.tok] = d; // a device belongs to its latest signed-in user
    const list = Object.values(byTok), admins = new Set((await db.collection('admins').get()).docs.map(d => d.id)), ok = new Set();
    for (const u of new Set(list.map(t => t.uid))) {
      const isA = admins.has(u), p = isA ? {} : ((await db.doc('users/' + u).get()).data() || {});
      if (!isA && (!p.approved || p.disabled)) continue;
      const role = isA ? 'admin' : (p.role || 'team');
      if (want === 'admin' ? isA : role !== 'contractor') ok.add(u);
    }
    return { list: list.filter(t => ok.has(t.uid)), all: docs };
  }
  async function send(pfx, want, title, body, data, exceptUid) {
    const { list, all } = await recipients(pfx, want);
    const tokens = [...new Set(list.filter(t => t.uid !== exceptUid).map(t => t.tok))];
    if (!tokens.length) { console.log('push', title, '→ no devices'); return; }
    const r = await msg.sendEachForMulticast({
      tokens, notification: { title, body },
      data: Object.fromEntries(Object.entries(data || {}).map(([k, v]) => [k, String(v)])),
      android: { priority: 'high', ttl: 6 * 3600e3, notification: { channelId: 'taam_alerts', sound: 'taam_alert', icon: 'ic_stat_notify', color: '#A91A2C', defaultVibrateTimings: true, visibility: 'public', notificationPriority: 'PRIORITY_MAX' } },
    });
    r.responses.forEach((x, i) => {
      const code = (x.error && x.error.code) || '';
      if (!x.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) all.filter(t => t.tok === tokens[i]).forEach(t => t.ref.delete().catch(() => {}));
    });
    console.log('push', title, '→', r.successCount + '/' + tokens.length);
  }
  const t0 = Date.now() - 36e5, safe = f => (...a) => f(...a).catch(e => console.log('push error', e.message));
  for (const pfx of ['', 't_']) {
    db.collection(pfx + 'rep').where('sentAt', '>', t0).onSnapshot(s => s.docChanges().forEach(safe(async ch => {
      const r = ch.doc.data(); if (r.status !== 'sent' || Date.now() - (r.sentAt || 0) > 36e5) return;
      if (!(await once(pfx + 'rep_' + ch.doc.id))) return;
      const vs = Object.values(r.villas || {}), w = vs.reduce((a, e) => a + Object.values(e.items || {}).reduce((b, i) => b + (+i.w || 0), 0), 0);
      await send(pfx, 'team', 'تقرير مقاول — Dhahiat Sumou', `أرسلت ${await coName(pfx, r.cid)} تقرير اليوم: ${vs.length} فيلا – ${w} عامل${r.late ? ' (متأخر ⏰)' : ''}`, { rep: 'day' });
    })), e => console.log('push rep listen', e.message));
    db.collection(pfx + 'act').where('t', '>', t0).onSnapshot(s => s.docChanges().forEach(safe(async ch => {
      if (ch.type !== 'added') return; const a = ch.doc.data(); if (Date.now() - (a.t || 0) > 36e5) return;
      if (!(await once(pfx + 'act_' + a.uid + '_' + Math.floor(a.t / 9e5)))) return;
      await send(pfx, 'team', (a.by || 'الفريق') + ' — Snag List', a.txt || 'تحديث جديد', { code: a.code || '' }, a.uid);
    })), e => console.log('push act listen', e.message));
  }
  db.collection('users').where('approved', '==', false).onSnapshot(s => s.docChanges().forEach(safe(async ch => {
    if (ch.type !== 'added') return; const u = ch.doc.data(); if (u.disabled || u.blockedName || Date.now() - (u.t || 0) > 2 * 864e5) return;
    if (/(^|[^\u0600-\u06FF])عم+ا+ر(?=$|[^\u0600-\u06FF])|(^|[^a-z])a+m+a+r(?=$|[^a-z])/.test(String((u.name || '') + ' ' + (u.username || '')).replace(/[\u064B-\u0652\u0640]/g, '').toLowerCase())) return;
    if (!(await once('user_' + ch.doc.id))) return;
    await send('', 'admin', '👥 طلب حساب جديد', `${u.name || 'مستخدم'} يطلب الانضمام${u.role === 'contractor' ? ' (مقاول)' : ''} — بانتظار الاعتماد.`, { kind: 'users' });
  })), e => console.log('push users listen', e.message));
  console.log('push notifications on');
};
