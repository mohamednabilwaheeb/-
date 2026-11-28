// One-time: issue a temporary password to the admin account and e-mail it (never printed to the log).
module.exports = async function (db, auth, to) {
  to = String(to || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) { console.log('admin reset: bad address'); return; }
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  if (!pass) { console.log('admin reset: gmail not configured'); return; }
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const pw = Array.from(require('crypto').randomBytes(10), b => A[b % A.length]).join('');
  const u = await auth.getUserByEmail('haithamfawzy@dhahiat-sumou.app');
  await auth.updateUser(u.uid, { password: pw });
  await db.doc('users/' + u.uid).set({ mustChange: true }, { merge: true });
  const tx = require('nodemailer').createTransport({ service: 'gmail', auth: { user: 'dhahiatsumoumakkahtaam@gmail.com', pass } });
  await tx.sendMail({ from: '"Dhahiat Sumou Makkah TAAM" <dhahiatsumoumakkahtaam@gmail.com>', to, subject: 'كلمة مرور مؤقتة — Dhahiat Sumou Makkah TAAM',
    attachments: [{ filename: 'logo.png', path: require('path').join(__dirname, 'logo.png'), cid: 'taamlogo' }],
    html: `<div dir="rtl" style="font-family:Tahoma,Arial;font-size:15px;line-height:1.9;color:#13294b;max-width:560px;margin:auto;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden">
<div style="padding:16px 22px;border-bottom:4px solid #a91a2c;text-align:left"><img src="cid:taamlogo" height="54" alt="TAAM"></div>
<div style="padding:22px;text-align:right"><h2 style="margin:0 0 10px;font-size:19px">كلمة مرور مؤقتة لحساب مدير النظام</h2>
<p>م. هيثم فوزي،<br>السلام عليكم ورحمة الله وبركاته،</p>
<p>صدرت كلمة مرور مؤقتة لحسابك في تطبيق Dhahiat Sumou Makkah TAAM:</p>
<p>اسم المستخدم: <b dir="ltr">haithamfawzy</b><br>كلمة المرور المؤقتة: <b dir="ltr" style="font-size:20px;letter-spacing:1px">${pw}</b></p>
<p>سيُطلب منك تعيين كلمة مرور جديدة خاصة بك فور تسجيل الدخول. وننصح بعدها بإضافة بريدك الإلكتروني وتأكيده من قائمة الحساب 👤، لتتمكن من استعادة كلمة المرور بنفسك مستقبلاً.</p>
<p style="color:#6b7280;font-size:12px">إن لم تطلب ذلك، يُرجى التواصل مع م. محمد نبيل.</p></div></div>` });
  console.log('admin temporary password issued and e-mailed');
};
