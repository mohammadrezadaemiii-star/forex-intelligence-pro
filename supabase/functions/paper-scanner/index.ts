import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { analyzeCandles } from "./analysis.js";

const OWNER_ID = "a53c24d3-1759-4de6-816d-8eef6e04b141";
const WORKER = "https://forex-intelligence-market-data.mohammadrezadaemiii.workers.dev";
const STATIC_MARKETS = [
  {symbol:"OANDA:XAUUSD",label:"XAU/USD"},
  {symbol:"OANDA:XAGUSD",label:"XAG/USD"},
  {symbol:"FX:EURUSD",label:"EUR/USD"},
  {symbol:"FX:GBPUSD",label:"GBP/USD"},
  {symbol:"FX:USDJPY",label:"USD/JPY"},
  {symbol:"FX:USDCHF",label:"USD/CHF"},
  {symbol:"FX:AUDUSD",label:"AUD/USD"},
  {symbol:"FX:USDCAD",label:"USD/CAD"},
  {symbol:"FX:NZDUSD",label:"NZD/USD"},
  {symbol:"FX:EURGBP",label:"EUR/GBP"},
  {symbol:"FX:EURJPY",label:"EUR/JPY"},
  {symbol:"FX:GBPJPY",label:"GBP/JPY"}
];
const STABLE_BASES = new Set(["USDC","FDUSD","TUSD","BUSD","USDP","DAI","USDE","PYUSD","EUR","TRY","BRL","GBP","AUD","BIDR","IDRT","UAH","RUB","ZAR","NGN","PLN","RON","ARS","COP","MXN","JPY","CHF","CAD"]);
async function getMarkets() {
  const markets=[...STATIC_MARKETS];
  try {
    const response=await fetch("https://data-api.binance.vision/api/v3/exchangeInfo?permissions=SPOT",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(10000)});
    const payload=await response.json().catch(()=>null);
    if(!response.ok||!Array.isArray(payload?.symbols))throw new Error("Binance exchange catalog unavailable");
    for(const item of payload.symbols){
      const base=String(item.baseAsset||"").toUpperCase(),quote=String(item.quoteAsset||"").toUpperCase();
      if(item.status!=="TRADING"||quote!=="USDT"||item.isSpotTradingAllowed===false||STABLE_BASES.has(base)||/(UP|DOWN|BULL|BEAR)$/.test(base))continue;
      markets.push({symbol:"BINANCE:"+item.symbol,label:base+"/USDT"});
    }
  } catch(error) {
    console.error("CRYPTO_CATALOG_UNAVAILABLE",String(error?.message||error));
    for(const base of ["BTC","ETH","BNB","SOL","XRP"])markets.push({symbol:"BINANCE:"+base+"USDT",label:base+"/USDT"});
  }
  return [...new Map(markets.map(m=>[m.symbol,m])).values()];
}
const TF_SECONDS = 3600;
const MAX_POSITIONS = 8;
const MAX_OPEN_RISK_PCT = 1.5;
const MAX_DAILY_LOSS_PCT = 2;
const MAX_NOTIONAL_MULTIPLE = 2;
const MAX_SNAPSHOT_AGE_MS = 120000;

function isUsdQuoted(symbol) {
  return typeof symbol === "string" && (symbol.endsWith("/USD") || symbol.endsWith("/USDT"));
}
function riskPercentForQuality(score) {
  if (score >= 93) return 0.5;
  if (score >= 85) return 0.35;
  return 0.25;
}
function sizePaperPosition({ entry, stop, equity, qualityScore }) {
  const distance = Math.abs(entry - stop);
  if (![entry, stop, equity, qualityScore, distance].every(Number.isFinite) || entry <= 0 || distance <= 0 || equity <= 0) return null;
  const requestedRiskCash = equity * riskPercentForQuality(qualityScore) / 100;
  let units = requestedRiskCash / distance;
  const maxNotionalUsd = equity * MAX_NOTIONAL_MULTIPLE;
  const requestedNotionalUsd = units * entry;
  if (requestedNotionalUsd > maxNotionalUsd) units = maxNotionalUsd / entry;
  units = Math.floor(units * 1e8) / 1e8;
  const notionalUsd = units * entry;
  const riskCash = units * distance;
  if (!Number.isFinite(units) || units <= 0 || !Number.isFinite(riskCash) || riskCash <= 0) return null;
  return { units, notionalUsd, riskCash, riskPct: riskCash / equity * 100, requestedRiskPct: riskPercentForQuality(qualityScore) };
}

