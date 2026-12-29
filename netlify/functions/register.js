const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

function reply(statusCode, message) {
  return { statusCode, headers, body: JSON.stringify({ message }) };
}

function normalizePhone(value) {
  const arabic = '٠١٢٣٤٥٦٧٨٩';
  const eastern = '۰۱۲۳۴۵۶۷۸۹';
  let digits = String(value || '').replace(/[٠-٩]/g, digit => String(arabic.indexOf(digit)))
    .replace(/[۰-۹]/g, digit => String(eastern.indexOf(digit))).replace(/\D/g, '');
  if (digits.startsWith('966')) digits = `0${digits.slice(3)}`;
  return digits;
}

exports.handler = async event => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'POST, OPTIONS' }, body: '' };
  }
  if (event.httpMethod !== 'POST') return reply(405, 'طريقة الطلب غير مدعومة.');

  let payload;
  try { payload = JSON.parse(event.body || '{}'); }
  catch { return reply(400, 'البيانات المرسلة غير مكتملة.'); }

  // Quietly accept honeypot submissions without writing them to the database.
  if (payload.website) return reply(200, 'تم استلام التسجيل.');
  const fullName = String(payload.fullName || '').trim().replace(/\s+/g, ' ');
  const phone = normalizePhone(payload.phone);
  if (fullName.length < 2 || fullName.length > 100) return reply(400, 'يرجى إدخال اسم صحيح.');
  if (!/^05\d{8}$/.test(phone)) return reply(400, 'يرجى إدخال رقم جوال سعودي صحيح.');

  const supabaseUrl = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secretKey) return reply(503, 'التسجيل غير متاح مؤقتًا. يرجى المحاولة لاحقًا.');

  const requestHeaders = {
    'Content-Type': 'application/json',
    'apikey': secretKey,
    'Prefer': 'return=minimal'
  };
  // New sb_secret keys are not JWTs and belong only in the apikey header.
  // The legacy service_role JWT also needs the Authorization header.
  if (!secretKey.startsWith('sb_secret_')) requestHeaders.Authorization = `Bearer ${secretKey}`;

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/registrations`, {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify({ full_name: fullName, phone })
    });
    if (!response.ok) {
      console.error('Supabase insert failed with status:', response.status);
      return reply(502, 'تعذّر حفظ التسجيل الآن. حاول مرة أخرى بعد قليل.');
    }
    return reply(201, 'تم تسجيل حضورك بنجاح.');
  } catch (error) {
    console.error('Supabase request failed:', error.message);
    return reply(502, 'تعذّر الاتصال بخدمة التسجيل. حاول مرة أخرى.');
  }
};
