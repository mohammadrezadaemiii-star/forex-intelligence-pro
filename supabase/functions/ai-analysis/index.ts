import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors });

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return Response.json({ error: "کلید Gemini در تنظیمات امن سرور ثبت نشده است." }, { status: 503, headers: cors });

  try {
    const body = await req.json();
    const { symbol, name, category, timeframe, snapshot, question } = body ?? {};
    if (!symbol || !snapshot || typeof snapshot !== "object") {
      return Response.json({ error: "اطلاعات نماد یا شاخص‌های بازار ناقص است." }, { status: 400, headers: cors });
    }

    const prompt = [
      "تو تحلیل‌گر بازارهای مالی هستی. فقط به زبان فارسی روان و دقیق پاسخ بده.",
      "فقط بر اساس داده‌های ورودی تحلیل کن. قیمت، خبر، اندیکاتور یا سطحی را که داده نشده جعل نکن.",
      "اگر داده برای نتیجه‌گیری کافی نیست، صریح بگو. هیچ سود یا دقتی را تضمین نکن.",
      "پاسخ را با این بخش‌ها تنظیم کن: خلاصه وضعیت، روند و مومنتوم، سناریوی صعودی، سناریوی نزولی، سطوح مهم موجود در داده، شرایط ابطال سناریو، ریسک‌ها و جمع‌بندی.",
      "از ارائه دستور قطعی خرید/فروش خودداری کن. اگر نقطه ورود/حدضرر/حدسود دقیق از داده‌ها قابل محاسبه نیست، عدد نساز و توضیح بده.",
      "نماد: " + symbol + " (" + name + "), بازار: " + category + ", تایم‌فریم: " + timeframe,
      "شاخص‌ها و داده محاسبه‌شده: " + JSON.stringify(snapshot),
      "درخواست کاربر: " + (typeof question === "string" ? question.slice(0, 1200) : "")
    ].join("\n\n");

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens: 1400 }
      })
    });

    const result = await response.json();
    if (!response.ok) {
      console.error("Gemini API error", response.status, result?.error?.message);
      return Response.json({ error: "سرویس Gemini پاسخ موفق نداد. ممکن است سهمیه رایگان یا دسترسی مدل محدود شده باشد." }, { status: 502, headers: cors });
    }
    const analysis = result?.candidates?.[0]?.content?.parts?.map((p: {text?: string}) => p.text ?? "").join("\n").trim();
    if (!analysis) return Response.json({ error: "پاسخ متنی از Gemini دریافت نشد." }, { status: 502, headers: cors });
    return Response.json({ analysis, model: "gemini-3.5-flash-lite" }, { headers: cors });
  } catch (error) {
    console.error("ai-analysis error", error);
    return Response.json({ error: "در پردازش درخواست تحلیل خطایی رخ داد." }, { status: 500, headers: cors });
  }
});
