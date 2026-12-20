const corsHeaders = {
  "Access-Control-Allow-Origin": "https://mohammadrezadaemiii-star.github.io",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-bridge-token",
  "Cache-Control": "no-store",
};

const PROJECT_URL = "https://jpapaabbgfbocivqaryl.supabase.co";
const OWNER_USER_ID = "a53c24d3-1759-4de6-816d-8eef6e04b141";
const EXPECTED_LOGIN = "53352047";
const EXPECTED_SERVER = "Alpari-MT5-Demo";

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function equalSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function finiteNumber(value: unknown, field: string) {
  const number = Number(value);
  if (!Number.isFinite(number) || Math.abs(number) > 1e15) throw new Error("Invalid " + field);
  return number;
}

function getApiKey(env: Record<string, string | undefined>, kind: "anon" | "service") {
  if (kind === "anon" && env.SUPABASE_ANON_KEY) return env.SUPABASE_ANON_KEY;
  if (kind === "service" && env.SUPABASE_SERVICE_ROLE_KEY) return env.SUPABASE_SERVICE_ROLE_KEY;
  const collection = kind === "anon" ? env.SUPABASE_PUBLISHABLE_KEYS : env.SUPABASE_SECRET_KEYS;
  if (collection) {
    try {
      const parsed = JSON.parse(collection);
      if (typeof parsed.default === "string") return parsed.default;
    } catch { /* use legacy env names when available */ }
  }
  return "";
}

async function authenticatedUser(req: Request, anonKey: string) {
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ") || !anonKey) return null;
  const response = await fetch(PROJECT_URL + "/auth/v1/user", {
    headers: { Authorization: authorization, apikey: anonKey },
  });
  if (!response.ok) return null;
  return await response.json().catch(() => null);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const bridgeToken = Deno.env.get("MT5_BRIDGE_TOKEN") || "";
  const anonKey = getApiKey(Deno.env.toObject(), "anon");
  const serviceKey = getApiKey(Deno.env.toObject(), "service");
  if (!bridgeToken || bridgeToken.length < 32 || !serviceKey) {
    return reply({ error: "Bridge backend is not configured" }, 503);
  }

  if (req.method === "POST") {
    const supplied = req.headers.get("x-bridge-token") || "";
    if (!equalSecret(supplied, bridgeToken)) return reply({ error: "Unauthorized bridge" }, 401);
    let payload: Record<string, unknown>;
    try {
      const raw = await req.text();
      if (raw.length > 64000) return reply({ error: "Snapshot too large" }, 413);
      payload = JSON.parse(raw);
    } catch {
      return reply({ error: "Invalid JSON" }, 400);
    }
    if (String(payload.login || "") !== EXPECTED_LOGIN || String(payload.server || "") !== EXPECTED_SERVER) {
      return reply({ error: "Account identity does not match the approved demo account" }, 403);
    }
    try {
      const positions = Array.isArray(payload.positions) ? payload.positions.slice(0, 100) : [];
      const safePositions = positions.map((item) => {
        const p = item as Record<string, unknown>;
        return {
          ticket: String(p.ticket || "").slice(0, 40),
          symbol: String(p.symbol || "").slice(0, 32),
          type: String(p.type || "").slice(0, 12),
          volume: finiteNumber(p.volume, "position volume"),
          price_open: finiteNumber(p.price_open, "open price"),
          price_current: finiteNumber(p.price_current, "current price"),
          profit: finiteNumber(p.profit, "position profit"),
          swap: finiteNumber(p.swap ?? 0, "position swap"),
          sl: finiteNumber(p.sl ?? 0, "stop loss"),
          tp: finiteNumber(p.tp ?? 0, "take profit"),
        };
      });
      const snapshot = {
        user_id: OWNER_USER_ID,
        account_login: EXPECTED_LOGIN,
        server: EXPECTED_SERVER,
        currency: String(payload.currency || "USD").slice(0, 8),
        balance: finiteNumber(payload.balance, "balance"),
        equity: finiteNumber(payload.equity, "equity"),
        margin: finiteNumber(payload.margin ?? 0, "margin"),
        free_margin: finiteNumber(payload.free_margin ?? 0, "free margin"),
        margin_level: finiteNumber(payload.margin_level ?? 0, "margin level"),
        positions: safePositions,
        positions_count: safePositions.length,
        terminal_connected: payload.terminal_connected === true,
        snapshot_at: new Date().toISOString(),
        received_at: new Date().toISOString(),
      };
      const response = await fetch(PROJECT_URL + "/rest/v1/mt5_account_snapshots?on_conflict=user_id", {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: "Bearer " + serviceKey,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(snapshot),
      });
      if (!response.ok) {
        const detail = await response.text();
        console.error("MT5_SNAPSHOT_STORE_FAILED", response.status, detail.slice(0, 300));
        return reply({ error: "Could not store account snapshot" }, 502);
      }
      return reply({ ok: true, mode: "read_only", received_at: snapshot.received_at });
    } catch (error) {
      return reply({ error: String((error as Error)?.message || "Invalid snapshot").slice(0, 160) }, 400);
    }
  }

  const user = await authenticatedUser(req, anonKey);
  if (!user?.id || user.id !== OWNER_USER_ID) return reply({ error: "Sign in with the connected site owner account" }, 401);
  const response = await fetch(
    PROJECT_URL + "/rest/v1/mt5_account_snapshots?select=account_login,server,currency,balance,equity,margin,free_margin,margin_level,positions,positions_count,terminal_connected,snapshot_at,received_at&user_id=eq." + encodeURIComponent(OWNER_USER_ID) + "&limit=1",
    { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey } },
  );
  if (!response.ok) return reply({ error: "Could not read account snapshot" }, 502);
  const rows = await response.json().catch(() => []);
  return reply({ ok: true, mode: "read_only", connected: Array.isArray(rows) && rows.length === 1, snapshot: rows?.[0] || null });
});
