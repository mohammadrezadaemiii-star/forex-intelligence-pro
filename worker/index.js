const aiRateBuckets = new Map();
// Per-isolate cache and in-flight de-duplication keep dashboard panels from
// spending one Twelve Data credit for the same symbol/timeframe repeatedly.
const marketDataCache = new Map();
const marketDataInflight = new Map();
let providerMinute = { start: Date.now(), count: 0 };
function marketCacheTtl(path, interval) {
  if (path === "/quote") return 12000;
  return ({ "1min": 15000, "5min": 30000, "15min": 60000, "1h": 180000, "1day": 900000, "1week": 1800000 })[interval] || 60000;
}
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Cache-Control": "no-store",
};

const allowedIntervals = new Set(["1m", "5m", "15m", "1h", "1d", "1w"]);
const symbolMap = {
  "OANDA:XAUUSD": { venue: "commodities", symbol: "XAUUSD", product: "com" },
  "OANDA:XAGUSD": { venue: "commodities", symbol: "XAGUSD", product: "com" },
};

function resolveSymbol(raw) {
  if (symbolMap[raw]) return symbolMap[raw];
  if (raw.startsWith("FX:")) {
    const symbol = raw.slice(3).replace("/", "").toUpperCase();
    if (!/^[A-Z]{6}$/.test(symbol)) return null;
    return { venue: "forex", symbol, product: "fx" };
  }
  if (raw.startsWith("BINANCE:")) {
    const pair = raw.slice(8).toUpperCase();
    const symbol = pair.endsWith("USDT") ? pair.slice(0, -4) + "USD" : pair;
    if (!/^[A-Z0-9]{5,15}$/.test(symbol)) return null;
    return { venue: "crypto", symbol, product: "cex" };
  }
  return null;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function startDate(interval) {
  const days = interval === "1m" || interval === "5m" ? 7
    : interval === "15m" ? 35
    : interval === "1h" ? 220
    : interval === "1d" ? 2200 : 5000;
  return new Date(Date.now() - days * 86400000).toISOString();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    if (url.pathname === "/health") return json({
      ok: true,
      provider: "Twelve Data",
      configured: Boolean(env.TWELVE_DATA_API_KEY || env.SIFTING_API_KEY),
      aiConfigured: Boolean(env.AI || env.GEMINI_API_KEY),
      aiProvider: env.AI ? "Cloudflare Workers AI" : env.GEMINI_API_KEY ? "Gemini" : "not_configured"
    });

    // Twelve Data REST proxy. The old SIFTING_API_KEY binding is accepted
    // temporarily because the user replaced its value with the Twelve Data key.
    if (url.pathname === "/history" || url.pathname === "/quote" || url.pathname === "/signals" || url.pathname === "/calendar") {
      const apiKey = env.TWELVE_DATA_API_KEY || env.SIFTING_API_KEY;
      if (!apiKey) return json({ error: "کلید Twelve Data روی Worker تنظیم نشده است." }, 503);
      if (url.pathname === "/calendar") return json({ items: [], available: false, provider: "Twelve Data", error: "تقویم اقتصادی در اتصال فعلی فعال نیست." }, 200);
      const raw = url.searchParams.get("symbol") || "";
      let symbol = "";
      if (raw.startsWith("FX:")) {
        const pair = raw.slice(3).replace("/", "").toUpperCase();
        if (!/^[A-Z]{6}$/.test(pair)) return json({ error: "نماد فارکس معتبر نیست." }, 400);
        symbol = pair.slice(0, 3) + "/" + pair.slice(3);
      } else if (raw === "OANDA:XAUUSD") symbol = "XAU/USD";
      else if (raw === "OANDA:XAGUSD") symbol = "XAG/USD";
      else if (raw.startsWith("BINANCE:")) {
        const pair = raw.slice(8).toUpperCase().replace(/USDT$/, "/USD");
        if (!/^[A-Z0-9]{2,12}\/USD$/.test(pair)) return json({ error: "نماد رمزارز معتبر نیست." }, 400);
        symbol = pair;
      } else return json({ error: "این نماد در اتصال Twelve Data پشتیبانی نمی‌شود." }, 400);

      if (url.pathname === "/signals") return json({ data: [], provider: "Twelve Data" });
      const params = new URLSearchParams({ symbol });
      const headers = { Accept: "application/json", Authorization: "apikey " + apiKey };
      let endpoint;
      if (url.pathname === "/quote") {
        endpoint = "https://api.twelvedata.com/quote?" + params;
      } else {
        const requested = url.searchParams.get("interval") || "1h";
        const intervalMap = { "1m": "1min", "5m": "5min", "15m": "15min", "1h": "1h", "1d": "1day", "1w": "1week" };
        const interval = intervalMap[requested];
        if (!interval) return json({ error: "تایم‌فریم پشتیبانی نمی‌شود." }, 400);
        const limit = Math.max(60, Math.min(500, Number(url.searchParams.get("limit")) || 300));
        params.set("interval", interval);
        params.set("outputsize", String(limit));
        params.set("order", "ASC");
        endpoint = "https://api.twelvedata.com/time_series?" + params;
      }
      const cacheKey = url.pathname + "|" + symbol + "|" + (url.searchParams.get("interval") || "") + "|" + (url.searchParams.get("limit") || "");
      const cached = marketDataCache.get(cacheKey);
      const ttl = marketCacheTtl(url.pathname, url.searchParams.get("interval") || "");
      if (cached && Date.now() - cached.at < ttl) {
        return json(cached.body, 200);
      }
      if (marketDataInflight.has(cacheKey)) {
        const shared = await marketDataInflight.get(cacheKey);
        return json(shared.body, shared.status);
      }
      const now = Date.now();
      if (now - providerMinute.start >= 60000) providerMinute = { start: now, count: 0 };
      if (providerMinute.count >= 7) {
        if (cached) return json({ ...cached.body, stale: true, cacheAgeMs: now - cached.at }, 200);
        return json({ error: "سقف امن درخواست‌های این دقیقه برای Twelve Data پر شده است؛ چند لحظه دیگر تلاش کن.", provider: "Twelve Data", providerCode: 429, detail: "Local request guard: 7 provider requests per minute." }, 429);
      }
      providerMinute.count++;
      const pending = (async () => {
      try {
        const upstream = await fetch(endpoint, { headers });
        const body = await upstream.json();
        if (!upstream.ok || body?.status === "error" || body?.code) {
          const providerCode = Number(body?.code);
          const status = providerCode === 401 ? 401
            : providerCode === 403 ? 403
            : providerCode === 429 ? 429
            : !upstream.ok ? upstream.status : 502;
          return json({
            error: "Twelve Data پاسخ معتبر نداد.",
            detail: String(body?.message || body?.description || ("Provider error " + (body?.code || upstream.status))).slice(0, 350),
            provider: "Twelve Data",
            providerCode: Number.isFinite(providerCode) ? providerCode : null
          }, status);
        }
        if (url.pathname === "/quote") {
          const price = Number(body?.close ?? body?.price);
          if (!Number.isFinite(price) || price <= 0) return json({ error: "قیمت معتبر از Twelve Data دریافت نشد.", detail: "No valid quote price." }, 502);
          return json({ p: price, price, t: body?.datetime || body?.timestamp || new Date().toISOString(), timestamp: body?.datetime || body?.timestamp || new Date().toISOString(), source: "Twelve Data REST" });
        }
        const values = Array.isArray(body?.values) ? body.values : [];
        const data = values.map(row => ({
          t: Math.floor(Date.parse(row.datetime) / 1000),
          o: Number(row.open), h: Number(row.high), l: Number(row.low), c: Number(row.close), v: Number(row.volume || 0)
        })).filter(row => Number.isFinite(row.t) && [row.o,row.h,row.l,row.c].every(Number.isFinite));
        if (!data.length) return json({ error: "داده کندل از Twelve Data دریافت نشد.", detail: String(body?.message || "No candle data returned.") }, 502);
        return json({ data, provider: "Twelve Data", meta: body.meta || {} });
      } catch (error) {
        return json({ error: "ارتباط با Twelve Data برقرار نشد.", detail: error?.message || "Network error" }, 502);
      }
      })();
      marketDataInflight.set(cacheKey, pending);
      try {
        const result = await pending;
        // Only successful payloads are cached. Cache the normalized JSON body.
        const body = await result.clone().json().catch(() => null);
        if (result.ok && body) marketDataCache.set(cacheKey, { at: Date.now(), body });
        if (result.status === 429 && cached) return json({ ...cached.body, stale: true, cacheAgeMs: Date.now() - cached.at }, 200);
        return result;
      } finally {
        marketDataInflight.delete(cacheKey);
      }
    }
    if(url.pathname==="/news/market"){
      const symbol=(url.searchParams.get("symbol")||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
      const terms={EURUSD:"euro OR EURUSD OR dollar",GBPUSD:"pound OR GBPUSD OR dollar",USDJPY:"yen OR USDJPY OR BOJ",XAUUSD:"gold OR XAUUSD OR bullion",XAGUSD:"silver OR XAGUSD",BTCUSDT:"bitcoin OR BTC",ETHUSDT:"ethereum OR ETH",BNBUSDT:"BNB OR Binance",SOLUSDT:"Solana OR SOL",XRPUSDT:"XRP OR Ripple"};
      const query=terms[symbol]||symbol;
      const params=new URLSearchParams({query:`(${query}) market finance`,mode:"ArtList",format:"json",maxrecords:String(Math.min(8,Number(url.searchParams.get("maxResults"))||8)),sort:"HybridRel"});
      try{
        const response=await fetch(`https://api.gdeltproject.org/api/v2/doc/doc?${params}`,{headers:{Accept:"application/json"}});
        if(!response.ok)return json({items:[],available:false,error:"News source unavailable."},200);
        const data=await response.json();
        return json({items:(data.articles||[]).map(x=>({title:x.title,summary:x.seendate?x.seendate:"",url:x.url,publishedAt:(()=>{const m=String(x.seendate||"").match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);return m?new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]),Number(m[6]))).toISOString():x.seendate;})(),source:x.domain})),available:true});
      }catch{return json({items:[],available:false,error:"News source unavailable."},200);}
    }

    if(url.pathname==="/ai-analysis"&&request.method==="POST"){
      const authHeader=request.headers.get("Authorization")||"";
      if(!authHeader.startsWith("Bearer "))return json({error:"درخواست به Worker بدون توکن ورود رسیده است.",authCode:"MISSING_BEARER_TOKEN"},401);
      const authCheck=await fetch("https://jpapaabbgfbocivqaryl.supabase.co/auth/v1/user",{headers:{Authorization:authHeader,"apikey":"sb_publishable_WuJQRjzeRVGSinS2e28W9Q_92bk2oD0"}});
      if(!authCheck.ok){console.error("AI_AUTH_REJECTED", {status:authCheck.status});return json({error:"Supabase توکن ورود ارسالی را نپذیرفت.",authCode:"SUPABASE_TOKEN_REJECTED",authStatus:authCheck.status},401);}
      const authenticatedUser=await authCheck.json().catch(()=>null);
      const userKey=authenticatedUser?.id||("ip:"+(request.headers.get("CF-Connecting-IP")||"unknown"));
      let input;
      try{input=await request.json();}catch{return json({error:"درخواست تحلیل معتبر نیست."},400);}
      const serialized=JSON.stringify(input);
      if(serialized.length>24000)return json({error:"حجم داده تحلیل بیش از حد مجاز است."},413);
      // Unlimited AI request rate for the project owner account only.
      // All other authenticated users retain the per-user 10/minute guard.
      const unlimitedAiUserIds = new Set(["a53c24d3-1759-4de6-816d-8eef6e04b141"]);
      if(!unlimitedAiUserIds.has(userKey)){
        const now=Date.now(),bucket=aiRateBuckets.get(userKey)||{start:now,count:0};
        if(now-bucket.start>=60000){bucket.start=now;bucket.count=0;}
        if(bucket.count>=10)return json({error:"سقف ۱۰ تحلیل هوشمند در دقیقه برای این حساب پر شده است؛ کمی بعد دوباره تلاش کن.",retryAfter:Math.max(1,Math.ceil((60000-(now-bucket.start))/1000))},429);
        bucket.count++;aiRateBuckets.set(userKey,bucket);
      }
      const system="You are a cautious quantitative market research analyst. Analyze only supplied market data. Never invent prices, events, indicators, probabilities or sources. Distinguish facts from hypotheses. Explain uncertainty and conflicts. Output concise Persian (Farsi) JSON with keys: executive_summary, trend_view, momentum_view, structure_view, volatility_risk, fundamental_context, bull_case, bear_case, invalidation, what_to_watch, confidence (low|medium|high). Do not provide guaranteed predictions or personalized financial advice. If data is stale or incomplete, explicitly say no trade.";
      try{
        let answer="";
        if(env.AI){
          const result=await env.AI.run("@cf/meta/llama-3.1-8b-instruct",{messages:[{role:"system",content:system},{role:"user",content:serialized}]});
          answer=result?.response||"";
        }else if(env.GEMINI_API_KEY){
          const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key="+encodeURIComponent(env.GEMINI_API_KEY),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:"user",parts:[{text:serialized}]}],generationConfig:{responseMimeType:"application/json",temperature:0.2}})});
          const result=await response.json();
          if(!response.ok)return json({error:"سرویس هوش مصنوعی پاسخ معتبر نداد.",detail:result?.error?.message||"AI provider error"},502);
          answer=result?.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"";
        }else return json({error:"موتور هوش مصنوعی هنوز به Worker متصل نشده است؛ Cloudflare Workers AI یا GEMINI_API_KEY لازم است.",aiConfigured:false},503);
        let report;
        try{const candidate=String(answer).match(/\{[\s\S]*\}/)?.[0]||answer;report=JSON.parse(candidate);}catch{return json({error:"پاسخ هوش مصنوعی قابل تبدیل به گزارش ساختاریافته نبود."},502);}
        return json({ok:true,provider:env.AI?"Cloudflare Workers AI":"Gemini",model:env.AI?"Llama 3.1 8B":"Gemini 2.5 Flash",report,generatedAt:new Date().toISOString()});
      }catch(error){return json({error:"اجرای تحلیل هوش مصنوعی ناموفق بود.",detail:error.message||"AI request failed"},502);}
    }

    if (url.pathname === "/ws") {
      // Twelve Data WebSocket is a separate authenticated protocol. Until a
      // persistent upstream bridge is configured, the frontend uses REST polling.
      return json({ error: "اتصال زنده WebSocket در پلن/اتصال فعلی فعال نیست؛ از دریافت دوره‌ای قیمت استفاده می‌شود.", provider: "Twelve Data" }, 426);
    }

    return json({ error: "مسیر پیدا نشد." }, 404);
  },
};
