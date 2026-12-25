import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { analyzeCandles } from "./analysis.js";

const OWNER_ID = "a53c24d3-1759-4de6-816d-8eef6e04b141";
const EXPECTED_LOGIN = "53352047";
const EXPECTED_SERVER = "Alpari-MT5-Demo";
const WORKER = "https://forex-intelligence-market-data.mohammadrezadaemiii.workers.dev";
const MARKETS = [
  { symbol: "FX:EURUSD", label: "EUR/USD" },
  { symbol: "FX:GBPUSD", label: "GBP/USD" },
  { symbol: "FX:AUDUSD", label: "AUD/USD" },
  { symbol: "FX:NZDUSD", label: "NZD/USD" },
];
// Only mapped USD-quoted FX majors are eligible for broker execution.
const TF_SECONDS = 3600;
const MAX_VOLUME = 0.10;
const MAX_OPEN_RISK_PCT = 1.5;
const SNAPSHOT_MAX_AGE_SECONDS = 120;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0; for (let i=0;i<a.length;i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function loadObject(name: string) {
  try { const value = JSON.parse(Deno.env.get(name) || "{}"); return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
  catch { return {}; }
}
async function candles(symbol: string) {
  const url = new URL(WORKER + "/history");
  url.searchParams.set("symbol", symbol);
  url.searchParams.set("interval", "1h");
  url.searchParams.set("limit", "500");
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12000) });
  const body = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(body?.data)) throw new Error("history_unavailable_" + symbol);
  return body.data.map((r: any) => ({ time:Number(r.t), open:Number(r.o), high:Number(r.h), low:Number(r.l), close:Number(r.c), volume:Number(r.v || 0) }))
    .filter((c: any) => Number.isFinite(c.time) && [c.open,c.high,c.low,c.close].every(Number.isFinite) && c.high >= c.low)
    .sort((a: any,b: any) => a.time-b.time);
}
function aggregate4h(rows: any[]) {
  const grouped = new Map<number, any>();
  for (const c of rows) {
    const time = Math.floor(Number(c.time)/14400)*14400;
    const old = grouped.get(time);
    if (!old) grouped.set(time,{...c,time});
    else { old.high=Math.max(old.high,c.high); old.low=Math.min(old.low,c.low); old.close=c.close; old.volume+=(c.volume||0); }
  }
  const last = Math.max(...rows.map(x=>Number(x.time)));
  return [...grouped.values()].filter(x=>x.time+14400<=last).sort((a,b)=>a.time-b.time);
}
function riskFraction(quality: number) {
  if (quality >= 93) return 0.005;
  if (quality >= 85) return 0.0035;
  if (quality >= 75) return 0.0025;
  return 0;
}
function normalizeVolume(raw: number, spec: any) {
  const step = Number(spec.volumeStep), min = Number(spec.volumeMin), max = Math.min(Number(spec.volumeMax), MAX_VOLUME);
  if (![step,min,max].every(Number.isFinite) || step<=0 || min<=0 || max<min) return 0;
  const volume = Math.floor((raw+1e-10)/step)*step;
  const digits = step<0.001 ? 4 : step<0.01 ? 3 : 2;
  const rounded = Number(volume.toFixed(digits));
  return rounded>=min && rounded<=max ? rounded : 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST" && req.method !== "GET") return json({error:"Method not allowed"},405);
  const cron = Deno.env.get("CRON_SECRET") || "";
  if (cron.length < 24 || !sameSecret((req.headers.get("x-cron-secret")||"").trim(),cron)) return json({error:"Unauthorized"},401);
  if (Deno.env.get("MT5_DEMO_AUTOMATION_ENABLED") !== "true") return json({ok:true,mode:"demo-only",automation:"off",reason:"server_kill_switch"});
  const url = Deno.env.get("SUPABASE_URL") || "";
  const secretKeys = loadObject("SUPABASE_SECRET_KEYS");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || secretKeys.default;
  if (!url || typeof serviceKey !== "string" || !serviceKey) return json({error:"Supabase service credentials unavailable"},503);
  const symbolMap = loadObject("MT5_SYMBOL_MAP");
  const db = createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const now = Date.now();

  const snapResult = await db.from("mt5_account_snapshots")
    .select("account_login,server,currency,balance,equity,positions,positions_count,terminal_connected,snapshot_at")
    .eq("user_id",OWNER_ID).maybeSingle();
  if (snapResult.error || !snapResult.data) return json({ok:false,mode:"demo-only",reason:"account_snapshot_unavailable"},503);
  const snap = snapResult.data;
  const snapshotAge = (now-Date.parse(snap.snapshot_at))/1000;
  if (String(snap.account_login)!==EXPECTED_LOGIN || snap.server!==EXPECTED_SERVER || snap.currency!=="USD" ||
      snap.terminal_connected!==true || !Number.isFinite(snapshotAge) || snapshotAge<0 || snapshotAge>SNAPSHOT_MAX_AGE_SECONDS)
    return json({ok:false,mode:"demo-only",reason:"account_snapshot_stale_or_identity_mismatch",snapshotAgeSeconds:snapshotAge},409);
  const equity = Number(snap.equity), balance = Number(snap.balance);
  if (!Number.isFinite(equity) || !Number.isFinite(balance) || equity<=0 || balance<=0)
    return json({ok:false,mode:"demo-only",reason:"invalid_account_equity"},409);
  const terminalResult = await db.from("mt5_terminal_state")
    .select("account_login,server,currency,is_demo,ea_magic,equity,daily_closed_pnl_usd,own_open_positions,terminal_connected,execution_enabled,trading_allowed,heartbeat_at")
    .eq("user_id",OWNER_ID).maybeSingle();
  if (terminalResult.error || !terminalResult.data)
    return json({ok:false,mode:"demo-only",reason:"terminal_heartbeat_unavailable"},503);
  const terminal = terminalResult.data;
  const heartbeatAge = (now-Date.parse(terminal.heartbeat_at))/1000;
  const terminalEquity = Number(terminal.equity);
  const dailyClosedPnl = Number(terminal.daily_closed_pnl_usd);
  if (terminal.account_login!==EXPECTED_LOGIN || terminal.server!==EXPECTED_SERVER || terminal.currency!=="USD" || terminal.is_demo!==true ||
      Number(terminal.ea_magic)!==26122501 || terminal.terminal_connected!==true || terminal.execution_enabled!==true || terminal.trading_allowed!==true ||
      !Number.isFinite(heartbeatAge) || heartbeatAge<0 || heartbeatAge>SNAPSHOT_MAX_AGE_SECONDS ||
      !Number.isFinite(terminalEquity) || terminalEquity<=0 ||
      Math.abs(terminalEquity-equity)>Math.max(10,equity*0.02) ||
      !Number.isFinite(dailyClosedPnl) || Number(terminal.own_open_positions)!==0)
    return json({ok:false,mode:"demo-only",reason:"terminal_heartbeat_stale_or_mismatched",heartbeatAgeSeconds:heartbeatAge},409);
  const dailyLossLimit = Math.min(25,equity*0.02);
  if (dailyClosedPnl <= -dailyLossLimit)
    return json({ok:true,mode:"demo-only",queued:false,reason:"daily_loss_lock",dailyClosedPnlUsd:Number(dailyClosedPnl.toFixed(2)),dailyLossLimitUsd:Number(dailyLossLimit.toFixed(2))});

  const positions = Array.isArray(snap.positions) ? snap.positions : [];
  if (Number(snap.positions_count || positions.length)!==0 || positions.length!==0)
    return json({ok:true,mode:"demo-only",queued:false,reason:"existing_account_position_blocks_new_entry"});

  const expirySweep = await db.from("mt5_order_commands")
    .update({status:"expired",error_code:"COMMAND_EXPIRED",error_message:"Command expired before terminal claim"})
    .eq("user_id",OWNER_ID).eq("status","pending").lte("expires_at",new Date(now).toISOString());
  if (expirySweep.error) return json({error:"expired_command_cleanup_failed"},500);
  const active = await db.from("mt5_order_commands").select("id,status")
    .eq("user_id",OWNER_ID).in("status",["pending","claimed"]).limit(5);
  if (active.error) return json({error:"command_queue_read_failed"},500);
  if ((active.data||[]).length) return json({ok:true,mode:"demo-only",queued:false,reason:"command_already_active"});

  const candidates:any[] = [], errors:string[] = [];
  for (const market of MARKETS) {
    const spec = symbolMap[market.label];
    if (!spec || typeof spec.symbol!=="string" || !/^[A-Z0-9._-]{3,24}$/.test(spec.symbol) ||
        Number(spec.contractSize)<=0 || Number(spec.volumeStep)<=0 || Number(spec.volumeMin)<=0) {
      errors.push("symbol_mapping_missing_"+market.label); continue;
    }
    try {
      const rows = await candles(market.symbol);
      const nowSec = Math.floor(now/1000);
      const closed = rows.filter((r:any)=>r.time+TF_SECONDS<=nowSec);
      if (closed.length<100) { errors.push("insufficient_history_"+market.label); continue; }
      const higher = aggregate4h(closed);
      if (higher.length<60) { errors.push("insufficient_higher_tf_"+market.label); continue; }
      const higherAnalysis = analyzeCandles(higher,{language:"en"});
      const base = analyzeCandles(closed,{higherTimeframeDirection:higherAnalysis.directionCode,language:"en"});
      const bar = closed.at(-1);
      const age = Math.max(0,nowSec-bar.time-TF_SECONDS);
      const fresh = age<=TF_SECONDS*2.5;
      const plan = base.tradePlan || {};
      const side = plan.sideCode==="buy"?"buy":plan.sideCode==="sell"?"sell":"wait";
      const alignedStructure = (side==="buy"&&base.structure?.code==="bullish")||(side==="sell"&&base.structure?.code==="bearish");
      const alignedHigher = (side==="buy"&&higherAnalysis.directionCode==="bullish")||(side==="sell"&&higherAnalysis.directionCode==="bearish");
      const trendPoints = Math.min(15,Math.max(0,((Number(base.adx)||0)-15)*0.75));
      const momentumPoints = Math.min(20,Math.abs(Number(base.score)||0)*4);
      const quality = Math.round(Math.min(100,trendPoints+momentumPoints+(alignedStructure?15:0)+(alignedHigher?20:0)+(side!=="wait"?20:0)+(fresh?10:0)));
      const entry = Number(bar.close), stop = Number(plan.stop), target = Number(plan.target2);
      if (!fresh || quality<75 || !["buy","sell"].includes(side) || !alignedStructure || !alignedHigher ||
          ![entry,stop,target].every(Number.isFinite) || entry<=0 ||
          (side==="buy" && !(stop<entry && target>entry)) ||
          (side==="sell" && !(target<entry && stop>entry))) continue;
      const rr = Math.abs(target-entry)/Math.abs(entry-stop);
      if (!Number.isFinite(rr) || rr<1.5) continue;
      const fraction = riskFraction(quality);
      const riskCash = equity*fraction;
      const contract = Number(spec.contractSize);
      const volume = normalizeVolume(riskCash/(contract*Math.abs(entry-stop)),spec);
      if (!volume) { errors.push("risk_below_broker_minimum_"+market.label); continue; }
      const actualRisk = volume*contract*Math.abs(entry-stop);
      if (actualRisk>equity*MAX_OPEN_RISK_PCT/100 || actualRisk>riskCash*1.02) continue;
      candidates.push({market,spec,side,quality,entry,stop,target,volume,actualRisk,candleTime:Number(bar.time),rr});
    } catch (e) { errors.push("analysis_failed_"+market.label+":"+String((e as Error)?.message||e).slice(0,80)); }
  }
  candidates.sort((a,b)=>b.quality-a.quality);
  if (!candidates.length) return json({ok:true,mode:"demo-only",queued:false,reason:"no_qualified_mapped_signal",errors:errors.slice(0,8)});
  const best = candidates[0];
  const idempotency = "scan-"+best.market.label.replace(/[^A-Z0-9]/gi,"")+"-"+best.candleTime+"-"+best.side;
  const expiresAt = new Date(now+45000).toISOString();
  const inserted = await db.from("mt5_order_commands").insert({
    user_id:OWNER_ID,account_login:EXPECTED_LOGIN,server:EXPECTED_SERVER,command_type:"market_order",
    symbol:best.spec.symbol,side:best.side,volume:best.volume,stop_loss:best.stop,take_profit:best.target,
    max_risk_usd:Number(best.actualRisk.toFixed(2)),
    idempotency_key:idempotency,status:"pending",expires_at:expiresAt,
  }).select("id,symbol,side,volume,stop_loss,take_profit,expires_at").single();
  if (inserted.error) {
    if (inserted.error.code==="23505") return json({ok:true,mode:"demo-only",queued:false,reason:"duplicate_signal"});
    console.error("MT5_DEMO_COMMAND_INSERT_FAILED",inserted.error.message);
    return json({error:"Could not enqueue demo command"},500);
  }
  return json({ok:true,mode:"demo-only",queued:true,command:inserted.data,
    risk:{qualityScore:best.quality,riskCashUsd:Number(best.actualRisk.toFixed(2)),equityUsd:Number(equity.toFixed(2)),riskPercent:Number((best.actualRisk/equity*100).toFixed(3)),riskReward:Number(best.rr.toFixed(2))},
    scanned:MARKETS.map(x=>x.label),errors:errors.slice(0,8)});
});