function json(body, status=200) {
  return new Response(JSON.stringify(body), {status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
}
function sameSecret(a,b) {
  if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;
  let diff=0; for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i); return diff===0;
}
function aggregate4h(rows) {
  const grouped=new Map();
  for(const c of rows){
    const time=Math.floor(Number(c.time)/14400)*14400;
    const old=grouped.get(time);
    if(!old)grouped.set(time,{...c,time});
    else {old.high=Math.max(old.high,c.high);old.low=Math.min(old.low,c.low);old.close=c.close;old.volume+=(c.volume||0);}
  }
  const last=Math.max(...rows.map(x=>Number(x.time)));
  return [...grouped.values()].filter(x=>x.time+14400<=last).sort((a,b)=>a.time-b.time);
}
async function candles(symbol) {
  if(symbol.startsWith("BINANCE:")){
    const pair=symbol.slice(8).toUpperCase();
    const url=new URL("https://data-api.binance.vision/api/v3/klines");
    url.searchParams.set("symbol",pair);url.searchParams.set("interval","1h");url.searchParams.set("limit","500");
    const res=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
    const rows=await res.json().catch(()=>null);
    if(!res.ok||!Array.isArray(rows))throw new Error("binance_history_"+symbol+"_"+res.status);
    return rows.map(r=>({time:Math.floor(Number(r[0])/1000),open:Number(r[1]),high:Number(r[2]),low:Number(r[3]),close:Number(r[4]),volume:Number(r[5]||0)}))
      .filter(c=>Number.isFinite(c.time)&&[c.open,c.high,c.low,c.close].every(Number.isFinite)&&c.high>=c.low).sort((a,b)=>a.time-b.time);
  }
  const url=new URL(WORKER+"/history");
  url.searchParams.set("symbol",symbol); url.searchParams.set("interval","1h"); url.searchParams.set("limit","500");
  const res=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(12000)});
  const body=await res.json().catch(()=>null);
  if(!res.ok||!Array.isArray(body?.data))throw new Error("history_"+symbol+"_"+res.status);
  return body.data.map(r=>({time:Number(r.t),open:Number(r.o),high:Number(r.h),low:Number(r.l),close:Number(r.c),volume:Number(r.v||0)}))
    .filter(c=>Number.isFinite(c.time)&&[c.open,c.high,c.low,c.close].every(Number.isFinite)&&c.high>=c.low)
    .sort((a,b)=>a.time-b.time);
}
function pnlFor(t,exit) {
  const sign=t.sideCode==="buy"?1:-1;
  return (Number(t.units)||0)*(exit-Number(t.entry))*sign*(Number(t.quoteToUsdAtEntry)||1);
}
function touchManagement(payload, bar, now) {
  const t={...payload};
  if(!["pending","open"].includes(t.statusCode))return null;
  const buy=t.sideCode==="buy";
  if(t.statusCode==="pending"){
    const triggered=buy?bar.close>=Number(t.entry)&&bar.high>=Number(t.entry):bar.close<=Number(t.entry)&&bar.low<=Number(t.entry);
    if(!triggered){
      if(t.expiresAt&&Date.parse(t.expiresAt)<now){t.statusCode="closed";t.status="منقضی";t.closedAt=new Date(now).toISOString();t.exit=bar.close;t.pnl=0;return t;}
      return null;
    }
    t.statusCode="open";t.status="باز";t.activatedAt=new Date(now).toISOString();
  }
  let exit=null,reason="";
  if(buy){
    if(bar.low<=Number(t.stop)){exit=Number(t.stop);reason="حد ضرر";}
    else if(bar.high>=Number(t.target2)){exit=Number(t.target2);reason="حد سود دوم";}
  } else {
    if(bar.high>=Number(t.stop)){exit=Number(t.stop);reason="حد ضرر";}
    else if(bar.low<=Number(t.target2)){exit=Number(t.target2);reason="حد سود دوم";}
  }
  if(exit!==null){
    t.statusCode="closed";t.status=reason;t.closedAt=new Date(now).toISOString();t.exit=exit;t.pnl=pnlFor(t,exit);
  }
  return t;
}

