const aiRateBuckets = new Map();
const newsCache = new Map();
// Per-isolate cache and in-flight de-duplication keep dashboard panels from
// spending one Twelve Data credit for the same symbol/timeframe repeatedly.
const marketDataCache = new Map();
const marketDataInflight = new Map();
let providerMinute = { start: Date.now(), count: 0 };
function marketCacheTtl(path, interval) {
  if (path === "/quote") return 5000;
  return ({ "1min": 15000, "5min": 30000, "15min": 60000, "1h": 180000, "4h": 300000, "1day": 900000, "1week": 1800000 })[interval] || 60000;
}

function biquoteSymbol(raw) {
  if (raw.startsWith("FX:")) return raw.slice(3).replace("/", "").toUpperCase();
  if (raw === "OANDA:XAUUSD") return "XAUUSD";
  if (raw === "OANDA:XAGUSD") return "XAGUSD";
  if (raw.startsWith("BINANCE:")) return raw.slice(8).toUpperCase().replace(/USDT$/, "USD");
  if (raw.startsWith("INDEX:")) return ({ "INDEX:SPX":"US500", "INDEX:NDX":"USTEC", "INDEX:DJI":"US30", "INDEX:FTSE":"UK100", "INDEX:DAX":"DE30", "INDEX:N225":"JP225" })[raw] || null;
  return null;
}

