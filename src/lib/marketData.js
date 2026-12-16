import { HubConnectionBuilder } from "@microsoft/signalr";

const apiBase = (import.meta.env.VITE_MARKET_DATA_API_BASE || "https://biquote.io/api").replace(/\/$/, "");
const intervals = { "5": "5m", "15": "15m", "60": "1h", "240": "4h", D: "1d", W: "1d" };

function providerSymbol(symbol) {
  if (symbol === "OANDA:XAUUSD") return "XAUUSD";
  if (symbol === "OANDA:XAGUSD") return "XAGUSD";
  if (symbol.startsWith("FX:")) return symbol.slice(3).replace("/", "").toUpperCase();
  if (symbol.startsWith("BINANCE:")) return symbol.slice(8).toUpperCase();
  const indices = {
    "INDEX:SPX": "US500", "INDEX:NDX": "USTEC", "INDEX:DJI": "US30",
    "INDEX:FTSE": "UK100", "INDEX:DAX": "DE30", "INDEX:N225": "JP225",
  };
  return indices[symbol] || null;
}

function isCrypto(symbol) {
  return typeof symbol === "string" && symbol.startsWith("BINANCE:");
}

function normalizeQuote(quote, source = "biquote") {
  const bid = Number(quote?.bid);
  const ask = Number(quote?.ask);
  const price = Number(quote?.mid ?? (Number.isFinite(bid) && Number.isFinite(ask) ? (bid + ask) / 2 : quote?.price));
  if (!Number.isFinite(price) || price <= 0) throw new Error("Invalid quote.");
  const parsedTime = Date.parse(quote?.timestamp);
  return {
    price,
    bid: Number.isFinite(bid) ? bid : price,
    ask: Number.isFinite(ask) ? ask : price,
    time: Number.isFinite(parsedTime) ? Math.floor(parsedTime / 1000) : Math.floor(Date.now() / 1000),
    source: quote?.source || source,
    marketState: quote?.marketState || "unknown",
    stale: Boolean(quote?.stale),
    quoteAgeSeconds: Number(quote?.quoteAgeSeconds || 0),
  };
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
      open: Number(row.open), high: Number(row.high), low: Number(row.low), close: Number(row.close),
      volume: Number(row.volume || row.tickVolume || 0),
    }))
    .filter(c => Number.isFinite(c.time) && [c.open, c.high, c.low, c.close].every(Number.isFinite))
    .sort((a, b) => a.time - b.time);
  const candles = timeframe === "W" ? aggregateWeekly(rows) : rows;
  if (candles.length < 60) throw new Error(`برای ${symbol} فقط ${candles.length} کندل معتبر دریافت شد؛ بازار یا منبع داده فعلاً تاریخچه کافی ندارد.`);
  return candles.slice(-Math.min(limit, 1000));
}

export async function fetchQuote(symbol) {
  if (isCrypto(symbol)) {
    const pair = providerSymbol(symbol);
    const quote = await requestJson(`https://api.binance.com/api/v3/ticker/bookTicker?symbol=${encodeURIComponent(pair)}`);
    return normalizeQuote({ bid: quote.bidPrice, ask: quote.askPrice, timestamp: new Date().toISOString() }, "Binance Spot REST");
  }
  const mapped = providerSymbol(symbol);
  if (!mapped) throw new Error("Quote feed unavailable for this symbol.");
  return normalizeQuote(await requestJson(`${apiBase}/${encodeURIComponent(mapped)}`));
}

