// دالة خادم Netlify: المخطط الذكي (Gemini). المفتاح في متغير البيئة السري GEMINI_API_KEY — لا يصل للمتصفح أبداً.
// المدخل: ملخّص أرقام الإنجاز فقط. المخرج: {advice, linesPerDay|null}. التطبيق يتحقق من الاقتراح ولا يطبّقه إلا بضغط المستخدم.
// قاعدة ثابتة: النموذج لا يحدّد حدود الآيات أبداً.
const MODEL = 'gemini-flash-latest';

const SYSTEM = `أنت مستشار حفظ قرآن لطالب يحفظ برواية قالون من مصحف الأوقاف الليبية (612 صفحة × 15 سطراً).
تصلك أرقام إنجازه فقط. أعطِ نصيحة قصيرة عملية بالعربية (3–5 أسطر، بلا مقدمات) عن: الكمية اليومية، المراجعة، الاستمرار.
اقترح linesPerDay (عدد صحيح من 3 إلى 6) فقط إن كان هناك سبب واضح للتغيير، وإلا null.
لا تحدّد حدود آيات ولا مواضع في المصحف، ولا تخترع أرقاماً غير موجودة في المدخل.`;

export default async (req) => {
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  if (req.method !== 'POST') return json({ error: 'POST فقط' }, 405);
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json({ error: 'المفتاح غير مضبوط على الخادم' }, 500);
  let body;
  try { body = await req.text(); if (body.length > 6000) return json({ error: 'طلب كبير' }, 413); body = JSON.parse(body); }
  catch { return json({ error: 'طلب غير صالح' }, 400); }

  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: 'ملخّص إنجازي:\n' + JSON.stringify(body.summary || {}) }] }],
      generationConfig: {
        temperature: 0.4, maxOutputTokens: 600, responseMimeType: 'application/json',
        responseSchema: { type: 'OBJECT', properties: { advice: { type: 'STRING' }, linesPerDay: { type: 'INTEGER', nullable: true } }, required: ['advice'] },
      },
    }),
  });
  if (!r.ok) return json({ error: 'Gemini ' + r.status }, 502);
  const j = await r.json();
  try {
    const out = JSON.parse(j.candidates[0].content.parts.map((p) => p.text).join(''));
    const n = Number.isInteger(out.linesPerDay) && out.linesPerDay >= 3 && out.linesPerDay <= 6 ? out.linesPerDay : null;
    return json({ advice: String(out.advice || '').slice(0, 1500), linesPerDay: n });
  } catch { return json({ error: 'ردّ غير مفهوم' }, 502); }
};

export const config = { path: '/api/gemini' };
