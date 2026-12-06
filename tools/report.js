// Roof-works progress reports (الموقف التنفيذي), sent from the project Gmail:
//  - weekly report to the admin: every Thursday from 12:00 Makkah time (summary + PDF of the coloured plan and the villa table)
//  - monthly report per contractor: on the 1st from 09:00 (to the contractor's verified e-mails on the live channel; to the admin on the test channel)
// The PDF is printed with the Chrome installed on the GitHub runner.
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const FROM_USER = 'dhahiatsumoumakkahtaam@gmail.com', FROM_NAME = 'Dhahiat Sumou Makkah TAAM', ADMIN_EMAIL = 'haithamfawzy@dhahiat-sumou.app';
const legacy = m => /@dhahiat-sumou\.app$/i.test(m || '');
// channels that get the reports: '-' = the live app, 't_' = the test copy (REPORT_PFX='-,t_' for both).
const PFX = (process.env.REPORT_PFX || '-').split(',').map(s => s.trim() === '-' ? '' : s.trim());

const PIT = { remp: 'إزالة اللياسة القديمة', remw: 'إزالة طبقات العزل القديمة', prep: 'تحضير السطح للياسة', elec: 'التمديدات الكهربائية', mech: 'التمديدات الميكانيكية', plas: 'اللياسة', slope: 'عمل الميول', foam: 'الخرسانة الرغوية', wp: 'العزل المائي', flood: 'اختبار الغمر بالماء', th: 'العزل الحراري', fin: 'التشطيب النهائي' };
// old labels still appear in earlier history entries
const PIT_OLD = { remw: 'إزالة العزل القديم', prep: 'تجهيزات اللياسة', elec: 'أعمال الكهرباء', mech: 'أعمال الميكانيكا', slope: 'الميول', foam: 'الرغوية', flood: 'اختبار الغمر' };
const PITR = { ...Object.fromEntries(Object.entries(PIT_OLD).map(([k, v]) => [v, k])), ...Object.fromEntries(Object.entries(PIT).map(([k, v]) => [v, k])) };
const PSTG = [{ k: 's1', t: 'أعمال الإزالة', it: ['remw', 'remp'] }, { k: 's2', t: 'التمديدات والتجهيز', it: ['prep', 'elec', 'mech'], g: ['prep'] }, { k: 's3', t: 'اللياسة', it: ['plas'] },
  { k: 's4', t: 'الخرسانة الرغوية والميول', it: ['slope', 'foam'] }, { k: 's5', t: 'العزل المائي والحراري', it: ['wp', 'flood', 'th'] }, { k: 's6', t: 'التشطيب النهائي', it: ['fin'] }];
