const PROJECT_URL = "https://jpapaabbgfbocivqaryl.supabase.co";
const OWNER_USER_ID = "a53c24d3-1759-4de6-816d-8eef6e04b141";
const EXPECTED_LOGIN = "53352047";
const EXPECTED_SERVER = "Alpari-MT5-Demo";
const ALLOWED_ORIGIN = "https://mohammadrezadaemiii-star.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-bridge-token",
  "Cache-Control": "no-store",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}
function equalSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function apiKey(kind: "anon" | "service") {
  const env = Deno.env.toObject();
  const direct = kind === "anon" ? env.SUPABASE_ANON_KEY : env.SUPABASE_SERVICE_ROLE_KEY;
  if (direct) return direct;
  const collection = kind === "anon" ? env.SUPABASE_PUBLISHABLE_KEYS : env.SUPABASE_SECRET_KEYS;
  if (collection) {
    try {
      const parsed = JSON.parse(collection);
      if (typeof parsed.default === "string") return parsed.default;
    } catch { /* no usable key */ }
  }
  return "";
}
async function userFromRequest(req: Request) {
  const authorization = req.headers.get("Authorization") || "";
  const anon = apiKey("anon");
  if (!authorization.startsWith("Bearer ") || !anon) return null;
  const response = await fetch(PROJECT_URL + "/auth/v1/user", {
    headers: { Authorization: authorization, apikey: anon },
  });
  if (!response.ok) return null;
  return await response.json().catch(() => null);
}
async function serviceRequest(path: string, body: unknown) {
  const secret = apiKey("service");
  if (!secret) throw new Error("Execution backend is not configured");
  return await fetch(PROJECT_URL + path, {
    method: "POST",
    headers: {
      apikey: secret,
      ...(secret.startsWith("sb_secret_") ? {} : { Authorization: "Bearer " + secret }),
      "Content-Type": "application/json", Prefer: "return=representation",
    },
    body: JSON.stringify(body),
  });
}
async function serviceUpsert(path: string, body: unknown) {
  const secret = apiKey("service");
  if (!secret) throw new Error("Execution backend is not configured");
  return await fetch(PROJECT_URL + path, {
    method: "POST",
    headers: {
      apikey: secret,
      ...(secret.startsWith("sb_secret_") ? {} : { Authorization: "Bearer " + secret }),
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=representation",
    },
    body: JSON.stringify(body),
  });
}
async function serviceRead(path: string) {
  const secret = apiKey("service");
  if (!secret) throw new Error("Execution backend is not configured");
  return await fetch(PROJECT_URL + path, {
    headers: {
      apikey: secret,
      ...(secret.startsWith("sb_secret_") ? {} : { Authorization: "Bearer " + secret }),
    },
  });
}
function positive(value: unknown, field: string) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 1e12) throw new Error("Invalid " + field);
  return n;
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.headers.get("Origin") && req.headers.get("Origin") !== ALLOWED_ORIGIN)
    return reply({ error: "Origin not allowed" }, 403);
  if (req.method !== "GET" && req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const bridgeToken = Deno.env.get("MT5_BRIDGE_TOKEN") || "";
  if (bridgeToken.length < 32 || !apiKey("service"))
    return reply({ error: "Execution backend is not configured" }, 503);

  if (req.method === "GET") {
    if (equalSecret(req.headers.get("x-bridge-token") || "", bridgeToken)) {
      const url = new URL(req.url);
      const limit = Math.max(1, Math.min(3, Number(url.searchParams.get("limit") || "1") || 1));
      const response = await serviceRequest("/rest/v1/rpc/claim_mt5_demo_commands", { p_limit: limit });
      if (!response.ok) {
        console.error("MT5_QUEUE_CLAIM_FAILED", response.status, (await response.text()).slice(0, 250));
        return reply({ error: "Could not claim demo commands" }, 502);
      }
      const commands = await response.json().catch(() => []);
      return reply({ ok: true, mode: "demo_only", account_login: EXPECTED_LOGIN,
        server: EXPECTED_SERVER, commands: Array.isArray(commands) ? commands : [] });
    }
    const user = await userFromRequest(req);
    if (!user?.id || user.id !== OWNER_USER_ID)
      return reply({ error: "Sign in with the connected site owner account" }, 401);
    const [terminalResponse, commandsResponse] = await Promise.all([
      serviceRead("/rest/v1/mt5_terminal_state?select=account_login,server,currency,is_demo,equity,daily_closed_pnl_usd,own_open_positions,terminal_connected,execution_enabled,trading_allowed,heartbeat_at&user_id=eq." + encodeURIComponent(OWNER_USER_ID) + "&limit=1"),
      serviceRead("/rest/v1/mt5_order_commands?select=id,symbol,side,volume,max_risk_usd,status,created_at,expires_at,executed_at,broker_order_ticket,broker_deal_ticket,result,error_code,error_message&user_id=eq." + encodeURIComponent(OWNER_USER_ID) + "&order=created_at.desc&limit=10"),
    ]);
    if (!terminalResponse.ok || !commandsResponse.ok)
      return reply({ error: "Could not read demo execution status" }, 502);
    const terminalRows = await terminalResponse.json().catch(() => []);
    const commandRows = await commandsResponse.json().catch(() => []);
    return reply({ ok: true, mode: "demo_only_status",
      server_automation_enabled: Deno.env.get("MT5_DEMO_AUTOMATION_ENABLED") === "true",
      terminal: Array.isArray(terminalRows) ? terminalRows[0] || null : null,
      commands: Array.isArray(commandRows) ? commandRows : [] });
  }

  const raw = await req.text();
  if (raw.length > 12000) return reply({ error: "Request too large" }, 413);
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch { return reply({ error: "Invalid JSON" }, 400); }

  if (req.headers.has("x-bridge-token")) {
    if (!equalSecret(req.headers.get("x-bridge-token") || "", bridgeToken))
      return reply({ error: "Unauthorized terminal" }, 401);
    if (payload.action === "heartbeat") {
      const login = String(payload.login || "");
      const server = String(payload.server || "");
      const currency = String(payload.currency || "");
      const isDemo = payload.is_demo === true;
      const magic = Number(payload.ea_magic);
      const equity = Number(payload.equity);
      const dailyPnl = Number(payload.daily_closed_pnl_usd);
      const ownOpenPositions = Number(payload.own_open_positions);
      const terminalConnected = payload.terminal_connected === true;
      const executionEnabled = payload.execution_enabled === true;
      const tradingAllowed = payload.trading_allowed === true;
      if (login !== EXPECTED_LOGIN || server !== EXPECTED_SERVER || currency !== "USD" || !isDemo || magic !== 26122501 ||
          !Number.isFinite(equity) || equity <= 0 || equity > 1e12 ||
          !Number.isFinite(dailyPnl) || Math.abs(dailyPnl) > 1e9 ||
          !Number.isInteger(ownOpenPositions) || ownOpenPositions < 0 || ownOpenPositions > 100)
        return reply({ error: "Invalid terminal heartbeat or account identity" }, 400);
      const heartbeatAt = new Date().toISOString();
      const stored = await serviceUpsert("/rest/v1/mt5_terminal_state?on_conflict=user_id", {
        user_id: OWNER_USER_ID, account_login: login, server, currency, is_demo: isDemo, ea_magic: magic,
        equity, daily_closed_pnl_usd: dailyPnl, own_open_positions: ownOpenPositions,
        terminal_connected: terminalConnected, execution_enabled: executionEnabled,
        trading_allowed: tradingAllowed, heartbeat_at: heartbeatAt, updated_at: heartbeatAt,
      });
      if (!stored.ok) {
        console.error("MT5_HEARTBEAT_STORE_FAILED", stored.status, (await stored.text()).slice(0, 250));
        return reply({ error: "Could not store terminal heartbeat" }, 502);
      }
      return reply({ ok: true, mode: "demo_only", heartbeat_at: heartbeatAt });
    }
    if (payload.action !== "ack" || typeof payload.id !== "string")
      return reply({ error: "Invalid acknowledgement" }, 400);
    const status = payload.status === "executed" ? "executed" :
      payload.status === "rejected" ? "rejected" : "";
    if (!status) return reply({ error: "Invalid acknowledgement status" }, 400);
    const response = await serviceRequest("/rest/v1/rpc/ack_mt5_demo_command", {
      p_id: payload.id, p_status: status,
      p_order_ticket: payload.order_ticket ? String(payload.order_ticket) : null,
      p_deal_ticket: payload.deal_ticket ? String(payload.deal_ticket) : null,
      p_result: payload.result && typeof payload.result === "object" ? payload.result : {},
      p_error_code: payload.error_code ? String(payload.error_code) : null,
      p_error_message: payload.error_message ? String(payload.error_message) : null,
    });
    if (!response.ok) {
      console.error("MT5_ACK_FAILED", response.status, (await response.text()).slice(0, 250));
      return reply({ error: "Could not acknowledge command" }, 502);
    }
    const accepted = await response.json().catch(() => false);
    return reply({ ok: accepted === true, acknowledged: accepted === true });
  }

  const user = await userFromRequest(req);
  if (!user?.id || user.id !== OWNER_USER_ID)
    return reply({ error: "Sign in with the connected site owner account" }, 401);
  try {
    if (payload.action !== "create_market_order") return reply({ error: "Unsupported action" }, 400);
    const symbol = String(payload.symbol || "").trim().toUpperCase();
    if (!/^[A-Z0-9._-]{3,24}$/.test(symbol)) throw new Error("Invalid symbol");
    let symbolMap: Record<string, { symbol?: string }> = {};
    try { symbolMap = JSON.parse(Deno.env.get("MT5_SYMBOL_MAP") || "{}"); } catch { /* fail closed below */ }
    const allowedSymbols = Object.values(symbolMap).map((item) => String(item?.symbol || "").toUpperCase()).filter(Boolean);
    if (!allowedSymbols.includes(symbol)) throw new Error("Symbol is not present in the approved broker symbol map");
    const side = String(payload.side || "").toLowerCase();
    if (side !== "buy" && side !== "sell") throw new Error("Invalid side");
    const volume = positive(payload.volume, "volume");
    if (volume > 0.10) throw new Error("Volume exceeds hard 0.10 lot demo limit");
    const sl = positive(payload.stop_loss, "stop loss");
    const tp = positive(payload.take_profit, "take profit");
    const maxRiskUsd = positive(payload.max_risk_usd, "maximum risk USD");
    if (side === "buy" && !(sl < tp)) throw new Error("Invalid buy SL/TP ordering");
    if (side === "sell" && !(sl > tp)) throw new Error("Invalid sell SL/TP ordering");
    const key = String(payload.idempotency_key || "");
    if (!/^[A-Za-z0-9._:-]{16,128}$/.test(key)) throw new Error("Invalid idempotency key");
    const response = await serviceRequest("/rest/v1/mt5_order_commands", {
      user_id: OWNER_USER_ID, account_login: EXPECTED_LOGIN, server: EXPECTED_SERVER,
      command_type: "market_order", symbol, side, volume, stop_loss: sl, take_profit: tp,
      idempotency_key: key, status: "pending", max_risk_usd: maxRiskUsd,
      expires_at: new Date(Date.now() + 45000).toISOString(),
    });
    const body = await response.text();
    if (!response.ok) {
      if (response.status === 409) return reply({ error: "Duplicate command key" }, 409);
      console.error("MT5_COMMAND_INSERT_FAILED", response.status, body.slice(0, 250));
      return reply({ error: "Could not enqueue demo command" }, 502);
    }
    let rows: unknown = [];
    try { rows = JSON.parse(body); } catch { /* empty representation */ }
    return reply({ ok: true, mode: "demo_only", command: Array.isArray(rows) ? rows[0] || null : null }, 201);
  } catch (error) {
    return reply({ error: String((error as Error)?.message || "Invalid command").slice(0, 180) }, 400);
  }
});