export function connectLiveFeed(symbol, onTick, onStatus = () => {}) {
  const mapped = providerSymbol(symbol);
  if (!mapped) {
    onStatus("unavailable");
    return null;
  }

  let stopped = false;
  let socket = null;
  let retryTimer = null;
  let fallbackTimer = null;
  let watchdogTimer = null;
  let retryCount = 0;
  let lastMessageAt = 0;
  let receivedSocketTick = false;

  const emit = quote => {
    try { onTick(quote); } catch { /* isolate UI callback errors from feed lifecycle */ }
  };

  if (isCrypto(symbol)) {
    const stream = `${mapped.toLowerCase()}@bookTicker`;
    const endpoints = [
      `wss://stream.binance.com:443/ws/${stream}`,
      `wss://data-stream.binance.vision:443/ws/${stream}`,
    ];

    const pollFallback = async () => {
      if (stopped || receivedSocketTick) return;
      try {
        const quote = await fetchQuote(symbol);
        if (!stopped && !receivedSocketTick) {
          emit({ ...quote, source: "Binance REST fallback", stale: false });
          onStatus("polling");
        }
      } catch {
        if (!stopped && !receivedSocketTick) onStatus("error");
      }
    };

    const scheduleFallback = () => {
      if (fallbackTimer || stopped) return;
      fallbackTimer = setInterval(pollFallback, 20000);
      pollFallback();
    };

    const connect = () => {
      if (stopped) return;
      const endpoint = endpoints[Math.min(retryCount, endpoints.length - 1)];
      onStatus(retryCount === 0 ? "connecting" : "reconnecting");
      try {
        socket = new WebSocket(endpoint);
      } catch {
        onStatus("error");
        scheduleFallback();
        retryCount += 1;
        retryTimer = setTimeout(connect, Math.min(15000, 1000 * (2 ** Math.min(retryCount, 4))));
        return;
      }

      socket.onopen = () => {
        if (stopped) return;
        retryCount = 0;
        lastMessageAt = Date.now();
        onStatus("connecting");
      };

      socket.onmessage = event => {
        if (stopped) return;
        try {
          const data = JSON.parse(event.data);
          const bid = Number(data.b);
          const ask = Number(data.a);
          if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask <= 0) return;
          receivedSocketTick = true;
          lastMessageAt = Date.now();
          if (fallbackTimer) { clearInterval(fallbackTimer); fallbackTimer = null; }
          emit({
            price: (bid + ask) / 2, bid, ask,
            time: Math.floor((Number(data.E) || Date.now()) / 1000),
            source: "Binance Spot WebSocket",
            marketState: "open", stale: false, quoteAgeSeconds: 0,
          });
          onStatus("live");
        } catch {
          onStatus("error");
        }
      };

      socket.onerror = () => {
        if (!stopped) onStatus("error");
      };

      socket.onclose = () => {
        if (stopped) return;
        receivedSocketTick = false;
        scheduleFallback();
        retryCount += 1;
        const delay = Math.min(30000, 1000 * (2 ** Math.min(retryCount, 5)));
        onStatus("reconnecting");
        retryTimer = setTimeout(connect, delay);
      };
    };

    watchdogTimer = setInterval(() => {
      if (stopped || !lastMessageAt) return;
      if (Date.now() - lastMessageAt > 15000) {
        onStatus("stale");
        try { socket?.close(); } catch { /* reconnect is handled by onclose */ }
      }
    }, 5000);

    connect();
    return {
      close() {
        stopped = true;
        if (retryTimer) clearTimeout(retryTimer);
        if (fallbackTimer) clearInterval(fallbackTimer);
        if (watchdogTimer) clearInterval(watchdogTimer);
        try { socket?.close(); } catch { /* no-op */ }
      },
    };
  }

  let stoppedPolling = false;
  let connection = null;
  let startPromise = null;
  const symbolName = mapped.toUpperCase();

  const connect = async () => {
    if (stoppedPolling || startPromise) return startPromise;
    onStatus("connecting");
    startPromise = (async () => {
      try {
        connection = new HubConnectionBuilder()
          .withUrl("https://biquote.io/hubs/tick")
          .withAutomaticReconnect([0, 1000, 3000, 5000, 10000, 20000, 30000])
          .build();

        connection.on("ReceiveTick", tick => {
          if (stoppedPolling || String(tick?.symbol || "").toUpperCase() !== symbolName) return;
          try {
            const quote = normalizeQuote(tick, "Biquote SignalR");
            emit({ ...quote, time: Math.floor(Date.parse(tick.timestamp) / 1000) || quote.time, stale: false });
            onStatus("live");
          } catch {
            onStatus("error");
          }
        });

        connection.onreconnecting(() => { if (!stoppedPolling) onStatus("reconnecting"); });
        connection.onreconnected(async () => {
          if (stoppedPolling) return;
          try {
            await connection.invoke("Subscribe", [symbolName]);
            const latest = await connection.invoke("GetLatestTick", symbolName);
            if (!stoppedPolling && latest) emit(normalizeQuote(latest, "Biquote SignalR"));
            onStatus("live");
          } catch { onStatus("error"); }
        });
        connection.onclose(() => { if (!stoppedPolling) onStatus("reconnecting"); });

        await connection.start();
        if (stoppedPolling) return;
        await connection.invoke("Subscribe", [symbolName]);
        try {
          const latest = await connection.invoke("GetLatestTick", symbolName);
          if (!stoppedPolling && latest) emit(normalizeQuote(latest, "Biquote SignalR"));
        } catch { /* the live subscription remains active */ }
        if (!stoppedPolling) onStatus("live");
      } catch {
        if (!stoppedPolling) onStatus("error");
        try { await connection?.stop(); } catch { /* no-op */ }
        connection = null;
        if (!stoppedPolling) {
          await new Promise(resolve => setTimeout(resolve, 5000));
          startPromise = null;
          return connect();
        }
      }
    })();
    return startPromise;
  };

  connect();
  return {
    close() {
      stoppedPolling = true;
      try { connection?.stop(); } catch { /* no-op */ }
    },
  };
}

