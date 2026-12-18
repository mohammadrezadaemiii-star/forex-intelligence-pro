import { HubConnectionBuilder } from "@microsoft/signalr";

const apiBase = (import.meta.env.VITE_MARKET_DATA_API_BASE || "https://forex-intelligence-market-data.mohammadrezadaemiii.workers.dev").replace(/\/$/, "");
const intervals = { "5": "5m", "15": "15m", "60": "1h", "240": "1h", D: "1d", W: "1d" };
const venueFor = symbol => symbol?.startsWith("FX:") ? "forex" : symbol?.startsWith("BINANCE:") ? "crypto" : (symbol?.startsWith("OANDA:XAU") || symbol?.startsWith("OANDA:XAG")) ? "commodities" : null;
const siftingSymbol = symbol => symbol?.startsWith("FX:") ? symbol.slice(3).replace("/","").toUpperCase() : symbol?.startsWith("BINANCE:") ? symbol.slice(8).toUpperCase().replace(/USDT$/,"USD") : symbol==="OANDA:XAUUSD"?"XAUUSD":symbol==="OANDA:XAGUSD"?"XAGUSD":null;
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
  const quoteAgeSeconds = Math.max(
    timestampAge,
    Number.isFinite(reportedAge) && reportedAge > 0 ? reportedAge : 0
  );
  return {
    price,
    bid: Number.isFinite(bid) ? bid : price,
    ask: Number.isFinite(ask) ? ask : price,
    time: Number.isFinite(parsedTime) ? Math.floor(parsedTime / 1000) : Math.floor(receivedAt / 1000),
    receivedAt,
    source: quote?.source || source,
    marketState: quote?.marketState || "unknown",
    stale: Boolean(quote?.stale) || quoteAgeSeconds > 30,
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
  const response = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store" });
  let body;
  try { body = await response.json(); } catch { throw new Error("پاسخ منبع رایگان داده بازار قابل خواندن نیست."); }
  if (!response.ok) {
    const message = body?.error || body?.message || `منبع داده بازار پاسخ ${response.status} داد.`;
    const detail = body?.detail ? ` — ${String(body.detail).slice(0, 260)}` : "";
    const code = body?.providerCode ? ` (کد ${body.providerCode})` : "";
    const error = new Error(message + detail + code);
    error.status = response.status;
    throw error;
  }
  return body;
}

export async function fetchCandles(symbol, timeframe = "60", limit = 500) {
  const venue=venueFor(symbol), ticker=siftingSymbol(symbol);
  if(!venue||!ticker) throw new Error("برای این نماد هنوز فید کندل فعال نیست؛ نمودار TradingView قابل مشاهده است.");
  const interval=intervals[timeframe]||"1h";
  const params=new URLSearchParams({symbol,interval,limit:String(Math.min(limit,1000))});
  const payload=await requestJson(`${apiBase}/history?${params}`);
  const source=Array.isArray(payload?.data)?payload.data:Array.isArray(payload?.bars)?payload.bars:[];
  const rows=source.map(row=>({
    time:Math.floor(Number(row.t??row.time??Date.parse(row.openTime))/1000),
    open:Number(row.o??row.open),high:Number(row.h??row.high),low:Number(row.l??row.low),close:Number(row.c??row.close),
    volume:Number(row.v??row.volume??row.tickVolume??0)
  })).filter(c=>Number.isFinite(c.time)&&[c.open,c.high,c.low,c.close].every(Number.isFinite)&&c.high>=c.low)
    .sort((a,b)=>a.time-b.time);
  let candles=rows;
  if(timeframe==="240") candles=aggregateFixed(rows,240);
  if(timeframe==="W") candles=aggregateWeekly(rows);
  if(candles.length<60) throw new Error(`برای ${symbol} فقط ${candles.length} کندل معتبر دریافت شد؛ سطح دسترسی یا تاریخچه منبع داده کافی نیست.`);
  return candles.slice(-Math.min(limit,1000));
}

export async function fetchTechnicalSignals(symbol,timeframe="60",limit=1){
  const venue=venueFor(symbol),ticker=siftingSymbol(symbol);
  if(!venue||!ticker)throw new Error("Technical signals are unavailable for this instrument.");
  const interval=intervals[timeframe]||"1h";
  const payload=await requestJson(`${apiBase}/signals?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${Math.max(1,Math.min(10,limit))}`);
  return Array.isArray(payload?.data)?payload.data:[];
}

