import { HubConnectionBuilder } from "@microsoft/signalr";

const apiBase = (import.meta.env.VITE_MARKET_DATA_API_BASE || "https://forex-intelligence-market-data.mohammadrezadaemiii.workers.dev").replace(/\/$/, "");
const intervals = { "1": "1m", "5": "5m", "15": "15m", "30": "30m", "60": "1h", "240": "4h", D: "1d", W: "1d" };
const venueFor = symbol => symbol?.startsWith("FX:") ? "forex" : symbol?.startsWith("BINANCE:") ? "crypto" : (symbol?.startsWith("OANDA:XAU") || symbol?.startsWith("OANDA:XAG")) ? "commodities" : symbol?.startsWith("INDEX:") ? "indices" : null;
const siftingSymbol = symbol => symbol?.startsWith("FX:") ? symbol.slice(3).replace("/","").toUpperCase() : symbol?.startsWith("BINANCE:") ? symbol.slice(8).toUpperCase().replace(/USDT$/,"USD") : symbol==="OANDA:XAUUSD"?"XAUUSD":symbol==="OANDA:XAGUSD"?"XAGUSD":symbol?.startsWith("INDEX:") ? ({ "INDEX:SPX":"US500", "INDEX:NDX":"USTEC", "INDEX:DJI":"US30", "INDEX:FTSE":"UK100", "INDEX:DAX":"DE30", "INDEX:N225":"JP225" }[symbol] || null) : null;
function aggregateFixed(rows, minutes) {
  const step=minutes*60; const buckets=new Map();
  for(const c of rows){const time=Math.floor(c.time/step)*step;const b=buckets.get(time);if(!b)buckets.set(time,{...c,time});else{b.high=Math.max(b.high,c.high);b.low=Math.min(b.low,c.low);b.close=c.close;b.volume+=(c.volume||0);}}
  return [...buckets.values()].sort((a,b)=>a.time-b.time);
}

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
  const rawTime = quote?.timestamp ?? quote?.time ?? quote?.E;
  const numericTime = Number(rawTime);
  const parsedTime = Number.isFinite(numericTime) && numericTime > 0
    ? (numericTime < 1e12 ? numericTime * 1000 : numericTime)
    : Date.parse(rawTime);
  const receivedAt = Date.now();
  // Prefer the provider's event timestamp over local receipt time. Otherwise an
  // old snapshot fetched just now could be incorrectly labelled as fresh.
  const timestampAge = Number.isFinite(parsedTime)
    ? Math.max(0, Math.floor((receivedAt - parsedTime) / 1000))
    : 0;
  const reportedAge = Number(quote?.quoteAgeSeconds);
  // A snapshot without a provider timestamp is not proof of a fresh quote.
  // Live websocket ticks carry a provider event time; untimestamped snapshots
  // must remain stale instead of being relabelled with the browser receipt time.
  const quoteAgeSeconds = Math.max(
    timestampAge,
    Number.isFinite(reportedAge) && reportedAge > 0 ? reportedAge : (Number.isFinite(parsedTime) ? 0 : 999999)
  );
  return {
    price,
    bid: Number.isFinite(bid) ? bid : price,
    ask: Number.isFinite(ask) ? ask : price,
    time: Number.isFinite(parsedTime) ? Math.floor(parsedTime / 1000) : Math.floor(receivedAt / 1000),
    receivedAt,
    source: quote?.source || source,
    marketState: quote?.marketState || "unknown",
    stale: Boolean(quote?.stale) || quoteAgeSeconds > 30 || quote?.marketState === "closed",
    quoteAgeSeconds,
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
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store", signal: controller.signal });
    let body;
    try { body = await response.json(); } catch { throw new Error("پاسخ منبع داده بازار قابل خواندن نیست."); }
    if (!response.ok) {
      const message = body?.error || body?.message || `منبع داده بازار پاسخ ${response.status} داد.`;
      const detail = body?.detail ? ` — ${String(body.detail).slice(0, 260)}` : "";
      const code = body?.providerCode ? ` (کد ${body.providerCode})` : "";
      const error = new Error(message + detail + code);
      error.status = response.status;
      throw error;
    }
    return body;
  } catch (error) {
    if (error?.name === "AbortError") throw new Error("منبع داده بازار در ۱۲ ثانیه پاسخ نداد؛ وضعیت اتصال را بررسی و دوباره تلاش کن.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function requestBinanceJson(path) {
  let lastError;
  // The public market-data mirror is more reliable in some networks/regions.
  for (const base of ["https://data-api.binance.vision", "https://api.binance.com"]) {
    try { return await requestJson(base + path); }
    catch (error) { lastError = error; }
  }
  throw lastError || new Error("اتصال به منابع عمومی داده بایننس برقرار نشد.");
}

export async function fetchCandles(symbol, timeframe = "60", limit = 500) {
  const interval = intervals[timeframe] || "1h";
  let rows = [];
  let provider = "";
  if (isCrypto(symbol)) {
    const pair = providerSymbol(symbol);
    const params = new URLSearchParams({ symbol: pair, interval: timeframe === "W" ? "1d" : interval, limit: String(Math.max(1, Math.min(limit, 1000))) });
    const payload = await requestBinanceJson(`/api/v3/klines?${params}`);
    rows = (Array.isArray(payload) ? payload : []).map(row => ({
      time: Math.floor(Number(row[0]) / 1000),
      open: Number(row[1]), high: Number(row[2]), low: Number(row[3]),
      close: Number(row[4]), volume: Number(row[5] || 0)
    })).filter(bar => Number.isFinite(bar.time) && [bar.open,bar.high,bar.low,bar.close].every(Number.isFinite) && bar.high >= bar.low);
    provider = "Binance Spot";
  } else {
    if (symbol?.startsWith("INDEX:")) {
      throw new Error("برای این شاخص، نمودار TradingView در دسترس است اما فید کندل تحلیلی هنوز به منبع داده متصل نشده است.");
    }
    if (!venueFor(symbol) || !siftingSymbol(symbol)) throw new Error("فید تاریخی این نماد پشتیبانی نمی‌شود.");
    const params = new URLSearchParams({
      symbol,
      interval: timeframe === "W" ? "1d" : interval,
      limit: String(Math.max(60, Math.min(limit, 500)))
    });
    const payload = await requestJson(`${apiBase}/history?${params}`);
    rows = (Array.isArray(payload?.data) ? payload.data : []).map(row => ({
      time: Number(row.t), open: Number(row.o), high: Number(row.h),
      low: Number(row.l), close: Number(row.c), volume: Number(row.v || 0),
      stale: Boolean(payload?.stale)
    })).filter(bar => Number.isFinite(bar.time) && [bar.open,bar.high,bar.low,bar.close].every(Number.isFinite) && bar.high >= bar.low);
    provider = payload?.provider || "Market Data Worker";
  }
  rows.sort((a,b)=>a.time-b.time);
  const candles = timeframe === "W" ? aggregateWeekly(rows) : rows;
  if (candles.length < 30) throw new Error(`برای ${symbol} فقط ${candles.length} کندل معتبر از ${provider} دریافت شد.`);
  return candles.slice(-Math.min(limit, 1000));
}

export async function fetchTechnicalSignals(symbol,timeframe="60",limit=1){
  const venue=venueFor(symbol),ticker=siftingSymbol(symbol);
  if(!venue||!ticker)throw new Error("Technical signals are unavailable for this instrument.");
  const interval=intervals[timeframe]||"1h";
  const payload=await requestJson(`${apiBase}/signals?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${Math.max(1,Math.min(10,limit))}`);
  return Array.isArray(payload?.data)?payload.data:[];
}

export async function fetchQuote(symbol) {
  if (isCrypto(symbol)) {
    const pair = providerSymbol(symbol);
    const quote = await requestBinanceJson(`/api/v3/ticker/bookTicker?symbol=${encodeURIComponent(pair)}`);
    return normalizeQuote({ bid: quote.bidPrice, ask: quote.askPrice, timestamp: new Date().toISOString() }, "Binance Spot REST");
  }
  if (symbol?.startsWith("INDEX:")) throw new Error("فید قیمت تحلیلی این شاخص هنوز فعال نیست؛ نمودار TradingView را می‌توانی مشاهده کنی.");
  if (!venueFor(symbol) || !siftingSymbol(symbol)) throw new Error("فید قیمت این نماد پشتیبانی نمی‌شود.");
  const params = new URLSearchParams({ symbol });
  const quote = await requestJson(`${apiBase}/quote?${params}`);
  return normalizeQuote({
    price: quote?.price ?? quote?.p,
    timestamp: quote?.timestamp ?? quote?.t,
    source: quote?.provider || "Twelve Data REST",
    marketState: quote?.marketState || "unknown",
    stale: quote?.stale,
    quoteAgeSeconds: quote?.quoteAgeSeconds
  }, "Twelve Data REST");
}

export function connectLiveFeed(symbol, onTick, onStatus = () => {}) {
  const mapped = providerSymbol(symbol);
  if (!mapped) { onStatus("unavailable"); return null; }
  let stopped = false, connection = null, retryTimer = null, fallbackTimer = null, watchdogTimer = null;
  let lastTickAt = 0, startPromise = null, retryDelay = 1000, socket = null, endpointIndex = 0;
  const symbolName = (isCrypto(symbol) ? mapped.replace(/USDT$/, "USD") : siftingSymbol(symbol))?.toUpperCase();
  const emit = quote => { try { onTick(quote); } catch { /* isolate UI callback errors */ } };
  const poll = async () => {
    if (stopped || Date.now() - lastTickAt < 20000) return;
    try { const quote = await fetchQuote(symbol); if (!stopped && Date.now() - lastTickAt >= 20000) { emit(quote); onStatus("polling"); } }
    catch { if (!stopped) onStatus(symbol?.startsWith("INDEX:") ? "unavailable" : "error"); }
  };
  if (isCrypto(symbol)) {
    const stream = `${mapped.toLowerCase()}@bookTicker`;
    const endpoints = [`wss://stream.binance.com:443/ws/${stream}`, `wss://data-stream.binance.vision:443/ws/${stream}`];
    const connectCrypto = () => {
      if (stopped) return;
      onStatus("connecting");
      try { socket = new WebSocket(endpoints[Math.min(endpointIndex, endpoints.length - 1)]); }
      catch { endpointIndex++; retryTimer = setTimeout(connectCrypto, 5000); return; }
      socket.onmessage = event => {
        try { const d = JSON.parse(event.data), bid = Number(d.b), ask = Number(d.a); if (!(bid > 0 && ask > 0)) return; lastTickAt = Date.now(); emit({ price: (bid + ask) / 2, bid, ask, time: Math.floor((Number(d.E) || Date.now()) / 1000), source: "Binance Spot WebSocket", marketState: "open", stale: false, quoteAgeSeconds: 0 }); onStatus("live"); }
        catch { onStatus("error"); }
      };
      socket.onerror = () => { if (!stopped) onStatus("error"); };
      socket.onclose = () => { if (stopped) return; endpointIndex++; onStatus("reconnecting"); poll(); retryTimer = setTimeout(connectCrypto, Math.min(30000, 1000 * (2 ** Math.min(endpointIndex, 5)))); };
    };
    connectCrypto();
  } else {
    const connect = async () => {
      if (stopped || startPromise) return startPromise;
      onStatus("connecting");
      startPromise = (async () => {
        try {
          connection = new HubConnectionBuilder().withUrl("https://biquote.io/hubs/tick").withAutomaticReconnect([0, 1000, 3000, 5000, 10000, 20000, 30000]).build();
          connection.on("ReceiveTick", tick => {
            if (stopped || String(tick?.symbol || "").toUpperCase() !== symbolName) return;
            try { lastTickAt = Date.now(); emit(normalizeQuote(tick, "Biquote SignalR")); onStatus("live"); } catch { onStatus("error"); }
          });
          connection.onreconnecting(() => { if (!stopped) onStatus("reconnecting"); });
          connection.onreconnected(async () => { if (stopped) return; try { await connection.invoke("Subscribe", [symbolName]); const latest = await connection.invoke("GetLatestTick", symbolName); if (latest) { lastTickAt = Date.now(); emit(normalizeQuote(latest, "Biquote snapshot")); onStatus("snapshot"); } } catch { onStatus("error"); } });
          connection.onclose(() => { if (stopped) return; onStatus("reconnecting"); startPromise = null; retryTimer = setTimeout(connect, 5000); });
          await connection.start();
          if (stopped) return;
          await connection.invoke("Subscribe", [symbolName]);
          const latest = await connection.invoke("GetLatestTick", symbolName);
          if (!stopped && latest) { lastTickAt = Date.now(); emit(normalizeQuote(latest, "Biquote snapshot")); onStatus("snapshot"); }
        } catch {
          if (stopped) return;
          onStatus("error"); try { await connection?.stop(); } catch {}
          connection = null; startPromise = null; retryTimer = setTimeout(connect, retryDelay); retryDelay = Math.min(30000, retryDelay * 2);
        }
      })();
      return startPromise;
    };
    connect();
  }
  fallbackTimer = setInterval(poll, 30000);
  watchdogTimer = setInterval(() => { if (!stopped && lastTickAt && Date.now() - lastTickAt > 30000) onStatus("stale"); }, 5000);
  return { close() { stopped = true; clearTimeout(retryTimer); clearInterval(fallbackTimer); clearInterval(watchdogTimer); try { socket?.close(); } catch {} try { connection?.stop(); } catch {} } };
}

/**
 * One shared multi-symbol feed for the market board. Forex/metals/indices use
 * one Biquote SignalR connection; Binance spot pairs use one combined stream.
 * The UI separately tracks local receipt age and never labels snapshots as live.
 */
export function connectMarketBoard(markets, onQuote, onStatus = () => {}) {
  let stopped = false;
  let hub = null;
  let hubRetry = null;
  let hubRetryDelay = 1000;
  let cryptoSocket = null;
  let cryptoRetry = null;
  let cryptoRetryDelay = 1000;
  let cryptoEndpointIndex = 0;
  let fallbackTimer = null;
  const lastReceipt = new Map();
  const fallbackInFlight = new Set();

  const regular = new Map();
  const crypto = [];
  for (const market of markets || []) {
    const mapped = providerSymbol(market.symbol);
    if (!mapped) { onStatus(market.symbol, "unavailable"); continue; }
    onStatus(market.symbol, "connecting");
    if (isCrypto(market.symbol)) crypto.push({ code: market.symbol, mapped: mapped.toUpperCase() });
    else regular.set(mapped.toUpperCase(), market.symbol);
  }

  const emit = (code, quote) => {
    if (stopped) return;
    const receivedAt = Date.now();
    lastReceipt.set(code, receivedAt);
    try { onQuote(code, { ...quote, receivedAt }); } catch { /* isolate UI listeners */ }
  };

  // Keep the board populated when a WebSocket/SignalR feed is blocked by the
  // user's network. Poll only symbols that have not produced a recent tick.
  const pollMissingQuotes = async () => {
    if (stopped) return;
    const candidates = [...regular.values(), ...crypto.map(item => item.code)];
    await Promise.allSettled(candidates.map(async code => {
      if (stopped || fallbackInFlight.has(code) || Date.now() - (lastReceipt.get(code) || 0) < 8000) return;
      fallbackInFlight.add(code);
      try {
        const quote = await fetchQuote(code);
        if (!stopped && Date.now() - (lastReceipt.get(code) || 0) >= 8000) {
          emit(code, { ...quote, source: quote.source || (isCrypto(code) ? "Binance REST fallback" : "Twelve Data REST fallback") });
          onStatus(code, "polling");
        }
      } catch {
        if (!stopped && !lastReceipt.has(code)) onStatus(code, code.startsWith("INDEX:") ? "unavailable" : "error");
      } finally {
        fallbackInFlight.delete(code);
      }
    }));
  };

  const startHub = async () => {
    if (stopped || !regular.size) return;
    try {
      hub = new HubConnectionBuilder()
        .withUrl("https://biquote.io/hubs/tick")
        .withAutomaticReconnect([0, 1000, 3000, 5000, 10000, 20000, 30000])
        .build();
      hub.on("ReceiveTick", tick => {
        const name = String(tick?.symbol || "").toUpperCase();
        const code = regular.get(name);
        if (!code) return;
        try {
          const quote = normalizeQuote(tick, "Biquote SignalR");
          emit(code, { ...quote, time: Math.floor(Date.parse(tick.timestamp) / 1000) || quote.time });
          onStatus(code, "live");
        } catch { onStatus(code, "error"); }
      });
      const subscribe = async () => {
        await hub.invoke("Subscribe", [...regular.keys()]);
        const snapshots = await Promise.allSettled([...regular.keys()].map(async name => {
          const latest = await hub.invoke("GetLatestTick", name);
          if (latest) {
            const code = regular.get(name);
            emit(code, normalizeQuote(latest, "Biquote snapshot"));
            onStatus(code, "snapshot");
          }
        }));
        return snapshots;
      };
      hub.onreconnected(async () => {
        if (stopped) return;
        try { await subscribe(); } catch { for (const code of regular.values()) onStatus(code, "error"); }
      });
      hub.onreconnecting(() => { for (const code of regular.values()) onStatus(code, "reconnecting"); });
      hub.onclose(() => {
        if (stopped) return;
        for (const code of regular.values()) onStatus(code, "reconnecting");
        hubRetry = setTimeout(startHub, hubRetryDelay);
        hubRetryDelay = Math.min(30000, hubRetryDelay * 2);
      });
      await hub.start();
      if (stopped) { await hub.stop(); return; }
      await subscribe();
      hubRetryDelay = 1000;
    } catch {
      if (stopped) return;
      for (const code of regular.values()) onStatus(code, "error");
      try { await hub?.stop(); } catch { /* no-op */ }
      hubRetry = setTimeout(startHub, hubRetryDelay);
      hubRetryDelay = Math.min(30000, hubRetryDelay * 2);
    }
  };

  const startCrypto = () => {
    if (stopped || !crypto.length) return;
    const streams = crypto.map(item => item.mapped.toLowerCase() + "@bookTicker").join("/");
    const endpoints = [
      "wss://data-stream.binance.vision/stream?streams=" + streams,
      "wss://stream.binance.com:9443/stream?streams=" + streams,
    ];
    try {
      cryptoSocket = new WebSocket(endpoints[cryptoEndpointIndex % endpoints.length]);
    } catch {
      scheduleCryptoRetry();
      return;
    }
    cryptoSocket.onopen = () => { cryptoRetryDelay = 1000; crypto.forEach(item => onStatus(item.code, "connecting")); };
    cryptoSocket.onmessage = event => {
      try {
        const packet = JSON.parse(event.data);
        const data = packet?.data || packet;
        const code = "BINANCE:" + String(data?.s || "").toUpperCase();
        if (!crypto.some(item => item.code === code)) return;
        const bid = Number(data.b), ask = Number(data.a);
        if (!(bid > 0 && ask > 0)) return;
        const quote = normalizeQuote({ bid, ask, timestamp: data.E || Date.now() }, "Binance combined WebSocket");
        emit(code, quote);
        onStatus(code, "live");
      } catch { /* ignore malformed stream frames */ }
    };
    cryptoSocket.onerror = () => crypto.forEach(item => onStatus(item.code, "error"));
    cryptoSocket.onclose = () => { if (!stopped) { cryptoEndpointIndex += 1; scheduleCryptoRetry(); } };
  };

  function scheduleCryptoRetry() {
    if (stopped || cryptoRetry) return;
    crypto.forEach(item => onStatus(item.code, "reconnecting"));
    cryptoRetry = setTimeout(() => {
      cryptoRetry = null;
      startCrypto();
    }, cryptoRetryDelay);
    cryptoRetryDelay = Math.min(30000, cryptoRetryDelay * 2);
  }

  startHub();
  startCrypto();
  pollMissingQuotes();
  fallbackTimer = setInterval(pollMissingQuotes, 10000);
  return {
    close() {
      stopped = true;
      if (hubRetry) clearTimeout(hubRetry);
      if (cryptoRetry) clearTimeout(cryptoRetry);
      if (fallbackTimer) clearInterval(fallbackTimer);
      try { hub?.stop(); } catch { /* no-op */ }
      try { cryptoSocket?.close(); } catch { /* no-op */ }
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