export function connectCandleFeed(symbol, timeframe = "60", onCandle, onStatus = () => {}) {
  const mapped = providerSymbol(symbol);
  const interval = intervals[timeframe];
  if (!mapped || !interval || timeframe === "W") {
    onStatus("unavailable");
    return { close() {} };
  }
  let stopped = false;
  let connection = null;
  let retryTimer = null;
  let retryDelay = 1000;
  const subscribe = async () => {
    await connection.invoke("SubscribeCandles", [mapped.toUpperCase()], interval);
  };
  const connect = async () => {
    if (stopped) return;
    try {
      connection = new HubConnectionBuilder()
        .withUrl("https://biquote.io/hubs/tick")
        .withAutomaticReconnect([0, 1000, 3000, 5000, 10000, 20000, 30000])
        .build();
      connection.on("ReceiveCandle", candle => {
        if (stopped || String(candle?.symbol || "").toUpperCase() !== mapped.toUpperCase() || candle?.interval !== interval) return;
        try { onCandle(candle); onStatus("live"); } catch { onStatus("error"); }
      });
      connection.onreconnected(async () => {
        if (stopped) return;
        try { await subscribe(); onStatus("live"); } catch { onStatus("error"); }
      });
      connection.onreconnecting(() => { if (!stopped) onStatus("reconnecting"); });
      connection.onclose(() => {
        if (stopped) return;
        onStatus("reconnecting");
        retryTimer = setTimeout(connect, retryDelay);
        retryDelay = Math.min(15000, retryDelay * 2);
      });
      await connection.start();
      if (stopped) return;
      await subscribe();
      retryDelay = 1000;
      onStatus("live");
    } catch {
      if (!stopped) {
        onStatus("error");
        try { await connection?.stop(); } catch { /* no-op */ }
        retryTimer = setTimeout(connect, retryDelay);
        retryDelay = Math.min(15000, retryDelay * 2);
      }
    }
  };
  connect();
  return {
    close() {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      try { connection?.stop(); } catch { /* no-op */ }
    },
  };
}