export async function fetchQuote(symbol) {
  if(isCrypto(symbol)){
    const pair=providerSymbol(symbol);
    const quote=await requestJson(`https://api.binance.com/api/v3/ticker/bookTicker?symbol=${encodeURIComponent(pair)}`);
    return normalizeQuote({bid:quote.bidPrice,ask:quote.askPrice,timestamp:new Date().toISOString()},"Binance Spot REST");
  }
  if(!venueFor(symbol))throw new Error("Quote feed unavailable for this symbol.");
  const quote=await requestJson(`${apiBase}/quote?symbol=${encodeURIComponent(symbol)}`);
  return normalizeQuote({bid:quote.b??quote.bid,ask:quote.a??quote.ask,price:quote.p??quote.price,timestamp:quote.t??quote.timestamp,source:"Twelve Data REST"}, "Twelve Data REST");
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

  // Forex and metals stream through the authenticated Cloudflare proxy.
  const product=venueFor(symbol)==="forex"?"fx":venueFor(symbol)==="commodities"?"com":"cex";
  const ticker=siftingSymbol(symbol);
  let stoppedProxy=false, proxySocket=null, proxyRetry=null, proxyFallback=null, proxyWatchdog=null, lastProxyTick=0, proxyDelay=1000;
  const proxyUrl=apiBase.replace(/^http/,"ws")+"/ws";
  const pollProxy=async()=>{
    if(stoppedProxy||lastProxyTick&&Date.now()-lastProxyTick<15000)return;
    try{const quote=await fetchQuote(symbol);if(!stoppedProxy&&(!lastProxyTick||Date.now()-lastProxyTick>=15000)){emit({...quote,source:"Twelve Data REST fallback"});onStatus("polling");}}catch{if(!stoppedProxy)onStatus("error");}
  };
  const connectProxy=()=>{
    if(stoppedProxy)return;
    onStatus(proxyDelay===1000?"connecting":"reconnecting");
    try{proxySocket=new WebSocket(proxyUrl);}catch{scheduleProxyRetry();return;}
    proxySocket.onopen=()=>{proxyDelay=1000;proxySocket.send(JSON.stringify({op:"subscribe",product,symbols:[ticker]}));};
    proxySocket.onmessage=event=>{
      try{
        const frame=JSON.parse(event.data);
        if(frame.f==="error"){onStatus("error");return;}
        if(frame.f!=="tick"||String(frame.s||"").toUpperCase()!==ticker)return;
        const quote=normalizeQuote({bid:frame.b,ask:frame.a,price:frame.p,timestamp:frame.t},"Twelve Data WebSocket");
        lastProxyTick=Date.now();emit({...quote,stale:false,quoteAgeSeconds:0});onStatus("live");
      }catch{onStatus("error");}
    };
    proxySocket.onerror=()=>{if(!stoppedProxy)onStatus("error");};
    proxySocket.onclose=()=>{if(!stoppedProxy)scheduleProxyRetry();};
  };
  const scheduleProxyRetry=()=>{
    if(stoppedProxy)return;
    if(!proxyFallback)proxyFallback=setInterval(pollProxy,20000);
    pollProxy();
    onStatus("reconnecting");
    if(proxyRetry)clearTimeout(proxyRetry);
    proxyRetry=setTimeout(connectProxy,proxyDelay);
    proxyDelay=Math.min(30000,proxyDelay*2);
  };
  proxyWatchdog=setInterval(()=>{if(!stoppedProxy&&lastProxyTick&&Date.now()-lastProxyTick>30000){onStatus("stale");try{proxySocket?.close();}catch{}}},5000);
  connectProxy();
  return {close(){stoppedProxy=true;if(proxyRetry)clearTimeout(proxyRetry);if(proxyFallback)clearInterval(proxyFallback);if(proxyWatchdog)clearInterval(proxyWatchdog);try{proxySocket?.close();}catch{}}};

  let stoppedPolling = false;
  let connection = null;
  let startPromise = null;
  let lastTickAt = 0;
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
            lastTickAt = Date.now();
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
            if (!stoppedPolling && latest) { lastTickAt = Date.now(); emit(normalizeQuote(latest, "Biquote snapshot")); onStatus("snapshot"); }
            else onStatus("connecting");
          } catch { onStatus("error"); }
        });
        connection.onclose(() => {
          if (stoppedPolling) return;
          onStatus("reconnecting");
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            if (stoppedPolling) return;
            startPromise = null;
            connection = null;
            connect();
          }, 5000);
        });

        await connection.start();
        if (stoppedPolling) return;
        await connection.invoke("Subscribe", [symbolName]);
        try {
          const latest = await connection.invoke("GetLatestTick", symbolName);
          if (!stoppedPolling && latest) { lastTickAt = Date.now(); emit(normalizeQuote(latest, "Biquote snapshot")); onStatus("snapshot"); }
        } catch { /* the live subscription remains active */ }
        if (!stoppedPolling && !lastTickAt) onStatus("connecting");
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

  watchdogTimer = setInterval(() => {
    if (stoppedPolling) return;
    if (lastTickAt && Date.now() - lastTickAt > 30000) onStatus("stale");
  }, 5000);
  connect();
  return {
    close() {
      stoppedPolling = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (watchdogTimer) clearInterval(watchdogTimer);
      try { connection?.stop(); } catch { /* no-op */ }
    },
  };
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
    if (!mapped) continue;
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
      if (stopped || fallbackInFlight.has(code) || Date.now() - (lastReceipt.get(code) || 0) < 12000) return;
      fallbackInFlight.add(code);
      try {
        const quote = await fetchQuote(code);
        if (!stopped && Date.now() - (lastReceipt.get(code) || 0) >= 12000) {
          emit(code, { ...quote, source: quote.source || (isCrypto(code) ? "Binance REST fallback" : "Biquote REST fallback"), stale: false });
          onStatus(code, "polling");
        }
      } catch {
        if (!stopped && !lastReceipt.has(code)) onStatus(code, "error");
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
      "wss://stream.binance.com:9443/stream?streams=" + streams,
      "wss://data-stream.binance.vision/stream?streams=" + streams,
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
  fallbackTimer = setInterval(pollMissingQuotes, 15000);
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
