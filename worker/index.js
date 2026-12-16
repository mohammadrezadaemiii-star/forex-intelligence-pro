const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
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
    if (url.pathname === "/health") return json({ ok: true, provider: "SiftingIO", configured: Boolean(env.SIFTING_API_KEY) });
    if (!env.SIFTING_API_KEY) return json({ error: "کلید سرویس داده روی Worker تنظیم نشده است." }, 503);

    if (url.pathname === "/history" || url.pathname === "/quote") {
      const resolved = resolveSymbol(url.searchParams.get("symbol") || "");
      if (!resolved) return json({ error: "این نماد هنوز در فید SiftingIO پشتیبانی نشده است؛ شاخص‌ها فعلاً فقط نمودار TradingView دارند." }, 400);

      const endpoint = url.pathname === "/quote"
        ? `https://api.sifting.io/v1/last/quote/${resolved.venue}/${resolved.symbol}`
        : (() => {
            const interval = url.searchParams.get("interval") || "1h";
            if (!allowedIntervals.has(interval)) throw new Error("تایم‌فریم پشتیبانی نمی‌شود.");
            const limit = Math.max(60, Math.min(1000, Number(url.searchParams.get("limit")) || 500));
            const params = new URLSearchParams({ start: startDate(interval), interval, limit: String(limit) });
            return `https://api.sifting.io/v1/hist/${resolved.venue}/${resolved.symbol}/bars?${params}`;
          })();

      try {
        const upstream = await fetch(endpoint, {
          headers: { "X-API-Key": env.SIFTING_API_KEY, "Accept": "application/json", "Accept-Encoding": "gzip" },
        });
        const body = await upstream.text();
        if (!upstream.ok) return json({ error: `SiftingIO پاسخ ${upstream.status} داد.`, detail: body.slice(0, 500) }, upstream.status);
        return new Response(body, {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
        });
      } catch (error) {
        return json({ error: error.message || "خطا در اتصال به ارائه‌دهنده داده." }, 502);
      }
    }

    if (url.pathname === "/ws") {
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
