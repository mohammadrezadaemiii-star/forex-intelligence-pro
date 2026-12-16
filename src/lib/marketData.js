const apiBase = "https://biquote.io/api";
const intervals = { "5": "5m", "15": "15m", "60": "1h", "240": "4h", D: "1d", W: "1d" };

function providerSymbol(symbol) {
  if (symbol === "OANDA:XAUUSD") return "XAUUSD";
  if (symbol === "OANDA:XAGUSD") return "XAGUSD";
  if (symbol.startsWith("FX:")) return symbol.slice(3).replace("/", "").toUpperCase();
  if (symbol.startsWith("BINANCE:")) {
    const pair = symbol.slice(8).toUpperCase();
    return pair;
  }
  const indices = {
    "INDEX:SPX": "US500",
    "INDEX:NDX": "USTEC",
    "INDEX:DJI": "US30",
    "INDEX:FTSE": "UK100",
    "INDEX:DAX": "DE30",
    "INDEX:N225": "JP225",
  };
  return indices[symbol] || null;
}

function aggregateWeekly(rows) {
  const buckets = new Map();
  for (const candle of rows) {
    const date = new Date(candle.time * 1000);
    const day = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - day);
    date.setUTCHours(0, 0, 0, 0);
    const time = Math.floor(date.getTime() / 1000);
    const current = buckets.get(time);
    if (!current) buckets.set(time, { ...candle, time });
    else {
      current.high = Math.max(current.high, candle.high);
      current.low = Math.min(current.low, candle.low);
      current.close = candle.close;
      current.volume += candle.volume || 0;
    }
  }
  return [...buckets.values()].sort((a, b) => a.time - b.time);
}

async function requestJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store" });
  let body;
  try { body = await response.json(); } catch { throw new Error("پاسخ منبع رایگان داده بازار قابل خواندن نیست."); }
  if (!response.ok) throw new Error(body?.error || body?.message || `منبع داده بازار پاسخ ${response.status} داد.`);
  return body;
}

export async function fetchCandles(symbol, timeframe = "60", limit = 500) {
  const mapped = providerSymbol(symbol);
  if (!mapped) throw new Error("برای این نماد هنوز منبع کندل رایگان فعال نیست؛ نمودار TradingView قابل مشاهده است.");
  const interval = intervals[timeframe] || "1h";
  const params = new URLSearchParams({ interval, limit: String(Math.min(limit, 1000)) });
  const payload = await requestJson(`${apiBase}/${encodeURIComponent(mapped)}/ohlc?${params}`);
  if (!Array.isArray(payload?.bars)) throw new Error("ساختار کندل‌های دریافتی از منبع بازار معتبر نیست.");
  const rows = payload.bars
    .filter(row => !row.isOpen)
    .map(row => ({
      time: Math.floor(Date.parse(row.openTime) / 1000),
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
      volume: Number(row.volume || row.tickVolume || 0),
    }))
    .filter(c => Number.isFinite(c.time) && [c.open, c.high, c.low, c.close].every(Number.isFinite))
    .sort((a, b) => a.time - b.time);
  const candles = timeframe === "W" ? aggregateWeekly(rows) : rows;
  if (candles.length < 60) throw new Error(`برای ${symbol} فقط ${candles.length} کندل معتبر دریافت شد؛ بازار یا منبع داده فعلاً تاریخچه کافی ندارد.`);
  return candles.slice(-Math.min(limit, 1000));
}

export async function fetchQuote(symbol) {
  const mapped = providerSymbol(symbol);
  if (!mapped) throw new Error("Quote feed unavailable for this symbol.");
  const quote = await requestJson(`${apiBase}/${encodeURIComponent(mapped)}`);
  const price = Number(quote.mid ?? ((Number(quote.bid) + Number(quote.ask)) / 2));
  if (!Number.isFinite(price) || price <= 0) throw new Error("Invalid quote.");
  const parsedTime = Date.parse(quote.timestamp);
  return {price,bid:Number(quote.bid),ask:Number(quote.ask),time:Number.isFinite(parsedTime)?Math.floor(parsedTime/1000):Math.floor(Date.now()/1000),source:quote.source||"biquote",marketState:quote.marketState||"unknown",stale:Boolean(quote.stale),quoteAgeSeconds:Number(quote.quoteAgeSeconds||0)};
}

export function connectLiveFeed(symbol, onTick, onStatus = () => {}) {
  const mapped = providerSymbol(symbol);
  if (!mapped) {
    onStatus("unavailable");
    return null;
  }
  let stopped = false;
  let timer = null;
  const poll = async () => {
    try {
      const quote = await requestJson(`${apiBase}/${encodeURIComponent(mapped)}`);
      const price = Number(quote.mid ?? ((Number(quote.bid) + Number(quote.ask)) / 2));
      if (!Number.isFinite(price) || price <= 0) throw new Error("قیمت نامعتبر است.");
      const parsedTime = Date.parse(quote.timestamp);
      const time = Number.isFinite(parsedTime)
        ? Math.floor(parsedTime / 1000)
        : Math.floor(Date.now() / 1000);
      onTick({
        price,
        bid: Number(quote.bid),
        ask: Number(quote.ask),
        time,
        source: quote.source || "biquote",
        marketState: quote.marketState || "unknown",
        stale: Boolean(quote.stale),
        quoteAgeSeconds: Number(quote.quoteAgeSeconds || 0),
      });
      onStatus(quote.marketState === "closed" ? "closed" : quote.stale ? "stale" : "live");
    } catch {
      onStatus("error");
    }
    if (!stopped) timer = setTimeout(poll, 15000);
  };
  onStatus("connecting");
  poll();
  return {
    close() {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}
