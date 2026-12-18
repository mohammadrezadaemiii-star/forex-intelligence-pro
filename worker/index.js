const aiRateBuckets = new Map();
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
    if (url.pathname === "/health") return json({ ok: true, provider: "SiftingIO", configured: Boolean(env.SIFTING_API_KEY), aiConfigured: Boolean(env.AI || env.GEMINI_API_KEY), aiProvider: env.AI ? "Cloudflare Workers AI" : env.GEMINI_API_KEY ? "Gemini" : "not_configured" });
    if (url.pathname === "/history" || url.pathname === "/quote" || url.pathname === "/signals" || url.pathname === "/calendar") {
      if (!env.SIFTING_API_KEY) return json({ error: "کلید سرویس داده روی Worker تنظیم نشده است." }, 503);
      let endpoint;
      const symbolInput=url.searchParams.get("symbol")||"";
      if(url.pathname==="/calendar"){
        const params=new URLSearchParams();
        for(const key of ["from","to","country","impact","agency","limit"])if(url.searchParams.has(key))params.set(key,url.searchParams.get(key));
        endpoint=`https://api.sifting.io/v1/fnd/economic-calendar?${params}`;
      }else{
        const resolved=resolveSymbol(symbolInput);
        if(!resolved)return json({error:"این نماد در فید داده پشتیبانی نمی‌شود."},400);
        if(url.pathname==="/quote") endpoint=`https://api.sifting.io/v1/last/quote/${resolved.venue}/${resolved.symbol}`;
        else if(url.pathname==="/signals"){
          const interval=url.searchParams.get("interval")||"1h";
          if(!allowedIntervals.has(interval))return json({error:"تایم‌فریم سیگنال پشتیبانی نمی‌شود."},400);
          const limit=Math.max(1,Math.min(10,Number(url.searchParams.get("limit"))||1));
          endpoint=`https://api.sifting.io/v1/hist/${resolved.venue}/${resolved.symbol}/signals?${new URLSearchParams({interval,limit:String(limit)})}`;
        }else{
          const interval=url.searchParams.get("interval")||"1h";
          if(!allowedIntervals.has(interval))return json({error:"تایم‌فریم پشتیبانی نمی‌شود."},400);
          const limit=Math.max(60,Math.min(1000,Number(url.searchParams.get("limit"))||500));
          const params=new URLSearchParams({start:startDate(interval),interval,limit:String(limit)});
          endpoint=`https://api.sifting.io/v1/hist/${resolved.venue}/${resolved.symbol}/bars?${params}`;
        }
      }
      try{
        const upstream=await fetch(endpoint,{headers:{"X-API-Key":env.SIFTING_API_KEY,"Accept":"application/json","Accept-Encoding":"gzip"}});
        const body=await upstream.text();
        if(!upstream.ok)return json({error:`SiftingIO پاسخ ${upstream.status} داد.`,detail:body.slice(0,400)},upstream.status);
        return new Response(body,{status:200,headers:{...corsHeaders,"Content-Type":"application/json; charset=utf-8"}});
      }catch(error){return json({error:error.message||"خطا در اتصال به ارائه‌دهنده داده."},502);}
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
        return json({items:(data.articles||[]).map(x=>({title:x.title,summary:x.seendate?x.seendate:"",url:x.url,publishedAt:(()=>{const m=String(x.seendate||"").match(/^(\\d{4})(\\d{2})(\\d{2})T(\\d{2})(\\d{2})(\\d{2})Z$/);return m?new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]),Number(m[6]))).toISOString():x.seendate;})(),source:x.domain})),available:true});
      }catch{return json({items:[],available:false,error:"News source unavailable."},200);}
    }

    if(url.pathname==="/ai-analysis"&&request.method==="POST"){
      const authHeader=request.headers.get("Authorization")||"";
      if(!authHeader.startsWith("Bearer "))return json({error:"برای استفاده از تحلیل هوشمند باید وارد حساب کاربری شوی."},401);
      const authCheck=await fetch("https://jpapaabbgfbocivqaryl.supabase.co/auth/v1/user",{headers:{Authorization:authHeader,"apikey":"sb_publishable_WuJQRjzeRVGSinS2e28W9Q_92bk2o0"}});
      if(!authCheck.ok)return json({error:"نشست کاربری معتبر نیست؛ دوباره وارد حساب شو."},401);
      const ip=request.headers.get("CF-Connecting-IP")||"unknown";
      const now=Date.now(),bucket=aiRateBuckets.get(ip)||{start:now,count:0};
      if(now-bucket.start>60000){bucket.start=now;bucket.count=0;}
      if(bucket.count>=5)return json({error:"برای جلوگیری از مصرف بیش از حد، حداکثر ۵ تحلیل هوشمند در دقیقه مجاز است."},429);
      bucket.count++;aiRateBuckets.set(ip,bucket);
      let input;
      try{input=await request.json();}catch{return json({error:"درخواست تحلیل معتبر نیست."},400);}
      const serialized=JSON.stringify(input);
      if(serialized.length>24000)return json({error:"حجم داده تحلیل بیش از حد مجاز است."},413);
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
      if (!env.SIFTING_API_KEY) return json({ error: "کلید سرویس داده روی Worker تنظیم نشده است." }, 503);
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return json({ error: "WebSocket upgrade required." }, 426);
      }
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      server.accept();
      const upstream = new WebSocket("wss://stream.sifting.io/ws/v1");
      const pending = [];
      let authenticated = false;

      upstream.addEventListener("open", () => {
        upstream.send(JSON.stringify({ op: "auth", key: env.SIFTING_API_KEY }));
      });
      upstream.addEventListener("message", event => {
        let frame;
        try { frame = JSON.parse(event.data); } catch { return; }
        if (frame.f === "ack" && frame.op === "auth") authenticated = true;
        if (frame.f === "error" && frame.code === "auth_failed") {
          try { server.send(JSON.stringify({ f: "error", code: "auth_failed", message: "کلید یا سطح دسترسی سرویس داده معتبر نیست." })); } catch {}
          try { server.close(1011, "upstream auth failed"); } catch {}
          return;
        }
        try { server.send(event.data); } catch {}
        if (authenticated && pending.length) {
          while (pending.length) upstream.send(pending.shift());
        }
      });
      upstream.addEventListener("close", () => { try { server.close(); } catch {} });
      upstream.addEventListener("error", () => { try { server.close(1011, "data provider connection failed"); } catch {} });
      server.addEventListener("message", event => {
        try {
          const message = JSON.parse(event.data);
          if (!message || !["subscribe", "unsubscribe", "ping"].includes(message.op)) return;
          if (message.op !== "ping") {
            if (!["fx", "com", "cex", "idx"].includes(message.product) || !Array.isArray(message.symbols) ||
                message.symbols.length > 5 || !message.symbols.every(s => typeof s === "string" && /^[A-Z0-9]{3,15}$/.test(s))) return;
          }
          const encoded = JSON.stringify(message);
          if (authenticated && upstream.readyState === WebSocket.OPEN) upstream.send(encoded);
          else pending.push(encoded);
        } catch {}
      });
      server.addEventListener("close", () => { try { upstream.close(); } catch {} });
      server.addEventListener("error", () => { try { upstream.close(); } catch {} });
      return new Response(null, { status: 101, webSocket: client });
    }

    return json({ error: "مسیر پیدا نشد." }, 404);
  },
};