const PKEYS = PSTG.flatMap(s => s.it), DEFW = { s1: 10, s2: 10, s3: 15, s4: 20, s5: 25, s6: 20 };
const PCO = { PCC: 'شركة تخطيط للمقاولات والتطوير العقاري' }, PCOS = { PCC: 'تخطيط (PCC)' };
const GRPB = new Set(require('./grpb.json')); const grp = c => GRPB.has(c) ? 'PCCB' : 'PCC';
const GSC = { PCCB: ['#eef1f5', '#e0ecfa', '#bcd8f2', '#8bbde8', '#559bd6', '#2e7ac0', '#1a5aa0', '#0d4e8f'], PCC: ['#eef1f5', '#e3e9f5', '#c3d0ea', '#94aad6', '#5f7fbd', '#3557a0', '#1a3b80', '#022366'], '': ['#eef1f5', '#e0f2e9', '#c4e8d3', '#9fd8b5', '#72c493', '#43a970', '#23874f', '#14532d'] };
const GST = [0, 0.01, 17, 34, 50, 67, 84, 99.95];
const pctColor = (p, co) => { const g = GSC[co] || GSC['']; let c = g[0]; GST.forEach((t, i) => { if (p >= t) c = g[i]; }); return c; };
const pctInk = p => p >= 67 ? '#ffffff' : '#1f2937';
const BASE_D = '2026-11-28';
const pad = n => String(n).padStart(2, '0');
const ds = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const pD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const addD = (s, n) => { const d = pD(s); d.setUTCDate(d.getUTCDate() + n); return ds(d); };
const dN = s => Math.round(pD(s).getTime() / 864e5);
const DAYN = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const dayL = s => { const d = pD(s); return `${DAYN[d.getUTCDay()]} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
const MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const r1 = x => Math.round(x * 10) / 10;
const vno = c => c.split('-').pop();
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));

function model(prog, cfg, ROOF, SCHED) {
  const W = { ...DEFW, ...((cfg && cfg.w) || {}) };
  const naOf = r => (r && r.na) || [], iv = (r, k) => +((r || {})[k]) || 0;
  const sPct = (r, s) => { const g = (s.g || s.it).filter(k => !naOf(r).includes(k)); if (!g.length) return 100; return g.reduce((a, k) => a + iv(r, k), 0) / g.length; };
  const vPct = r => { let S = 0, T = 0; for (const s of PSTG) { const w = +W[s.k] || 0; T += w; S += w * sPct(r, s); } return T ? S / T : 0; };
  const vStage = r => { for (let i = 0; i < PSTG.length; i++) if (sPct(r, PSTG[i]) < 99.95) return i; return PSTG.length; };
  const vFlag = r => 0;
  const vWin = (c, i) => { if (!SCHED) return null; const z = SCHED.villa[c]; if (!z) return null; const acts = SCHED.zones[z]; const a = acts.find(x => x[1].includes(i)); if (a) return [a[2], a[3]];
    if (i === 1) { const n = acts.find(x => x[1].includes(2)); if (n) return [n[2], n[3]]; }
    const first = Math.min(...acts.flatMap(x => x[1])); if (i < first) return [SCHED.data, SCHED.data]; return null; };
  const vPlan = (c, day) => { if (!SCHED || !SCHED.villa[c]) return 100; const t = dN(day); let S = 0, T = 0;
    PSTG.forEach((s, i) => { const w = +W[s.k] || 0; T += w; const win = vWin(c, i); if (!win) { S += w; return; } const a = dN(win[0]), b = dN(win[1]); S += w * Math.max(0, Math.min(1, (t - a + 1) / (b - a + 1))); }); return T ? S / T * 100 : 0; };
  const vLate = (c, r, day) => { const k = vStage(r); if (k >= PSTG.length) return 0; const w = vWin(c, k); if (!w) return 0; const n = dN(day) - dN(w[1]); return n > 0 ? n : 0; };
  const at = day => { const end = pD(day).getTime() - 3 * 36e5 + 864e5, out = {}; // end of that day in Makkah time
    for (const [c, r] of Object.entries(prog)) { const rec = { ...r }, hs = r.h || [];
      for (let i = hs.length - 1; i >= 0; i--) { const e = hs[i]; if (e.t < end) break; if (/^إدخال الموقف/.test(e.x || '')) { PKEYS.forEach(k => { rec[k] = 0; delete rec['d_' + k]; }); break; }
        if (e.c) { for (const [k, a] of Object.entries(e.c)) { rec[k] = a[0]; if (a[0] < 100) delete rec['d_' + k]; } if (e.na0) rec.na = e.na0; }
        else String(e.x || '').split(' · ').forEach(p => { const m = p.match(/^(.+) (\d+)% ← (\d+)%$/); if (m && PITR[m[1]]) { const k = PITR[m[1]]; rec[k] = +m[2]; if (+m[2] < 100) delete rec['d_' + k]; } }); }
      out[c] = rec; } return out; };
  const stDone = (r, i) => { const s = PSTG[i]; const g = (s.g || s.it).filter(k => !naOf(r).includes(k)); if (!g.length || sPct(r, s) < 99.95) return ''; let m = ''; for (const k of g) { const d = r['d_' + k] || ''; if (d > m) m = d; } return m; };
  const aggr = (P, day, F) => { const cs = Object.keys(ROOF).filter(c => !F || F(c)); const o = { n: cs.length, cs, pct: 0, done: 0, flags: 0, late: 0, pl: 0, cnt: Array(PSTG.length + 1).fill(0) };
    for (const c of cs) { const r = P[c] || {}; o.pct += vPct(r); const k = vStage(r); o.cnt[k]++; if (k >= PSTG.length) o.done++; if (vFlag(r)) o.flags++; if (vLate(c, r, day)) o.late++; o.pl += vPlan(c, day); }
    if (cs.length) { o.pct /= cs.length; o.pl /= cs.length; } return o; };
  return { vPct, vStage, vFlag, vLate, vWin, at, stDone, aggr, sPct };
}

/* ---------- HTML → PDF ---------- */
// same villa frame as the app: text turned with the villa and kept inside it
function vFrame(poly){const Q=poly.map(p=>[p[0],-p[1]]);let best=null;
  for(let i=0;i<Q.length;i++){const a=Q[i],b=Q[(i+1)%Q.length],dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);if(L<1e-6)continue;const ux=dx/L,uy=dy/L;let u0=1e9,u1=-1e9,v0=1e9,v1=-1e9;
    for(const q of Q){const u=q[0]*ux+q[1]*uy,v=-q[0]*uy+q[1]*ux;if(u<u0)u0=u;if(u>u1)u1=u;if(v<v0)v0=v;if(v>v1)v1=v}const ar=(u1-u0)*(v1-v0);if(!best||ar<best.ar-1e-9)best={ar,ux,uy,u0,u1,v0,v1}}
  const {ux,uy,u0,u1,v0,v1}=best,cu=(u0+u1)/2,cv=(v0+v1)/2;let w=u1-u0,h=v1-v0,a=Math.atan2(uy,ux)*180/Math.PI;a=((a%180)+180)%180;if(a>90)a-=180;
  if(Math.abs(a)>45){[w,h]=[h,w];a=a>0?a-90:a+90}const F={cx:cu*ux-cv*uy,cy:cu*uy+cv*ux,a,w,h};
  // an irregular villa (corner plots): use the largest rectangle that fits wholly inside it
  let ar=0;for(let i=0;i<Q.length;i++){const p1=Q[i],p2=Q[(i+1)%Q.length];ar+=p1[0]*p2[1]-p2[0]*p1[1]}ar=Math.abs(ar)/2;if(ar/(w*h)>0.9)return F;
  const pip=(x,y)=>{let c=false;for(let i=0,j=Q.length-1;i<Q.length;j=i++){const [xi,yi]=Q[i],[xj,yj]=Q[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c};
  const fits=(cx,cy,an,ww,hh)=>{const c=Math.cos(an*Math.PI/180),sn=Math.sin(an*Math.PI/180);for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1],[0,-1],[0,1],[-1,0],[1,0],[-.5,-1],[.5,-1],[-.5,1],[.5,1]]){const x=cx+u*ww/2*c-v*hh/2*sn,y=cy+u*ww/2*sn+v*hh/2*c;if(!pip(x,y))return false}return true};
  const xs=Q.map(q=>q[0]),ys=Q.map(q=>q[1]),X0=Math.min(...xs),X1=Math.max(...xs),Y0=Math.min(...ys),Y1=Math.max(...ys);let best2=null;
  for(const an of [...new Set([+a.toFixed(1),0])])for(let gi=1;gi<8;gi++)for(let gj=1;gj<8;gj++){const cx=X0+(X1-X0)*gi/8,cy=Y0+(Y1-Y0)*gj/8;if(!pip(cx,cy))continue;
    for(const r of [2.2,1.6,1.2,0.9]){let lo=0,hi=Math.max(X1-X0,Y1-Y0);for(let k=0;k<14;k++){const m=(lo+hi)/2;if(fits(cx,cy,an,m*r,m))lo=m;else hi=m}const A=lo*lo*r;if(!best2||A>best2.A)best2={A,cx,cy,a:an,w:lo*r,h:lo}}}
  return best2&&best2.A>0?{cx:best2.cx,cy:best2.cy,a:best2.a,w:best2.w,h:best2.h}:F}

function planSvg(PLAN, ROOF, P, M, co) {
  const xs = [], ys = []; const vis = Object.values(PLAN.villas).filter(v => !co || (ROOF[v.code] && ROOF[v.code].co === co));
  (co ? vis.flatMap(v => v.poly) : PLAN.segs.flatMap(s => [[s[0], s[1]], [s[2], s[3]]])).forEach(p => { xs.push(p[0]); ys.push(-p[1]); });
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, pd = Math.max(w, h) * 0.02;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - pd} ${y0 - pd} ${w + 2 * pd} ${h + 2 * pd}" style="width:100%;height:100%"><g stroke="#d5dbe3" stroke-width="0.35" fill="none">`;
  s += PLAN.segs.map(g => `<line x1="${g[0]}" y1="${-g[1]}" x2="${g[2]}" y2="${-g[3]}"/>`).join('') + '</g>';
  s += '<defs>' + Object.entries(PLAN.villas).map(([n, v]) => `<clipPath id="c${n}"><polygon points="${v.poly.map(q => q[0] + ',' + (-q[1])).join(' ')}"/></clipPath>`).join('') + '</defs>';
  for (const [n, v] of Object.entries(PLAN.villas)) { const c = v.code, R = ROOF[c]; if (co && (!R || R.co !== co)) continue; const r = P[c] || {}; const p = R ? M.vPct(r) : 0;
    const F = vFrame(v.poly), W = F.w, H = F.h; const fs = Math.min(5, W / 2.2, H * (R ? 0.42 : 0.6)), fp = Math.min(H * 0.3, fs * 0.66), g = fs * 0.12, top = -(fs + (R ? fp + g : 0)) / 2; const ink = R ? pctInk(p) : '#c5cbd3';
    s += `<polygon points="${v.poly.map(q => q[0] + ',' + (-q[1])).join(' ')}" fill="${R ? pctColor(p, grp(c)) : '#f5f6f8'}" stroke="#fff" stroke-width="0.8"/>`;
    s += `<g clip-path="url(#c${n})"><g transform="translate(${F.cx.toFixed(3)},${F.cy.toFixed(3)}) rotate(${F.a.toFixed(2)})">`;
    s += `<text x="0" y="${(top + fs / 2).toFixed(3)}" text-anchor="middle" dominant-baseline="central" font-size="${fs.toFixed(3)}" font-weight="700" fill="${ink}" font-family="Cairo,Arial" direction="ltr">${n}</text>`;
    if (R) s += `<text x="0" y="${(top + fs + g + fp / 2).toFixed(3)}" text-anchor="middle" dominant-baseline="central" font-size="${fp.toFixed(3)}" font-weight="700" fill="${ink}" font-family="Cairo,Arial" direction="ltr">${Math.round(p)}%</text>`;
    if (R && M.vFlag(r)) s += `<circle cx="${(W / 2 - fs * 0.35).toFixed(3)}" cy="${(-H / 2 + fs * 0.35).toFixed(3)}" r="${(fs * 0.2).toFixed(3)}" fill="#dc2626"/>`;
    s += '</g></g>';
  }
  return s + '</svg>';
}
function page(logo, title, sub, body, accent) {
  return `<section class="pg"><header><img src="${logo}"><div><h1>${title}</h1><p>${sub}</p></div></header><div class="bar" style="background:${accent || '#a91a2c'}"></div>${body}<footer>Dhahiat Sumou Makkah TAAM — شركة تام للإنشاء والتعمير</footer></section>`;
}
function htmlDoc(pages) {
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&display=block">
<style>@page{size:A4 landscape;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Cairo,Arial,sans-serif;color:#1f2937}
.pg{width:297mm;height:210mm;padding:9mm 11mm 8mm;position:relative;page-break-after:always;overflow:hidden;display:flex;flex-direction:column}
header{display:flex;flex-direction:row-reverse;justify-content:space-between;align-items:center}header img{height:17mm}h1{margin:0;font-size:19pt;color:#13294b}header p{margin:0;color:#6b7280;font-size:10.5pt}
.bar{height:2mm;margin:2mm 0 4mm}footer{position:absolute;bottom:4mm;right:11mm;color:#9ca3af;font-size:8pt}
.k{display:flex;gap:3mm;margin-bottom:4mm}.k div{flex:1;background:#f3f5f8;border-radius:3mm;padding:2mm;text-align:center}.k small{display:block;color:#6b7280;font-size:9pt}.k b{font-size:17pt;color:#13294b}
table{width:100%;border-collapse:collapse;font-size:9.5pt}th{background:#13294b;color:#fff;padding:1.4mm}td{border:1px solid #d1d8e2;padding:1.1mm;text-align:center}td.l{text-align:right}
.note{background:#dff3ea;color:#14532d;border-radius:2mm;padding:2mm 3mm;margin:3mm 0;font-weight:600}.map{flex:1;min-height:0}
.two{display:flex;gap:5mm}.two>div{flex:1}h2{font-size:12pt;color:#13294b;margin:3mm 0 1.5mm}.late{color:#ea580c;font-weight:700}</style></head><body>${pages.join('')}</body></html>`;
}
function toPdf(html, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rep-')), f = path.join(dir, name + '.html'), out = path.join(dir, name + '.pdf');
  fs.writeFileSync(f, html);
  for (const bin of [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium-browser', 'chromium'].filter(Boolean)) {
    try { execFileSync(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=15000', `--print-to-pdf=${out}`, 'file://' + f], { stdio: 'ignore', timeout: 90000 });
      if (fs.existsSync(out) && fs.statSync(out).size > 1000) return fs.readFileSync(out); } catch (e) { }
  }
  console.log('report: no chrome — e-mail sent without PDF'); return null;
}

module.exports = async function (db, auth) {
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  const now = new Date(Date.now() + 3 * 36e5), today = ds(now), H = now.getUTCHours();
  const wk = (() => { const d = new Date(now); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7)); return ds(d); })(); // week starts Saturday
  const fW = process.env.FORCE_WEEKLY === '1', fM = process.env.FORCE_MONTHLY === '1';
  const ROOF = require('./roof.json'), PLAN = require('./plan.json'); let SCHED = null; try { SCHED = require('./sched.json'); } catch (e) { }
  const logoB = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'logo.png')).toString('base64');
  const marks = {}; for (const k of Object.keys(PCO)) { try { marks[k] = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, `coM_${k}.png`)).toString('base64'); } catch (e) { } }
  let tx = null;
  const mailer = () => { if (tx || !pass) return tx; const nm = require('nodemailer'); tx = nm.createTransport({ service: 'gmail', auth: { user: FROM_USER, pass } }); return tx; };
  const adminTo = async () => { let to = '';
    try { const au = await auth.getUserByEmail(ADMIN_EMAIL); const ud = (await db.doc('users/' + au.uid).get()).data() || {};
      if (ud.email && !legacy(ud.email)) { const a2 = await auth.getUserByEmail(ud.email).catch(() => null); if (a2 && a2.emailVerified) to = ud.email; } } catch (e) { }
    if (!to) { const ad = await db.collection('admins').get(); for (const a of ad.docs) { try { const u = await auth.getUser(a.id); if (u.email && !legacy(u.email) && u.emailVerified) { to = u.email; break; } } catch (e) { } } }
    return to; };
  const shell = (title, body) => `<!doctype html><html dir="rtl" lang="ar"><body style="margin:0;background:#f3f4f6;font-family:Tahoma,Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 0"><tr><td align="center"><table width="620" cellpadding="0" cellspacing="0" style="max-width:620px;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #e5e7eb">
<tr><td style="padding:18px 24px;border-bottom:4px solid #a91a2c" align="left"><img src="cid:taamlogo" alt="TAAM" height="54"></td></tr>
<tr><td style="padding:22px 24px;color:#13294b;font-size:15px;line-height:1.9;text-align:right"><h2 style="margin:0 0 12px;font-size:19px;color:#13294b">${title}</h2>${body}</td></tr>
<tr><td style="padding:14px 24px;background:#f9fafb;color:#6b7280;font-size:12px;text-align:right">تطبيق Dhahiat Sumou Makkah TAAM — إدارة مشروع ضاحية سمو، بلوك 5<br>شركة تام للإنشاء والتعمير<br>هذه رسالة آلية، يُرجى عدم الرد عليها.</td></tr></table></td></tr></table></body></html>`;
  const send = (to, subject, title, body, att) => mailer().sendMail({ from: `"${FROM_NAME}" <${FROM_USER}>`, to, subject, html: shell(title, body), attachments: [{ filename: 'logo.png', path: path.join(__dirname, 'logo.png'), cid: 'taamlogo' }, ...att] });
  const tbl = (head, rows) => `<table width="100%" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:13px;margin:8px 0"><tr>${head.map(h => `<th style="background:#13294b;color:#fff;border:1px solid #13294b">${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map((c, i) => `<td style="border:1px solid #e5e7eb;text-align:${i ? 'center' : 'right'}">${c}</td>`).join('')}</tr>`).join('')}</table>`;

  for (const pfx of PFX) {
    const T = pfx ? ' [النسخة التجريبية]' : '';
    const wRef = db.doc(`sys/wrep${pfx || '_live'}`), mRef = db.doc(`sys/mrep${pfx || '_live'}`);
    const ws0 = (await wRef.get()).data() || {}, ms0 = (await mRef.get()).data() || {};
    const ym = addD(today.slice(0, 8) + '01', -1).slice(0, 7); // previous month
    const dueW = fW || (now.getUTCDay() === 4 && H >= 12 && ws0.week !== wk), dueM = fM || (now.getUTCDate() === 1 && H >= 9 && ms0.ym !== ym);
    if (!dueW && !dueM) continue;
    if (!mailer()) { console.log('report: gmail not configured'); return; }
    const prog = {}; (await db.collection(pfx + 'prog').get()).docs.forEach(d => prog[d.id] = d.data());
    if (!Object.keys(prog).length) continue;
    const cs = await db.doc(pfx + 'pcfg/main').get(); const M = model(prog, cs.exists ? cs.data() : {}, ROOF, SCHED);
    const cos = (await db.collection(pfx + 'companies').get()).docs.map(d => ({ id: d.id, ...d.data() }));
    const repsFrom = async from => (await db.collection(pfx + 'rep').where('date', '>=', from).get()).docs.map(d => d.data()).filter(r => r.status === 'sent');
    const events = (P, from, to, F) => { const ev = []; for (const c of Object.keys(ROOF)) { if (F && !F(c)) continue; for (let i = 0; i < PSTG.length; i++) { const d = M.stDone(P[c] || {}, i); if (d && d > BASE_D && d >= from && d <= to) ev.push({ c, co: ROOF[c].co, i, d }); } } return ev; };
    const lateList = (P, day, F) => Object.keys(ROOF).filter(c => !F || F(c)).map(c => ({ c, co: ROOF[c].co, s: M.vStage(P[c] || {}), n: M.vLate(c, P[c] || {}, day) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n);
    const villaRows = (P, day, F) => Object.keys(ROOF).filter(c => !F || F(c)).sort((a, b) => +vno(a) - +vno(b)).map(c => { const r = P[c] || {}, p = M.vPct(r), k = M.vStage(r), n = M.vLate(c, r, day);
      return `<tr><td>${vno(c)}</td>${F ? '' : `<td>${PCOS[ROOF[c].co]}</td>`}${PSTG.map(s => { const v = M.sPct(r, s); return `<td style="background:${pctColor(v, grp(c))};color:${pctInk(v)}">${Math.round(v)}%</td>`; }).join('')}<td class="l">${k >= PSTG.length ? 'منتهي' : PSTG[k].t}${M.vFlag(r) ? ' ⚠' : ''}</td><td style="background:${pctColor(p, grp(c))};color:${pctInk(p)}"><b>${Math.round(p)}%</b></td><td class="${n ? 'late' : ''}">${n ? n + ' يوم' : ''}</td></tr>`; });
    const tablePages = (rows, F, sub, accent) => { const out = []; const per = 24; for (let i = 0; i < rows.length; i += per)
      out.push(page(logoB, 'الموقف لكل فيلا', sub, `<table><tr><th>الفيلا</th>${F ? '' : '<th>المقاول</th>'}${PSTG.map(s => `<th>${s.t}</th>`).join('')}<th>المرحلة الحالية</th><th>الإنجاز</th><th>التأخير</th></tr>${rows.slice(i, i + per).join('')}</table>`, accent)); return out; };

    /* ----- weekly (admin) ----- */
    if (dueW) { try {
      const to = await adminTo();
      if (!to) { await wRef.set({ status: 'unverified', t: Date.now() }, { merge: true }); console.log('weekly report: admin e-mail not verified'); }
      else {
        const ws = wk, we = addD(ws, 5) > today ? today : addD(ws, 5); let d0 = addD(ws, -1); if (d0 < BASE_D) d0 = BASE_D;
        const P0 = M.at(d0), P1 = we === today ? prog : M.at(we); const reps = await repsFrom(ws); const pcoOf = cid => (cos.find(c => c.id === cid) || {}).pco || '';
        const B0 = M.aggr(P0, d0), B1 = M.aggr(P1, we), ev = events(P1, ws, we), late = lateList(P1, we);
        const C = Object.keys(PCO).map(k => { const F = c => ROOF[c].co === k; const a0 = M.aggr(P0, d0, F), a1 = M.aggr(P1, we, F); return { k, a0, a1, g: a1.pct - a0.pct, ev: ev.filter(e => e.co === k).length, late: late.filter(l => l.co === k).length, rep: reps.filter(r => pcoOf(r.cid) === k).length }; });
        const sorted = C.filter(c => c.a1.n).sort((a, b) => b.g - a.g); const bw = sorted.length > 1 && Math.abs(sorted[0].g - sorted[sorted.length - 1].g) >= 0.05;
        const g = x => (x >= 0 ? '+' : '') + r1(x) + '%', sub = `من ${dayL(ws)} إلى ${dayL(we)}`;
        const crow = [['الإنجاز أول الأسبوع', c => r1(c.a0.pct) + '%'], ['الإنجاز آخر الأسبوع', c => r1(c.a1.pct) + '%'], ['التقدّم خلال الأسبوع', c => g(c.g)], ['المخطط حتى آخر الأسبوع', c => r1(c.a1.pl) + '%'], ['مراحل اكتملت', c => c.ev], ['أسطح منتهية', c => c.a1.done], ['فلل متأخرة', c => c.late], ['تقارير يومية مرسلة', c => c.rep]];
        const best = bw ? `🏆 الأفضل هذا الأسبوع: <b>${PCO[sorted[0].k]}</b> (${g(sorted[0].g)}) · الأقل تقدّماً: <b>${PCO[sorted[sorted.length - 1].k]}</b> (${g(sorted[sorted.length - 1].g)})` : '';
        const kp = `<div class="k"><div><small>أول الأسبوع</small><b>${r1(B0.pct)}%</b></div><div><small>آخر الأسبوع</small><b>${r1(B1.pct)}%</b></div><div><small>التقدّم</small><b>${g(B1.pct - B0.pct)}</b></div><div><small>المخطط</small><b>${r1(B1.pl)}%</b></div><div><small>مراحل اكتملت</small><b>${ev.length}</b></div><div><small>أسطح منتهية</small><b>${B1.done}/${B1.n}</b></div><div><small>متأخرة</small><b>${late.length}</b></div></div>`;
        const p1 = page(logoB, 'التقرير الأسبوعي — الموقف التنفيذي لأعمال الأسطح', sub, kp + `<table><tr><th>البيان</th>${C.map(c => `<th>${PCO[c.k]}</th>`).join('')}</tr>${crow.map(([l, f]) => `<tr><td class="l">${l}</td>${C.map(c => `<td>${f(c)}</td>`).join('')}</tr>`).join('')}</table>${best ? `<div class="note">${best}</div>` : ''}
          <h2>الفلل المتأخرة (${late.length})</h2>${late.length ? `<table><tr><th>الفيلا</th><th>المقاول</th><th>المرحلة الحالية</th><th>التأخير</th></tr>${late.slice(0, 10).map(l => `<tr><td>${vno(l.c)}</td><td>${PCOS[l.co]}</td><td>${PSTG[l.s].t}</td><td class="late">${l.n} يوم</td></tr>`).join('')}</table>${late.length > 10 ? `<p>و ${late.length - 10} فيلا أخرى — انظر جدول الفلل.</p>` : ''}` : '<p>لا توجد فلل متأخرة ✓</p>'}`);
        const p2 = page(logoB, 'المخطط الملوّن — الموقف آخر الأسبوع', sub, `<div class="map">${planSvg(PLAN, ROOF, P1, M, '')}</div>`);
        const pdf = toPdf(htmlDoc([p1, p2, ...tablePages(villaRows(P1, we), null, sub)]), 'weekly');
        await send(to, `التقرير الأسبوعي للموقف التنفيذي — ${we}${T}`, 'التقرير الأسبوعي — الموقف التنفيذي لأعمال الأسطح',
          `<p>السلام عليكم ورحمة الله وبركاته،</p><p>ملخص أسبوع العمل ${sub}:</p>
          <p>الإنجاز: <b>${r1(B0.pct)}% ← ${r1(B1.pct)}%</b> (${g(B1.pct - B0.pct)}) مقابل المخطط <b>${r1(B1.pl)}%</b> · مراحل اكتملت: <b>${ev.length}</b> · أسطح منتهية: <b>${B1.done} من ${B1.n}</b> · فلل متأخرة: <b>${late.length}</b></p>
          ${tbl(['البيان', ...C.map(c => PCOS[c.k])], crow.map(([l, f]) => [l, ...C.map(f)]))}${best ? `<p>${best}</p>` : ''}<p>مرفق ملف PDF بالملخص والمخطط الملوّن وموقف كل فيلا.</p>`,
          pdf ? [{ filename: `Weekly_Roof_Report_${we}.pdf`, content: pdf }] : []);
        await wRef.set({ week: wk, status: 'sent', to, t: Date.now() }, { merge: true }); console.log('weekly report sent', pfx || 'live');
      } } catch (e) { console.log('weekly report failed', pfx, e.message); } }

    /* ----- monthly (each contractor) ----- */
    if (dueM) { try {
      const admin = await adminTo(); const from = ym + '-01', to = addD(today.slice(0, 8) + '01', -1); let d0 = addD(from, -1); if (d0 < BASE_D) d0 = BASE_D;
      const P0 = M.at(d0), P1 = M.at(to); const reps = await repsFrom(from); const users = pfx ? [] : (await db.collection('users').where('role', '==', 'contractor').get()).docs.map(d => ({ id: d.id, ...d.data() }));
      const mon = `${MON[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`; let sent = 0;
      for (const k of Object.keys(PCO)) {
        const F = c => ROOF[c].co === k, a0 = M.aggr(P0, d0, F), a1 = M.aggr(P1, to, F), ev = events(P1, from, to, F), late = lateList(P1, to, F);
        const cids = cos.filter(c => c.pco === k).map(c => c.id), rs = reps.filter(r => cids.includes(r.cid) && r.date <= to);
        let wd = 0; for (let d = from; d <= to; d = addD(d, 1)) if (pD(d).getUTCDay() !== 5) wd++; const sd = new Set(rs.map(r => r.date)).size;
        let rcpt = []; if (pfx) { if (admin) rcpt = [admin]; } else { for (const u of users.filter(u => cids.includes(u.company) && !u.disabled)) { try { const au = await auth.getUser(u.id); if (au.email && !legacy(au.email) && au.emailVerified) rcpt.push(au.email); } catch (e) { } } }
        if (!rcpt.length) { console.log('monthly report: no verified e-mail for', k); continue; }
        const sub = `${PCO[k]} · ${mon}`, accent = GSC[k][6];
        const kp = `<div class="k"><div><small>أول الشهر</small><b>${r1(a0.pct)}%</b></div><div><small>آخر الشهر</small><b>${r1(a1.pct)}%</b></div><div><small>التقدّم</small><b>+${r1(Math.max(0, a1.pct - a0.pct))}%</b></div><div><small>المخطط</small><b>${r1(a1.pl)}%</b></div><div><small>مراحل اكتملت</small><b>${ev.length}</b></div><div><small>أسطح منتهية</small><b>${a1.done}/${a1.n}</b></div><div><small>متأخرة</small><b>${late.length}</b></div></div>`;
        const mk = marks[k] ? `<div style="text-align:left;margin:-2mm 0 2mm"><img src="${marks[k]}" style="height:11mm;width:auto"></div>` : '';
        const p1 = page(logoB, 'التقرير الشهري — الموقف التنفيذي لأعمال الأسطح', sub, mk + kp + `<p>التقارير اليومية المرسلة: <b>${sd}</b> من ${wd} يوم عمل · تحتاج متابعة: <b>${a1.flags}</b></p>
          <h2>الفلل المتأخرة (${late.length})</h2>${late.length ? `<table><tr><th>الفيلا</th><th>المرحلة الحالية</th><th>التأخير</th></tr>${late.slice(0, 14).map(l => `<tr><td>${vno(l.c)}</td><td>${PSTG[l.s].t}</td><td class="late">${l.n} يوم</td></tr>`).join('')}</table>` : '<p>لا توجد فلل متأخرة ✓</p>'}`, accent);
        const p2 = page(logoB, 'المخطط الملوّن — فلل الشركة', sub, `<div class="map">${planSvg(PLAN, ROOF, P1, M, k)}</div>`, accent);
        const pdf = toPdf(htmlDoc([p1, p2, ...tablePages(villaRows(P1, to, F), F, sub, accent)]), 'monthly_' + k);
        await send(rcpt.join(','), `التقرير الشهري للموقف التنفيذي — ${mon} — ${PCOS[k]}${T}`, `التقرير الشهري — ${PCO[k]}`,
          `<p>السلام عليكم ورحمة الله وبركاته،</p><p>التقرير الشهري لأعمال الأسطح في فلل ${PCO[k]} عن شهر ${mon}:</p>
          <p>الإنجاز: <b>${r1(a0.pct)}% ← ${r1(a1.pct)}%</b> مقابل المخطط <b>${r1(a1.pl)}%</b> · مراحل اكتملت: <b>${ev.length}</b> · أسطح منتهية: <b>${a1.done} من ${a1.n}</b> · فلل متأخرة: <b>${late.length}</b></p><p>مرفق ملف PDF بالتفاصيل.</p>`,
          pdf ? [{ filename: `Monthly_Roof_Report_${k}_${ym}.pdf`, content: pdf }] : []); sent++;
      }
      await mRef.set({ ym, status: 'sent', n: sent, t: Date.now() }, { merge: true }); console.log('monthly reports sent', pfx || 'live', sent);
    } catch (e) { console.log('monthly report failed', pfx, e.message); } }
  }
};
