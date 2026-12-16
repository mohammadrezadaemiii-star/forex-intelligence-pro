const apiBase = (import.meta.env.VITE_MARKET_DATA_API_BASE || "").replace(/\/$/, "");
const intervals = { "5": "5m", "15": "15m", "60": "1h", "240": "1h", D: "1d", W: "1w" };

function providerSymbol(symbol) {
  if (symbol === "OANDA:XAUUSD") return { product: "com", symbol: "XAUUSD" };
  if (symbol === "OANDA:XAGUSD") return { product: "com", symbol: "XAGUSD" };
  if (symbol.startsWith("FX:")) return { product: "fx", symbol: symbol.slice(3).replace("/", "") };
  if (symbol.startsWith("BINANCE:")) {
    const pair = symbol.slice(8).toUpperCase();
    return { product: "cex", symbol: pair.endsWith("USDT") ? pair.slice(0, -4) + "USD" : pair };
  }
  return null;
}

function requireApiBase() {
  if (!apiBase) throw new Error("اتصال امن فید بازار هنوز پیکربندی نشده است. ابتدا Worker و آدرس آن را در تنظیمات انتشار سایت ثبت کن.");
  return apiBase;
}

async function requestApi(path) {
  const response = await fetch(requireApiBase() + path, { headers: { Accept: "application/json" }, cache: "no-store" });
  let body;
  try { body = await response.json(); } catch { throw new Error("پاسخ سرویس داده قابل خواندن نیست."); }
  if (!response.ok) throw new Error(body?.error || `سرویس داده پاسخ ${response.status} داد.`);
  return body;
}

function aggregateFourHour(rows) {
  const buckets = new Map();
  for (const candle of rows) {
    // Align 4-hour candles to UTC boundaries instead of grouping arbitrary batches.
    const bucketTime = Math.floor(candle.time / 14400) * 14400;
    const current = buckets.get(bucketTime);
    if (!current) {
      buckets.set(bucketTime, { ...candle, time: bucketTime, count: 1 });
    } else {
      current.high = Math.max(current.high, candle.high);
      current.low = Math.min(current.low, candle.low);
      current.close = candle.close;
      current.volume += candle.volume || 0;
      current.count += 1;
    }
  }
  return [...buckets.values()]
    .filter(candle => candle.count === 4)
    .map(({ count, ...candle }) => candle)
    .sort((left, right) => left.time - right.time);
}

export async function fetchCandles(symbol, timeframe = "60", limit = 500) {
  const mapped = providerSymbol(symbol);
  if (!mapped) throw new Error("برای این شاخص، فید کندل تاریخی در سرویس فعلی فعال نیست؛ نمودار TradingView همچنان قابل مشاهده است.");
  const interval = intervals[timeframe] || "1h";
  const params = new URLSearchParams({ symbol, interval, limit: String(Math.min(limit, 1000)) });
  const payload = await requestApi("/history?" + params.toString());
  if (!Array.isArray(payload?.data)) throw new Error("ساختار کندل‌های دریافتی معتبر نیست.");
  const rows = payload.data.map(row => ({
    time: Number(row.t),
    open: Number(row.o),
    high: Number(row.h),
    low: Number(row.l),
    close: Number(row.c),
    volume: Number(row.v || 0),
  })).filter(c => [c.time, c.open, c.high, c.low, c.close].every(Number.isFinite));
  const candles = timeframe === "240" ? aggregateFourHour(rows) : rows;
  if (candles.length < 60) throw new Error("تعداد کندل‌های دریافتی برای تحلیل کافی نیست.");
  return candles.slice(-Math.min(limit, 1000));
}

export function connectLiveFeed(symbol, onTick, onStatus = () => {}) {
  const mapped = providerSymbol(symbol);
  if (!mapped || !apiBase) {
    onStatus("unavailable");
    return null;
  }

  const wsBase = apiBase.replace(/^https:/, "wss:").replace(/^http:/, "ws:");
  const socket = new WebSocket(wsBase + "/ws");
  let heartbeat = null;

  socket.addEventListener("open", () => {
    onStatus("connecting");
    socket.send(JSON.stringify({ op: "subscribe", product: mapped.product, symbols: [mapped.symbol] }));
    // SiftingIO closes quiet subscriptions after 90 seconds; keep the stream alive.
    heartbeat = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ op: "ping" }));
      }
    }, 60000);
  });

  socket.addEventListener("message", event => {
    try {
      const frame = JSON.parse(event.data);
      if (frame.f === "ack" && frame.op === "subscribe") onStatus("live");
      if (frame.f === "tick" && frame.s === mapped.symbol) {
        const bid = Number(frame.b);
        const ask = Number(frame.a);
        const last = Number(frame.p);
        const price = Number.isFinite(last) && last > 0
          ? last
          : Number.isFinite(bid) && bid > 0 && Number.isFinite(ask) && ask > 0
            ? (bid + ask) / 2
            : Number.isFinite(bid) && bid > 0 ? bid : ask;
        if (Number.isFinite(price)) {
          onTick({ price, bid, ask, time: Number(frame.t) });
          onStatus("live");
        }
      }
      if (frame.f === "error") onStatus("error");
    } catch {
      onStatus("error");
    }
  });

  socket.addEventListener("error", () => onStatus("error"));
  socket.addEventListener("close", () => {
    if (heartbeat) clearInterval(heartbeat);
    onStatus("disconnected");
  });

  const originalClose = socket.close.bind(socket);
  socket.close = (...args) => {
    if (heartbeat) clearInterval(heartbeat);
    return originalClose(...args);
  };
  return socket;
}