async function fetchBiquoteFallback(path, ticker, requestedInterval, limit) {
  if (!ticker) return null;
  try {
    let endpoint;
    if (path === "/quote") {
      endpoint = "https://biquote.io/api/" + encodeURIComponent(ticker) + "?allowStale=true";
    } else {
      const interval = ({ "1m":"1m", "5m":"5m", "15m":"15m", "30m":"30m", "1h":"1h", "4h":"4h", "1d":"1d" })[requestedInterval];
      if (!interval) return null;
      const params = new URLSearchParams({ interval, limit: String(Math.max(1, Math.min(1000, limit || 300))) });
      endpoint = "https://biquote.io/api/" + encodeURIComponent(ticker) + "/ohlc?" + params;
    }
    const upstream = await fetch(endpoint, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(path === "/quote" ? 3500 : 9000) });
    const body = await upstream.json();
    if (!upstream.ok) return null;
    if (path === "/quote") {
      const price = Number(body?.mid ?? (Number(body?.bid) > 0 && Number(body?.ask) > 0 ? (Number(body.bid) + Number(body.ask)) / 2 : NaN));
      if (!(price > 0) || !Number.isFinite(price)) return null;
      const timestamp = body?.timestamp || body?.lastQuoteAt || null;
      const timestampKnown = Boolean(timestamp);
      return json({
        p: price, price, t: timestamp, timestamp,
        source: "Biquote REST", provider: "Biquote",
        bid: Number(body?.bid) || price, ask: Number(body?.ask) || price,
        marketState: body?.marketState || "unknown",
        // Never make an old or undated snapshot look live by assigning now().
        stale: Boolean(body?.stale) || !timestampKnown,
        quoteAgeSeconds: Number(body?.quoteAgeSeconds) || (timestampKnown ? 0 : 999999)
      });
    }
    const bars = Array.isArray(body?.bars) ? body.bars : [];
    const data = bars.map(row => ({
      t: Math.floor(Date.parse(row.openTime) / 1000),
      o: Number(row.open), h: Number(row.high), l: Number(row.low),
      c: Number(row.close), v: Number(row.volume ?? row.tickVolume ?? 0)
    })).filter(row => Number.isFinite(row.t) && [row.o,row.h,row.l,row.c].every(Number.isFinite) && row.h >= row.l)
      .sort((a,b) => a.t - b.t);
    if (!data.length) return null;
    return json({ data, provider: "Biquote", meta: { symbol: ticker, interval: requestedInterval }, stale: false });
  } catch {
    return null;
  }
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
  if (raw.startsWith("INDEX:")) {
    const symbol = ({ "INDEX:SPX":"US500", "INDEX:NDX":"USTEC", "INDEX:DJI":"US30", "INDEX:FTSE":"UK100", "INDEX:DAX":"DE30", "INDEX:N225":"JP225" })[raw];
    return symbol ? { venue: "indices", symbol, product: "idx" } : null;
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
      provider: "Twelve Data with Biquote fallback",
      primaryConfigured: Boolean(env.TWELVE_DATA_API_KEY || env.SIFTING_API_KEY),
      fallbackProvider: "Biquote",
      fallbackRequiresApiKey: false,
      aiConfigured: Boolean(env.AI || env.GEMINI_API_KEY),
      aiProvider: env.AI ? "Cloudflare Workers AI (GLM-4.7-Flash)" : env.GEMINI_API_KEY ? "Gemini 2.5 Flash" : "not_configured"
    });

    // Twelve Data REST proxy. The old SIFTING_API_KEY binding is accepted
    // temporarily because the user replaced its value with the Twelve Data key.
    if (url.pathname === "/calendar") {
      const legacyMap = { US:"USD", EU:"EUR", GB:"GBP", JP:"JPY", CH:"CHF", AU:"AUD", CA:"CAD", NZ:"NZD", CN:"CNY" };
      const currencies = [...new Set((url.searchParams.get("currency") || url.searchParams.get("country") || "USD")
        .split(",").map(x => x.trim().toUpperCase()).filter(Boolean).map(x => legacyMap[x] || x)
        .filter(x => ["USD","EUR","GBP","JPY","AUD","NZD","CAD","CHF","CNY"].includes(x)))].sort();
      const impactFilter = (url.searchParams.get("impact") || "high").toLowerCase();
      const dayKey = new Date().toISOString().slice(0,10);
      const cacheKey = new Request(new URL("/_cache/calendar-v2/" + (currencies.join("-") || "all") + "/" + impactFilter + "/" + dayKey, url.origin).toString());
      const now = Date.now();
      let cached = null;
      try {
        cached = await caches.default.match(cacheKey);
        if (cached) {
          const cachedAt = Number(cached.headers.get("X-Calendar-Cached-At") || 0);
          if (cachedAt && now - cachedAt < 3 * 60 * 1000) {
            const cachedBody=await cached.clone().json().catch(()=>null);
            if(cachedBody)return json({...cachedBody,cached:true,cacheAgeMs:now-cachedAt},200);
          }
        }
      } catch {}
      let raw = null, calendarProvider = "", providerErrors = [];
      // Primary: a public multi-currency calendar with actual, forecast and previous values.
      try {
        const params = new URLSearchParams({ currency: currencies.join(","), impact: impactFilter || "high", days: "8", format: "json" });
        const upstream = await fetch("https://showmytrades.com/api/public/calendar/v1?" + params, {
          headers: { Accept: "application/json", "User-Agent": "ForexIntelligencePro/1.0" },
          signal: AbortSignal.timeout(9000)
        });
        if (!upstream.ok) throw new Error("ShowMyTrades HTTP " + upstream.status);
        const payload = await upstream.json();
        if (!Array.isArray(payload?.events)) throw new Error("ShowMyTrades returned an invalid calendar.");
        raw = payload.events.map(e => ({
          id: e.id, date: e.time || (e.ts ? new Date(Number(e.ts) * 1000).toISOString() : null),
          country: e.currency, currency: e.currency, title: e.title, impact: e.impact,
          actual: e.actual === "" ? null : e.actual, forecast: e.forecast === "" ? null : e.forecast,
          previous: e.previous === "" ? null : e.previous, status: e.status, confidence: e.confidence,
          time_mode: e.status === "tentative" ? "tentative" : "exact"
        }));
        calendarProvider = "ShowMyTrades Economic Calendar";
      } catch (error) { providerErrors.push(String(error?.message || "ShowMyTrades unavailable")); }
      // Secondary provider: Forex Factory weekly feed.
      if (!raw) {
        try {
          const upstream = await fetch("https://nfs.faireconomy.media/ff_calendar_thisweek.json", {
            headers: { Accept: "application/json", "User-Agent": "ForexIntelligencePro/1.0" }, signal: AbortSignal.timeout(8000)
          });
          if (!upstream.ok) throw new Error("Forex Factory HTTP " + upstream.status);
          const payload = await upstream.json();
          if (!Array.isArray(payload)) throw new Error("Forex Factory returned an invalid calendar.");
          raw = payload;
          calendarProvider = "Forex Factory";
        } catch (error) { providerErrors.push(String(error?.message || "Forex Factory unavailable")); }
      }
      // Last resort: TradingView calendar for the currencies' countries.
      if (!raw) {
        try {
          const countryMap = { USD:"US", EUR:"EU", GBP:"GB", JPY:"JP", AUD:"AU", NZD:"NZ", CAD:"CA", CHF:"CH", CNY:"CN" };
          const countries = (currencies.length ? currencies : ["USD"]).map(x => countryMap[x]).filter(Boolean);
          const minDate = new Date(now - 86400000).toISOString().slice(0,10);
          const maxDate = new Date(now + 8 * 86400000).toISOString().slice(0,10);
          const fallback = await fetch("https://economic-calendar.tradingview.com/events", {
            method: "POST",
            headers: { Accept: "application/json", "Content-Type": "application/json", "Origin": "https://www.tradingview.com" },
            body: JSON.stringify({ countries, minDate, maxDate, minImportance: 1 }),
            signal: AbortSignal.timeout(8000)
          });
          if (!fallback.ok) throw new Error("TradingView calendar HTTP " + fallback.status);
          const payload = await fallback.json();
          const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.result) ? payload.result : Array.isArray(payload?.events) ? payload.events : [];
          if (!rows.length) throw new Error("TradingView returned no calendar records.");
          raw = rows.map(event => ({
            date: event.date || event.datetime || event.timestamp, country: event.country || event.currency || "USD",
            currency: event.currency || event.country || "USD", title: event.title || event.name || event.event,
            impact: (() => { const level = String(event.importance ?? event.impact ?? "").toLowerCase(); return Number(level) >= 3 || level.includes("high") ? "high" : Number(level) === 2 || level.includes("medium") ? "medium" : "low"; })(),
            actual: event.actual ?? null, forecast: event.forecast ?? null, previous: event.previous ?? null
          }));
          calendarProvider = "TradingView Economic Calendar";
        } catch (error) { providerErrors.push(String(error?.message || "TradingView unavailable")); }
      }
      if (!raw) {
        if (cached) {
          const cachedBody=await cached.clone().json().catch(()=>null);
          const cachedAt=Number(cached.headers.get("X-Calendar-Cached-At")||0);
          if(cachedBody)return json({...cachedBody,stale:true,cacheAgeMs:cachedAt?now-cachedAt:null},200);
        }
        return json({ events: [], available: false, error: providerErrors.join("; ").slice(0,260), provider: "ShowMyTrades / Forex Factory / TradingView" }, 200);
      }
      const from = Date.parse(url.searchParams.get("from") || new Date(now - 6 * 3600000).toISOString());
      const to = Date.parse(url.searchParams.get("to") || new Date(now + 8 * 86400000).toISOString());
      const events = raw.map((event, index) => {
        const dateValue = event?.date || event?.datetime || event?.scheduled_at || event?.time;
        const timestamp = typeof dateValue === "number" ? (dateValue < 1e12 ? dateValue * 1000 : dateValue) : Date.parse(dateValue);
        if (!Number.isFinite(timestamp)) return null;
        const currency = String(event?.currency || event?.country || "").toUpperCase();
        const rawImpact = String(event?.impact || "").toLowerCase();
        const impact = rawImpact.includes("high") || rawImpact === "red" ? "high"
          : rawImpact.includes("medium") || rawImpact === "orange" ? "medium"
          : rawImpact.includes("low") || rawImpact === "yellow" ? "low" : "none";
        const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(dateValue));
        return {
          id: String(event?.id || event?.event_id || [dateValue, currency, event?.title, index].join("-")),
          name: String(event?.title || event?.name || "Economic event"),
          currency, country: currency, countryCode: currency, impact,
          scheduled_at: new Date(timestamp).toISOString(),
          time_mode: event?.time_mode || (dateOnly ? "date" : "exact"),
          forecast: event?.forecast ?? null, previous: event?.previous ?? null, actual: event?.actual ?? null,
          status: event?.status || "scheduled", confidence: event?.confidence || null, source: calendarProvider
        };
      }).filter(Boolean).filter(event => {
        const time = Date.parse(event.scheduled_at);
        if (Number.isFinite(from) && time < from - 6 * 3600000) return false;
        if (Number.isFinite(to) && time > to + 86400000) return false;
        if (impactFilter && impactFilter !== "all" && !impactFilter.split(",").includes(event.impact)) return false;
        if (currencies.length && !currencies.includes(event.currency)) return false;
        return true;
      }).sort((a,b) => Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at)).slice(0,100);
      const response = json({ events, available: true, provider: calendarProvider, updatedAt: new Date(now).toISOString(), attribution: calendarProvider === "ShowMyTrades Economic Calendar" ? { text:"Economic calendar by ShowMyTrades", url:"https://showmytrades.com/tools/economic-calendar" } : null });
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", "public, max-age=300, s-maxage=600");
      headers.set("X-Calendar-Cached-At", String(now));
      const cacheable = new Response(response.body, { status: 200, headers });
      try { await caches.default.put(cacheKey, cacheable.clone()); } catch {}
      return cacheable;
    }

    if (url.pathname === "/history" || url.pathname === "/quote" || url.pathname === "/signals") {
      const apiKey = env.TWELVE_DATA_API_KEY || env.SIFTING_API_KEY;
      const raw = url.searchParams.get("symbol") || "";
      let symbol = "";
      const ticker = biquoteSymbol(raw);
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
      } else if (raw.startsWith("INDEX:")) {
        const indexMap = { "INDEX:SPX":"US500", "INDEX:NDX":"USTEC", "INDEX:DJI":"US30", "INDEX:FTSE":"UK100", "INDEX:DAX":"DE30", "INDEX:N225":"JP225" };
        symbol = indexMap[raw] || "";
        if (!symbol) return json({ error: "نماد شاخص معتبر نیست." }, 400);
      } else return json({ error: "این نماد در اتصال داده بازار پشتیبانی نمی‌شود." }, 400);

      if (url.pathname === "/signals") return json({ data: [], provider: "calculated client indicators" });
      const params = new URLSearchParams({ symbol, timezone: "UTC" });
      const headers = { Accept: "application/json" };
      if (apiKey) headers.Authorization = "apikey " + apiKey;
      let endpoint;
      if (url.pathname === "/quote") {
        endpoint = "https://api.twelvedata.com/quote?" + params;
      } else {
        const requested = url.searchParams.get("interval") || "1h";
        const intervalMap = { "1m": "1min", "5m": "5min", "15m": "15min", "30m": "30min", "1h": "1h", "4h": "4h", "1d": "1day", "1w": "1week" };
        const interval = intervalMap[requested];
        if (!interval) return json({ error: "تایم‌فریم پشتیبانی نمی‌شود." }, 400);
        const limit = Math.max(60, Math.min(500, Number(url.searchParams.get("limit")) || 300));
        params.set("interval", interval);
        params.set("outputsize", String(limit));
        params.set("order", "ASC");
        endpoint = "https://api.twelvedata.com/time_series?" + params;
      }
      const cacheKey = url.pathname + "|" + symbol + "|" + (url.searchParams.get("interval") || "") + "|" + (url.searchParams.get("limit") || "");
      const ttl = marketCacheTtl(url.pathname, url.searchParams.get("interval") || "");
      const edgeCacheKey = new Request(new URL("/_market_cache" + url.pathname + "?" + new URLSearchParams({ symbol, interval: url.searchParams.get("interval") || "", limit: url.searchParams.get("limit") || "" }), url.origin).toString());
      let cached = marketDataCache.get(cacheKey) || null;
      // Cloudflare Cache API is shared at the edge and survives Worker isolate
      // changes, unlike a module-level Map. This prevents page refreshes and
      // parallel panels from repeatedly spending Twelve Data credits.
      let edgeCached = null;
      try {
        edgeCached = await caches.default.match(edgeCacheKey);
        if (edgeCached) {
          const cachedAt = Number(edgeCached.headers.get("X-Market-Cached-At") || 0);
          const body = await edgeCached.clone().json();
          if (body && cachedAt) {
            cached = { at: cachedAt, body };
            marketDataCache.set(cacheKey, cached);
            if (Date.now() - cachedAt < ttl) return json(body, 200);
          }
        }
      } catch {}
      if (cached && Date.now() - cached.at < ttl) return json(cached.body, 200);
      if (marketDataInflight.has(cacheKey)) {
        const shared = await marketDataInflight.get(cacheKey);
        return json(shared.body, shared.status);
      }
      const now = Date.now();
      if (now - providerMinute.start >= 60000) providerMinute = { start: now, count: 0 };
      if (apiKey && providerMinute.count >= 7) {
        const fallback = await fetchBiquoteFallback(url.pathname, ticker, url.searchParams.get("interval") || "1h", Number(url.searchParams.get("limit")) || 300);
        if (fallback) return fallback;
        if (cached) return json({ ...cached.body, stale: true, cacheAgeMs: now - cached.at }, 200);
        return json({ error: "سقف درخواست Twelve Data پر شده و منبع جایگزین نیز فعلاً پاسخ معتبر نداد.", provider: "Twelve Data / Biquote", providerCode: 429, detail: "Primary provider request guard reached; fallback unavailable." }, 429);
      }
      if (apiKey) providerMinute.count++;
      const pending = (async () => {
      try {
        // Quotes are latency-sensitive: try the no-key Biquote feed first.
        // Historical candles continue to use Twelve Data as primary.
        let fastQuoteChecked = false;
        if (url.pathname === "/quote") {
          fastQuoteChecked = true;
          const fastQuote = await fetchBiquoteFallback("/quote", ticker, "1h", 1);
          if (fastQuote) return fastQuote;
        }
        if (!apiKey) {
          const fallback = fastQuoteChecked ? null : await fetchBiquoteFallback(url.pathname, ticker, url.searchParams.get("interval") || "1h", Number(url.searchParams.get("limit")) || 300);
          if (fallback) return fallback;
          return json({ error: "کلید Twelve Data تنظیم نشده و Biquote نیز فعلاً داده معتبری برای این نماد ندارد.", provider: "Biquote", providerCode: 503 }, 503);
        }
        const upstream = await fetch(endpoint, { headers, signal: AbortSignal.timeout(10000) });
        const body = await upstream.json();
        if (!upstream.ok || body?.status === "error" || body?.code) {
          const providerCode = Number(body?.code);
          const status = providerCode === 400 ? 400
            : providerCode === 401 ? 401
            : providerCode === 403 ? 403
            : providerCode === 404 ? 404
            : providerCode === 429 ? 429
            : !upstream.ok ? upstream.status : 502;
          if ([429, 500, 502, 503, 504].includes(status)) {
            const fallback = await fetchBiquoteFallback(url.pathname, ticker, url.searchParams.get("interval") || "1h", Number(url.searchParams.get("limit")) || 300);
            if (fallback) return fallback;
          }
          return json({
            error: "Twelve Data پاسخ معتبر نداد و تلاش برای منبع جایگزین نیز موفق نبود.",
            detail: String(body?.message || body?.description || ("Provider error " + (body?.code || upstream.status))).slice(0, 350),
            provider: "Twelve Data / Biquote",
            providerCode: Number.isFinite(providerCode) ? providerCode : null
          }, status);
        }
        if (url.pathname === "/quote") {
          const price = Number(body?.close ?? body?.price);
          if (!Number.isFinite(price) || price <= 0) return json({ error: "قیمت معتبر از Twelve Data دریافت نشد.", detail: "No valid quote price." }, 502);
          const timestamp = body?.last_quote_at || body?.timestamp || body?.datetime || null;
          const timestampKnown = Boolean(timestamp);
          return json({
            p: price, price, t: timestamp, timestamp, source: "Twelve Data REST",
            marketState: body?.is_market_open === false ? "closed" : "open",
            stale: !timestampKnown || body?.is_market_open === false,
            quoteAgeSeconds: timestampKnown ? undefined : 999999
          });
        }
        const values = Array.isArray(body?.values) ? body.values : [];
        const data = values.map(row => ({
          t: Math.floor(Date.parse(row.datetime) / 1000),
          o: Number(row.open), h: Number(row.high), l: Number(row.low), c: Number(row.close), v: Number(row.volume || 0)
        })).filter(row => Number.isFinite(row.t) && [row.o,row.h,row.l,row.c].every(Number.isFinite));
        if (!data.length) return json({ error: "داده کندل از Twelve Data دریافت نشد.", detail: String(body?.message || "No candle data returned.") }, 502);
        return json({ data, provider: "Twelve Data", meta: body.meta || {} });
      } catch (error) {
        const fallback = await fetchBiquoteFallback(url.pathname, ticker, url.searchParams.get("interval") || "1h", Number(url.searchParams.get("limit")) || 300);
        if (fallback) return fallback;
        return json({ error: "ارتباط با Twelve Data برقرار نشد و Biquote نیز فعلاً داده معتبر نداد.", detail: error?.message || "Network error", provider: "Twelve Data / Biquote" }, 502);
      }
      })();
      marketDataInflight.set(cacheKey, pending);
      try {
        const result = await pending;
        // Only successful payloads are cached. Cache the normalized JSON body.
        const body = await result.clone().json().catch(() => null);
        if (result.ok && body) {
          const cachedAt = Date.now();
          marketDataCache.set(cacheKey, { at: cachedAt, body });
          try {
            const edgeResponse = json(body, 200);
            const edgeHeaders = new Headers(edgeResponse.headers);
            edgeHeaders.set("Cache-Control", "public, max-age=" + Math.max(1, Math.floor(ttl / 1000)));
            edgeHeaders.set("X-Market-Cached-At", String(cachedAt));
            await caches.default.put(edgeCacheKey, new Response(edgeResponse.body, { status: 200, headers: edgeHeaders }));
          } catch {}
        }
        if (!result.ok && cached) return json({ ...cached.body, stale: true, cacheAgeMs: Date.now() - cached.at }, 200);
        return result;
      } finally {
        marketDataInflight.delete(cacheKey);
      }
    }
    if(url.pathname==="/news/market"){
      const rawSymbol=(url.searchParams.get("symbol")||"").toUpperCase();
      const symbol=rawSymbol.replace(/^(FX:|OANDA:|BINANCE:|INDEX:)/,"").replace(/[^A-Z0-9]/g,"");
      const terms={
        EURUSD:"euro OR EURUSD OR dollar OR ECB OR Federal Reserve", GBPUSD:"pound OR GBPUSD OR sterling OR Bank of England",
        USDJPY:"yen OR USDJPY OR Bank of Japan OR BOJ", USDCHF:"Swiss franc OR USDCHF OR Swiss National Bank",
        AUDUSD:"Australian dollar OR AUDUSD OR Reserve Bank of Australia", USDCAD:"Canadian dollar OR USDCAD OR Bank of Canada OR crude oil",
        NZDUSD:"New Zealand dollar OR NZDUSD OR Reserve Bank of New Zealand", EURGBP:"euro pound OR EURGBP OR ECB OR Bank of England",
        EURJPY:"euro yen OR EURJPY OR ECB OR Bank of Japan", GBPJPY:"pound yen OR GBPJPY OR Bank of England OR Bank of Japan",
        XAUUSD:"gold OR XAUUSD OR bullion", XAGUSD:"silver OR XAGUSD", BTCUSDT:"bitcoin OR BTC OR cryptocurrency",
        ETHUSDT:"ethereum OR ETH OR cryptocurrency", BNBUSDT:"BNB OR Binance", SOLUSDT:"Solana OR SOL",
        XRPUSDT:"XRP OR Ripple", ADAUSDT:"Cardano OR ADA cryptocurrency", DOGEUSDT:"Dogecoin OR DOGE",
        AVAXUSDT:"Avalanche OR AVAX blockchain", LINKUSDT:"Chainlink OR LINK crypto", LTCUSDT:"Litecoin OR LTC",
        TRXUSDT:"TRON OR TRX cryptocurrency", SPX:"S&P 500 OR US equities OR Federal Reserve",
        NDX:"Nasdaq 100 OR technology stocks", DJI:"Dow Jones OR US stocks", FTSE:"FTSE 100 OR UK stocks",
        DAX:"DAX 40 OR German stocks", N225:"Nikkei 225 OR Japan stocks"
      };
      if(!symbol)return json({items:[],available:false,error:"A market symbol is required."},400);
      const cacheKey="news:"+symbol;
      const cached=newsCache.get(cacheKey);
      if(cached&&Date.now()-cached.at<60000)return json({...cached.body,cached:true,cacheAgeMs:Date.now()-cached.at});
      const isCryptoPair = rawSymbol.startsWith("BINANCE:") || symbol.endsWith("USDT");
      const cryptoBase = isCryptoPair ? symbol.replace(/USDT$/, "") : "";
      const query=terms[symbol]||(isCryptoPair
        ? `${cryptoBase} OR ${cryptoBase} token OR ${cryptoBase} cryptocurrency OR crypto market`
        : symbol);
      const params=new URLSearchParams({query:`(${query}) market finance`,mode:"ArtList",format:"json",maxrecords:String(Math.min(8,Number(url.searchParams.get("maxResults"))||8)),sort:"DateDesc",timespan:"24h"});
      let items=[];
      let primaryError="";
      try{
        const response=await fetch(`https://api.gdeltproject.org/api/v2/doc/doc?${params}`,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(8000)});
        if(!response.ok)throw new Error("GDELT HTTP "+response.status);
        const data=await response.json();
        items=(data.articles||[]).map(x=>({title:x.title,summary:"",url:x.url,publishedAt:(()=>{const m=String(x.seendate||"").match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);return m?new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]),Number(m[6]))).toISOString():x.seendate;})(),source:x.domain})).filter(x=>x.title&&x.url);
      }catch(error){primaryError=String(error?.message||"GDELT unavailable");}
      let provider="GDELT";
      if(!items.length){
        try{
          const yahooQuery=encodeURIComponent(query.split(" OR ")[0].replace(/[()]/g,"")+" market");
          const fallback=await fetch(`https://query1.finance.yahoo.com/v1/finance/search?q=${yahooQuery}&newsCount=8&quotesCount=0`,{headers:{Accept:"application/json","User-Agent":"Mozilla/5.0 ForexIntelligencePro/1.0"},signal:AbortSignal.timeout(8000)});
          if(!fallback.ok)throw new Error("Yahoo Finance news HTTP "+fallback.status);
          const data=await fallback.json();
          items=(data.news||[]).map(x=>({title:x.title,summary:x.summary||"",url:x.link||x.canonicalUrl?.url,publishedAt:x.providerPublishTime?new Date(Number(x.providerPublishTime)*1000).toISOString():null,source:x.publisher||x.provider?.displayName||"Yahoo Finance"})).filter(x=>x.title&&x.url).slice(0,8);
          provider="Yahoo Finance";
        }catch(fallbackError){
          const rssQuery=encodeURIComponent(query.split(" OR ")[0].replace(/[()]/g,"")+" market");
          try{
            const rss=await fetch("https://news.google.com/rss/search?q="+rssQuery+"&hl=en-US&gl=US&ceid=US:en",{headers:{Accept:"application/rss+xml, application/xml, text/xml"},signal:AbortSignal.timeout(8000)});
            if(!rss.ok)throw new Error("Google News RSS HTTP "+rss.status);
            const xml=await rss.text();
            const decode=value=>String(value||"").replace(/<!\[CDATA\[|\]\]>/g,"").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").trim();
            items=[...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0,8).map(match=>{
              const field=name=>decode(match[1].match(new RegExp("<"+name+">([\\s\\S]*?)</"+name+">","i"))?.[1]||"");
              return {title:field("title"),url:field("link"),publishedAt:field("pubDate")?new Date(field("pubDate")).toISOString():null,source:field("source")||"Google News"};
            }).filter(item=>item.title&&item.url);
            if(!items.length)throw new Error("Google News RSS returned no articles");
            provider="Google News";
          }catch(rssError){
            if(cached)return json({...cached.body,stale:true,cacheAgeMs:Date.now()-cached.at});
            return json({items:[],available:false,error:(primaryError+"; Yahoo: "+String(fallbackError?.message||"unavailable")+"; Google News: "+String(rssError?.message||"unavailable")).slice(0,260),provider:"GDELT / Yahoo Finance / Google News"},200);
          }
        }
      }
      const body={items:items.slice(0,8),available:true,provider,updatedAt:new Date().toISOString()};
      newsCache.set(cacheKey,{at:Date.now(),body});
      return json(body);
    }

    if(url.pathname==="/ai-analysis"&&request.method==="POST"){
      const authHeader=request.headers.get("Authorization")||"";
      if(!authHeader.startsWith("Bearer "))return json({error:"درخواست به Worker بدون توکن ورود رسیده است.",authCode:"MISSING_BEARER_TOKEN"},401);
      const authCheck=await fetch("https://jpapaabbgfbocivqaryl.supabase.co/auth/v1/user",{headers:{Authorization:authHeader,"apikey":"sb_publishable_WuJQRjzeRVGSinS2e28W9Q_92bk2oD0"}});
      if(!authCheck.ok){console.error("AI_AUTH_REJECTED", {status:authCheck.status});return json({error:"Supabase توکن ورود ارسالی را نپذیرفت.",authCode:"SUPABASE_TOKEN_REJECTED",authStatus:authCheck.status},401);}
      const authenticatedUser=await authCheck.json().catch(()=>null);
      const isOwner=(authenticatedUser?.email||"").trim().toLowerCase()==="mohammadrezadaemiii@gmail.com";
      if(!isOwner){
        const accessUrl="https://jpapaabbgfbocivqaryl.supabase.co/rest/v1/user_feature_access?select=feature_code&user_id=eq."+encodeURIComponent(authenticatedUser?.id||"")+"&feature_code=eq.ai_analysis&enabled=eq.true";
        const accessResponse=await fetch(accessUrl,{headers:{Authorization:authHeader,"apikey":atob("ZXlKaGJHY2lPaUpJVXpJMU5pSXNJblI1Y0NJNklrcFhWQ0o5LmV5SnBjM01pT2lKemRYQmhZbUZ6WlNJc0luSmxaaUk2SW1wd1lYQmhZV0ppWjJaaWIyTnBkbkZoY25sc0lpd2ljbTlzWlNJNkltRnViMjRpTENKcFlYUWlPakUzT1RjME5ERTFNelFzSW1WNGNDSTZNakV4TXpBeE56VXpOSDAuV00zTGhTMkxVTnd4QnlhVE9oc3VHYXpNZjNVX0NEMDAxdXpWaGIzTVl5OA==")}});
        if(!accessResponse.ok){console.error("AI_FEATURE_ACCESS_CHECK_FAILED",{status:accessResponse.status});return json({error:"بررسی مجوز این قابلیت ناموفق بود؛ دوباره تلاش کن."},503);}
        const accessRows=await accessResponse.json().catch(()=>[]);
        if(!Array.isArray(accessRows)||accessRows.length===0)return json({error:"این قابلیت برای حساب شما فعال نیست. برای دریافت دسترسی با مدیر سایت تماس بگیر.",code:"FEATURE_LOCKED"},403);
      }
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
      const system="You are a cautious quantitative market research analyst. Analyze only supplied market data. Never invent prices, events, indicators, probabilities or sources. Distinguish facts from hypotheses. In fundamental_context, explicitly synthesize supplied economic events (currency, actual vs forecast vs previous, timing and impact) and market headlines (source and publication time) with the technical view. Do not treat every above-forecast release as bullish: interpret the indicator type and affected currency, and state when the effect is ambiguous. Separate scheduled event risk from directional fundamental bias. For crypto instruments (category crypto/رمزارز or symbols beginning BINANCE:), make the analysis explicitly crypto-aware: assess the selected coin's own headlines and any supplied token/network, exchange, regulatory, security, ETF/institutional-flow, liquidity or supply/unlock information; discuss Bitcoin market direction or dominance, stablecoin/liquidity conditions, and derivatives funding/open interest ONLY when such data is actually supplied. Do not imply these metrics were checked when they are absent. Treat US macro events as broad liquidity/risk context for crypto, not as direct coin-specific events. State clearly which crypto-specific evidence is available and which is missing. If news/calendar data is missing, stale or incomplete, disclose that and do not fabricate a fundamental conclusion. In executive_summary and bull_case/bear_case, explain whether technical and fundamental/news evidence confirm or conflict. Output concise Persian (Farsi) JSON only, without markdown fences, with keys: executive_summary, trend_view, momentum_view, structure_view, volatility_risk, fundamental_context, bull_case, bear_case, invalidation, what_to_watch, confidence (low|medium|high). Do not provide guaranteed predictions or personalized financial advice. If data is stale or incomplete, explicitly say no trade.";
      const parseReport=(raw)=>{
        if(raw&&typeof raw==="object"&&!Array.isArray(raw))return raw;
        const text=String(raw||"").replace(/```(?:json)?/gi,"").trim();
        const first=text.indexOf("{");
        if(first<0)throw new Error("AI_EMPTY_OR_NON_JSON");
        let depth=0,inString=false,escaped=false;
        for(let i=first;i<text.length;i++){
          const ch=text[i];
          if(inString){if(escaped)escaped=false;else if(ch==="\\\\")escaped=true;else if(ch==='"')inString=false;continue;}
          if(ch==='"'){inString=true;continue;}
          if(ch==="{")depth++;
          if(ch==="}"&&--depth===0)return JSON.parse(text.slice(first,i+1));
        }
        throw new Error("AI_MALFORMED_JSON");
      };
      const extractText=(result)=>{
        if(result?.success===false||Array.isArray(result?.errors)&&result.errors.length){
          const e=result.errors?.[0];
          throw new Error(String(e?.message||e?.code||"Workers AI returned an unsuccessful result"));
        }
        const candidates=[
          result?.response,
          result?.result?.response,
          result?.choices?.[0]?.message?.content,
          result?.result?.choices?.[0]?.message?.content,
          result?.output?.choices?.[0]?.message?.content,
          result?.choices?.[0]?.text,
          result?.result?.output_text,
          result?.output_text,
          result?.output
        ];
        for(const value of candidates){
          if(typeof value==="string"&&value.trim())return value;
          if(Array.isArray(value)){
            const joined=value.map(part=>typeof part==="string"?part:part?.text||"").join("");
            if(joined.trim())return joined;
          }
        }
        console.error("AI_EMPTY_OUTPUT_SHAPE",{
          topLevelKeys:result&&typeof result==="object"?Object.keys(result).slice(0,20):[],
          resultKeys:result?.result&&typeof result.result==="object"?Object.keys(result.result).slice(0,20):[],
          choiceKeys:result?.choices?.[0]&&typeof result.choices[0]==="object"?Object.keys(result.choices[0]):[],
          messageKeys:result?.choices?.[0]?.message&&typeof result.choices[0].message==="object"?Object.keys(result.choices[0].message):[],
          finishReason:result?.choices?.[0]?.finish_reason||result?.choices?.[0]?.finishReason||null
        });
        return "";
      };
      try{
        let answer="",provider="",model="";
        let cloudflareFailure=null;
        if(env.AI){
          try{
            const result=await env.AI.run("@cf/zai-org/glm-4.7-flash",{
              messages:[{role:"system",content:system},{role:"user",content:serialized}],
              temperature:0.2,
              max_completion_tokens:4096,
              reasoning_effort:"low",
              chat_template_kwargs:{enable_thinking:false,clear_thinking:true}
            });
            answer=extractText(result);
            if(!answer.trim())throw new Error("GLM-4.7-Flash returned no final message content");
            provider="Cloudflare Workers AI";model="GLM-4.7 Flash";
          }catch(error){
            cloudflareFailure=error;
            console.error("AI_GLM_PRIMARY_FAILED",{message:String(error?.message||error).slice(0,240)});
          }
          // A non-reasoning model is the immediate fallback when GLM spends its
          // output budget on internal reasoning or returns an empty final message.
          if(!answer.trim()){
            try{
              const fallbackResult=await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast",{
                messages:[{role:"system",content:system},{role:"user",content:serialized}],
                temperature:0.2,
                max_completion_tokens:1800,
                response_format:{type:"json_object"}
              });
              answer=extractText(fallbackResult);
              if(!answer.trim())throw new Error("Llama 3.3 fallback returned an empty response");
              provider="Cloudflare Workers AI";model="Llama 3.3 70B (fallback)";
            }catch(error){
              console.error("AI_LLAMA_FALLBACK_FAILED",{message:String(error?.message||error).slice(0,240)});
              if(!cloudflareFailure)cloudflareFailure=error;
            }
          }
        }
        if(!answer.trim()&&env.GEMINI_API_KEY){
          try{
            const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key="+encodeURIComponent(env.GEMINI_API_KEY),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:"user",parts:[{text:serialized}]}],generationConfig:{responseMimeType:"application/json",temperature:0.2,maxOutputTokens:1400}})});
            const result=await response.json().catch(()=>({}));
            if(!response.ok)throw new Error(String(result?.error?.message||"Gemini HTTP "+response.status).slice(0,240));
            answer=result?.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"";
            if(!answer.trim())throw new Error("Gemini returned an empty response");
            provider="Google Gemini";model="Gemini 2.5 Flash";
          }catch(error){
            console.error("AI_GEMINI_FALLBACK_FAILED",{message:String(error?.message||error).slice(0,240)});
            if(!cloudflareFailure)cloudflareFailure=error;
          }
        }
        if(!answer.trim()){
          if(!env.AI&&!env.GEMINI_API_KEY)return json({error:"موتور هوش مصنوعی روی Worker پیکربندی نشده است.",code:"AI_NOT_CONFIGURED",detail:"Workers AI binding and Gemini fallback are both unavailable."},503);
          console.error("AI_INFERENCE_FAILED",{message:String(cloudflareFailure?.message||"No provider returned text").slice(0,300)});
          return json({error:"سرویس مدل هوش مصنوعی نتوانست پاسخ تولید کند.",code:"AI_INFERENCE_FAILED",detail:String(cloudflareFailure?.message||"Empty model response").slice(0,240)},502);
        }
        let report;
        try{report=parseReport(answer);}catch(error){
          console.error("AI_OUTPUT_INVALID",{message:String(error?.message||error)});
          return json({error:"مدل پاسخ داد، اما قالب گزارش قابل پردازش نبود.",code:"AI_INVALID_OUTPUT",detail:String(error?.message||"Invalid JSON").slice(0,160)},502);
        }
        const required=["executive_summary","trend_view","momentum_view","structure_view","volatility_risk","fundamental_context","bull_case","bear_case","invalidation","what_to_watch","confidence"];
        const missing=required.filter(key=>!(key in report));
        if(missing.length)return json({error:"گزارش مدل ناقص است؛ تحلیل را دوباره اجرا کن.",code:"AI_INCOMPLETE_REPORT",detail:"Missing fields: "+missing.join(", ")},502);
        return json({ok:true,provider,model,report,generatedAt:new Date().toISOString()});
      }catch(error){
        console.error("AI_HANDLER_FAILED",{message:String(error?.message||error).slice(0,300)});
        return json({error:"اجرای تحلیل هوشمند ناموفق بود.",code:"AI_HANDLER_FAILED",detail:String(error?.message||"Unknown AI error").slice(0,240)},502);
      }
    }

    if (url.pathname === "/ws") {
      // Twelve Data WebSocket is a separate authenticated protocol. Until a
      // persistent upstream bridge is configured, the frontend uses REST polling.
      return json({ error: "اتصال زنده WebSocket در پلن/اتصال فعلی فعال نیست؛ از دریافت دوره‌ای قیمت استفاده می‌شود.", provider: "Twelve Data" }, 426);
    }

    return json({ error: "مسیر پیدا نشد." }, 404);
  },
};
