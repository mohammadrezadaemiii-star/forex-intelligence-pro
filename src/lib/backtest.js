import {analyzeCandles} from "./analysis.js";

export function runBacktest(candles, options = {}) {
  const { initialBalance = 10000, riskPercent = 1, spreadAtr = 0.03, slippageAtr = 0.02, maxHoldBars = 30, higherTimeframeCandles = [], higherTimeframeSeconds = null, candleSeconds = null, language = "fa" } = options;
  if (!Array.isArray(candles) || candles.length < 120) throw new Error("برای بک‌تست حداقل ۱۲۰ کندل معتبر لازم است.");
  const nowSeconds=Math.floor(Date.now()/1000);
  const clean = candles.map(c => ({...c, time:Number(c.time),open:+c.open,high:+c.high,low:+c.low,close:+c.close})).filter(c => [c.time,c.open,c.high,c.low,c.close].every(Number.isFinite)&&(!candleSeconds||c.time+candleSeconds<=nowSeconds)).sort((a,b)=>a.time-b.time);
  if(clean.length<120) throw new Error("تعداد کندل معتبر برای بک‌تست کافی نیست.");
  const higher=[...(higherTimeframeCandles||[])].filter(c=>Number.isFinite(Number(c.time))).sort((a,b)=>a.time-b.time);
  if(higher.length<60) throw new Error("برای بک‌تست منطبق با استراتژی، تاریخچه کافی از تایم‌فریم بالاتر لازم است.");
  const trades=[];let balance=initialBalance,position=null,peak=balance,maxDrawdown=0;
  const atrAt=end=>{let sum=0;for(let i=end-13;i<=end;i++){const p=clean[i-1],c=clean[i];sum+=Math.max(c.high-c.low,Math.abs(c.high-p.close),Math.abs(c.low-p.close));}return sum/14;};
  const updateDrawdown=()=>{peak=Math.max(peak,balance);maxDrawdown=Math.max(maxDrawdown,peak>0?(peak-balance)/peak*100:0);};
  const realize=(pos,price,units)=>{const pnl=(pos.side==="buy"?price-pos.entry:pos.entry-price)*units;balance+=pnl;updateDrawdown();return pnl;};
  const closePosition=(price,time,reason)=>{
    if(!position)return;
    const finalLeg=realize(position,price,position.units);
    const totalPnl=(position.realizedPnl||0)+finalLeg;
    trades.push({side:position.side,entry:position.entry,exit:price,units:position.initialUnits,pnl:totalPnl,returnPct:totalPnl/initialBalance*100,reason,entryTime:position.entryTime,exitTime:time,bars:position.bars,partialAtTarget1:Boolean(position.target1Reached)});
    position=null;
  };
  for(let i=60;i<clean.length;i++){
    const c=clean[i],atr=atrAt(i);if(!Number.isFinite(atr)||atr<=0)continue;
    if(position?.state==="pending"){
      position.bars++;
      const expired=position.bars>3;
      const triggered=position.side==="buy"?c.high>=position.trigger:c.low<=position.trigger;
      if(expired){position=null;continue;}
      if(triggered){const rawFill=position.side==="buy"?Math.max(position.trigger,c.open):Math.min(position.trigger,c.open);position.entry=rawFill+(position.side==="buy"?1:-1)*atr*(spreadAtr+slippageAtr);position.stop=position.initialStop+(position.entry-position.trigger);position.target1=position.entry+(position.side==="buy"?1:-1)*position.riskDistance;position.target2=position.entry+(position.side==="buy"?1:-1)*position.riskDistance*(5/3);position.state="open";position.entryTime=c.time;position.bars=0;}
    }
    if(position?.state==="open"){
      position.bars++;
      const stopHit=position.side==="buy"?c.low<=position.stop:c.high>=position.stop;
      const target1Hit=!position.target1Reached&&(position.side==="buy"?c.high>=position.target1:c.low<=position.target1);
      const target2Hit=position.side==="buy"?c.high>=position.target2:c.low<=position.target2;
      if(stopHit){closePosition(position.stop,c.time,"stop_or_breakeven");continue;}
      if(!position.target1Reached&&target1Hit){
        const partial=position.units*.5;
        position.realizedPnl+=realize(position,position.target1,partial);
        position.units-=partial;position.target1Reached=true;position.stop=position.entry;
        // If both targets occur inside one candle, their intrabar order is unknown.
        // Conservatively close the remainder at target 1 instead of assuming target 2.
        if(target2Hit){closePosition(position.target1,c.time,"ambiguous_targets_conservative");continue;}
      }else if(position.target1Reached&&target2Hit){closePosition(position.target2,c.time,"target_2");continue;}
      if(position?.state==="open"&&position.bars>=maxHoldBars)closePosition(c.close,c.time,"time_exit");
      continue;
    }
    if(position)continue;
    const window=clean.slice(0,i+1);
    // Higher-timeframe candles are only usable after their full interval has closed.
    // This prevents a historical lower-timeframe bar from seeing unfinished HTF data.
    const htfWindow=higher.filter(row=>Number(row.time)+(Number(higherTimeframeSeconds)||0)<=Number(c.time));
    if(htfWindow.length<60)continue;
    let htfAnalysis,current;
    try{htfAnalysis=analyzeCandles(htfWindow,{language});current=analyzeCandles(window,{higherTimeframeDirection:htfAnalysis.directionCode,language});}catch{continue;}
    const plan=current.tradePlan;
    if(!plan||!["buy","sell"].includes(plan.sideCode)||!Number.isFinite(plan.entry)||!Number.isFinite(plan.stop))continue;
    const distance=Math.abs(plan.entry-plan.stop);
    if(!Number.isFinite(distance)||distance<=0)continue;
    const riskCash=balance*Math.min(5,Math.max(.1,riskPercent))/100;
    const units=riskCash/distance;
    position={state:"pending",side:plan.sideCode,trigger:plan.entry,initialStop:plan.stop,stop:plan.stop,riskDistance:distance,units,initialUnits:units,realizedPnl:0,bars:0,entryTime:null,target1Reached:false};
  }
  if(position?.state==="open")closePosition(clean.at(-1).close,clean.at(-1).time,"end_of_test");
  const wins=trades.filter(t=>t.pnl>0),losses=trades.filter(t=>t.pnl<=0),grossProfit=wins.reduce((s,t)=>s+t.pnl,0),grossLoss=Math.abs(losses.reduce((s,t)=>s+t.pnl,0)),net=trades.reduce((s,t)=>s+t.pnl,0);
  return {initialBalance,finalBalance:balance,netProfit:net,returnPct:net/initialBalance*100,trades:trades.length,wins:wins.length,losses:losses.length,winRate:trades.length?wins.length/trades.length*100:0,profitFactor:grossLoss?grossProfit/grossLoss:grossProfit?null:0,expectancy:trades.length?net/trades.length:0,maxDrawdown,averageTradePct:trades.length?trades.reduce((s,t)=>s+t.returnPct,0)/trades.length:0,firstTime:clean[0].time,lastTime:clean.at(-1).time,assumptions:{riskPercent,spreadAtr,slippageAtr,maxHoldBars,usesHigherTimeframe:true,higherTimeframeSeconds,candleSeconds,closedCandlesOnly:true,closedHigherTimeframeOnly:true,partialAtTarget1:true,tradeStatsGroupedByPosition:true,ambiguousIntrabarTargetsHandledConservatively:true},history:trades.slice(-100)};
}
