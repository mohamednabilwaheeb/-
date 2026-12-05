// one-off: find accounts still waiting for an e-mail confirmation (e.g. أيمن), print their state and queue the e-mail again via the project Gmail
const legacy = m => /@dhahiat-sumou\.app$/i.test(m || '');
module.exports = async function (db, auth) {
  const since = Date.now() - 7 * 864e5;
  const users = (await db.collection('users').get()).docs.map(d => ({ id: d.id, ...d.data() }));
  for (const p of users) {
    let u; try { u = await auth.getUser(p.id); } catch (e) { continue; }
    const pend = String(p.emailPending || '').toLowerCase();
    const needChange = !!pend && pend !== String(u.email || '').toLowerCase();
    const needVerify = !legacy(u.email) && !u.emailVerified;
    const named = /أيمن|ايمن|ayman|aiman/i.test(`${p.name} ${p.username} ${u.email} ${pend}`);
    if (!named && !needChange && !needVerify) continue;
    const jobs = (await db.collection('mailq').where('uid', '==', p.id).get()).docs.map(d => d.data()).filter(j => (j.t || 0) > since)
      .map(j => `${j.k}:${j.status}${j.err ? '(' + j.err + ')' : ''}@${new Date(j.t).toISOString().slice(5, 16)}`);
    console.log('DIAG', JSON.stringify({ name: p.name, approved: p.approved, authLegacy: legacy(u.email), verified: u.emailVerified, pending: !!pend, needChange, needVerify, jobs }));
    console.log('DIAG to', pend ? pend.replace(/^(.{3}).*(@.*)$/, '$1***$2') : '');
    if (false && needChange && !legacy(pend)) { await db.collection('mailq').add({ k: 'change', uid: p.id, to: pend, status: 'new', t: Date.now() }); console.log('DIAG queued change for', p.name); }
    else if (false && needVerify && (Date.parse(u.metadata.creationTime) || 0) > Date.now() - 30 * 864e5) { await db.collection('mailq').add({ k: 'verify', uid: p.id, status: 'new', t: Date.now() }); console.log('DIAG queued verify for', p.name); }
  }
};