Deno.serve(async (req) => {
  if(req.method!=="POST"&&req.method!=="GET")return json({error:"Method not allowed"},405);
  const expected=Deno.env.get("CRON_SECRET")||"";
  if(!expected)return json({error:"Cron secret is not configured"},503);
  const direct=(req.headers.get("x-cron-secret")||"").trim();
  let authorized=sameSecret(direct,expected);
  if(!authorized){
    const timestamp=req.headers.get("x-timestamp")||"";
    const signature=(req.headers.get("x-signature")||"").toLowerCase();
    const seconds=Number(timestamp);
    if(/^\\d{10}$/.test(timestamp)&&Number.isFinite(seconds)&&Math.abs(Math.floor(Date.now()/1000)-seconds)<=300&&/^[a-f0-9]{64}$/.test(signature)){
      const body=await req.text();
      const cryptoKey=await crypto.subtle.importKey("raw",new TextEncoder().encode(expected),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
      const digest=new Uint8Array(await crypto.subtle.sign("HMAC",cryptoKey,new TextEncoder().encode(timestamp+"."+body)));
      const expectedSignature=[...digest].map(x=>x.toString(16).padStart(2,"0")).join("");
      authorized=sameSecret(signature,expectedSignature);
    }
  }
  if(!authorized)return json({error:"Unauthorized"},401);
  const url=Deno.env.get("SUPABASE_URL");
  let secretKeys={};
  try{secretKeys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");}catch{}
  const key=secretKeys.default;
  if(!url||!key)return json({error:"Supabase server credentials are unavailable"},500);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const now=Date.now();
  const accountResult=await db.from("mt5_account_snapshots")
    .select("account_login,server,currency,equity,terminal_connected,snapshot_at")
    .eq("user_id",OWNER_ID).eq("account_login","53352047").eq("server","Alpari-MT5-Demo")
    .order("snapshot_at",{ascending:false}).limit(1).maybeSingle();
  const accountSnapshot=accountResult.data;
  const accountEquity=Number(accountSnapshot?.equity);
  const snapshotAge=accountSnapshot?.snapshot_at ? now-Date.parse(accountSnapshot.snapshot_at) : Infinity;
  const accountReady=!accountResult.error&&accountSnapshot?.terminal_connected===true&&accountSnapshot?.currency==="USD"&&
    Number.isFinite(accountEquity)&&accountEquity>0&&snapshotAge>=-30000&&snapshotAge<=MAX_SNAPSHOT_AGE_MS;
  const markets=await getMarkets();
  const stateResult=await db.from("scanner_state").select("next_offset").eq("id",true).maybeSingle();
  if(stateResult.error)return json({error:"scanner_state_read_failed",detail:stateResult.error.message},500);
  const offset=Number(stateResult.data?.next_offset)||0;
  const batch=Array.from({length:6},(_,i)=>markets[(offset+i)%markets.length]);
  const ownerTrades=await db.from("paper_trades").select("id,trade_key,status,payload,opened_at,closed_at,pnl")
    .eq("user_id",OWNER_ID).in("status",["pending","open"]).limit(100);
  if(ownerTrades.error)return json({error:"paper_trades_read_failed",detail:ownerTrades.error.message},500);
  const activeRows=ownerTrades.data||[];
  const results=[], errors=[], analyses=new Map();
  let opened=0,closed=0,updated=0;
  for(const market of batch){
    let rows;
    try{rows=await candles(market.symbol);}catch(e){errors.push(String(e.message||e));continue;}
    const nowSec=Math.floor(now/1000);
    const closedBars=rows.filter(r=>r.time+TF_SECONDS<=nowSec);
    if(closedBars.length<100){errors.push("insufficient_closed_history_"+market.symbol);continue;}
    const higher=aggregate4h(closedBars);
    if(higher.length<60){errors.push("insufficient_higher_tf_"+market.symbol);continue;}
    let higherAnalysis,base;
    try{
      higherAnalysis=analyzeCandles(higher,{language:"en"});
      base=analyzeCandles(closedBars,{higherTimeframeDirection:higherAnalysis.directionCode,language:"en"});
    }catch(e){errors.push("analysis_failed_"+market.symbol);continue;}
    const bar=closedBars.at(-1),ageSeconds=Math.max(0,nowSec-bar.time-TF_SECONDS);
    const fresh=ageSeconds<=TF_SECONDS*2.5;
    const plan=base.tradePlan||{};
    const side=plan.sideCode==="buy"?"buy":plan.sideCode==="sell"?"sell":"wait";
    const alignedStructure=(side==="buy"&&base.structure?.code==="bullish")||(side==="sell"&&base.structure?.code==="bearish");
    const alignedHigher=(side==="buy"&&higherAnalysis.directionCode==="bullish")||(side==="sell"&&higherAnalysis.directionCode==="bearish");
    const trendPoints=Math.min(15,Math.max(0,((Number(base.adx)||0)-15)*0.75));
    const momentumPoints=Math.min(20,Math.abs(Number(base.score)||0)*4);
    const qualityScore=Math.round(Math.min(100,trendPoints+momentumPoints+(alignedStructure?15:0)+(alignedHigher?20:0)+(side!=="wait"?20:0)+(fresh?10:0)));
    results.push({symbol:market.symbol,label:market.label,last:base.last,qualityScore,side,fresh,structure:base.structure?.code,higher:higherAnalysis.directionCode});
    analyses.set(market.symbol,{bar,base});
    // Manage existing positions using the latest completed OHLC candle from this exact market.
    for(const row of activeRows.filter(x=>x.payload?.symbol===market.label)){
      const next=touchManagement(row.payload,bar,now);
      if(!next)continue;
      const update={status:next.statusCode,payload:next,closed_at:next.closedAt||null,pnl:Number.isFinite(Number(next.pnl))?Number(next.pnl):null,updated_at:new Date(now).toISOString()};
      const saved=await db.from("paper_trades").update(update).eq("id",row.id).eq("user_id",OWNER_ID);
      if(saved.error)errors.push("trade_update_failed_"+row.trade_key);else{updated++;if(next.statusCode==="closed")closed++;}
    }
  }
  // One highest-ranked valid paper candidate per run. The system never sends broker orders.
  const activeNow=await db.from("paper_trades").select("trade_key,payload,status")
    .eq("user_id",OWNER_ID).in("status",["pending","open"]).limit(100);
  if(activeNow.error)return json({error:"active_positions_read_failed",detail:activeNow.error.message},500);
  const active=activeNow.data||[];
  const already=new Set(active.map(x=>x.payload?.symbol));
  const daily=await db.from("paper_trades").select("pnl,closed_at,payload").eq("user_id",OWNER_ID).eq("status","closed").gte("closed_at",new Date(new Date(now).setUTCHours(0,0,0,0)).toISOString()).limit(500);
  if(daily.error)errors.push("daily_pnl_read_failed");
  const dailyPnl=(daily.data||[]).filter(x=>isUsdQuoted(x.payload?.symbol)).reduce((sum,x)=>sum+(Number(x.pnl)||0),0);
  const openRisk=active.reduce((sum,x)=>sum+(Number(x.payload?.riskCash)||0),0);
  const candidates=results.filter(x=>x.fresh&&x.qualityScore>=75&&["buy","sell"].includes(x.side)&&((x.side==="buy"&&x.structure==="bullish"&&x.higher==="bullish")||(x.side==="sell"&&x.structure==="bearish"&&x.higher==="bearish"))&&!already.has(x.label))
    .sort((a,b)=>b.qualityScore-a.qualityScore);
  if(accountReady&&active.length<MAX_POSITIONS&&dailyPnl>-accountEquity*MAX_DAILY_LOSS_PCT/100&&openRisk<accountEquity*MAX_OPEN_RISK_PCT/100&&candidates.length){
    const best=candidates[0];
    const market=markets.find(x=>x.symbol===best.symbol);
    const snapshot=analyses.get(best.symbol);
    if(snapshot){
      const a=snapshot.base,p=a.tradePlan||{},entry=Number(p.entry),stop=Number(p.stop),target1=Number(p.target1),target2=Number(p.target2);
      const rr=Math.abs(target2-entry)/Math.abs(entry-stop);
      const sizing=isUsdQuoted(market?.label)?sizePaperPosition({entry,stop,equity:accountEquity,qualityScore:best.qualityScore}):null;
      const riskCash=sizing?.riskCash||0;
      if(p.sideCode===best.side&&sizing&&[entry,stop,target1,target2].every(Number.isFinite)&&entry>0&&Math.abs(entry-stop)>0&&rr>=1.5&&riskCash+openRisk<=accountEquity*MAX_OPEN_RISK_PCT/100){
        const candleTime=Number(a.updatedAt)||0;
        const tradeKey="server-scan-"+best.symbol.replace(/[^A-Z0-9]/gi,"")+"-"+candleTime;
        const duplicate=await db.from("paper_trades").select("id").eq("user_id",OWNER_ID).eq("trade_key",tradeKey).maybeSingle();
        if(!duplicate.error&&!duplicate.data){
          const {units,notionalUsd,riskPct,requestedRiskPct}=sizing,openedAt=new Date(now).toISOString();
          const payload={id:tradeKey,symbol:market.label,side:p.side,sideCode:p.sideCode,price:entry,entry,stop,target1,target2,units,notionalUsd,riskCash,riskPct,requestedRiskPct,expectedProfit:units*Math.abs(target2-entry),pnlCurrency:"USD",quoteToUsdAtEntry:1,accountEquityAtEntry:accountEquity,time:openedAt,expiresAt:new Date(now+3*3600000).toISOString(),timeframe:"60",status:"در انتظار ورود",statusCode:"pending",source:"smart-scanner-server",qualityScore:best.qualityScore};
          const inserted=await db.from("paper_trades").insert({user_id:OWNER_ID,trade_key:tradeKey,symbol:market.label,timeframe:"60",side:p.sideCode,status:"pending",opened_at:openedAt,payload});
          if(inserted.error)errors.push("trade_insert_failed_"+inserted.error.message);else opened++;
        }
      }
    }
  }
  const nextOffset=(offset+batch.length)%markets.length;
  const stateSave=await db.from("scanner_state").upsert({id:true,next_offset:nextOffset,updated_at:new Date(now).toISOString()},{onConflict:"id"});
  if(stateSave.error)errors.push("scanner_state_write_failed");
  return json({ok:true,mode:"paper-only",catalogSize:markets.length,scanned:batch.map(x=>x.label),results,opened,closed,updated,nextOffset,activeCount:active.length,account:{ready:accountReady,equityUsd:accountReady?accountEquity:null,snapshotAgeMs:Number.isFinite(snapshotAge)?snapshotAge:null},errors:[...errors,...(!accountReady?["fresh_usd_demo_account_snapshot_required"]:[])].slice(0,10),settings:{sizing:"equity-and-signal-strength",riskTiersPct:{standard:0.25,strong:0.35,veryStrong:0.5},maxPositions:MAX_POSITIONS,maxOpenRiskPct:MAX_OPEN_RISK_PCT,maxDailyLossPct:MAX_DAILY_LOSS_PCT,maxNotionalMultiple:MAX_NOTIONAL_MULTIPLE,usdQuotedMarketsOnly:true}});
});