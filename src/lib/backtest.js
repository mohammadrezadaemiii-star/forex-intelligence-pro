export function runBacktest(candles, options = {}) {
  const { initialBalance = 10000, riskPercent = 1, spreadAtr = 0.03, slippageAtr = 0.02, maxHoldBars = 30 } = options;
  if (!Array.isArray(candles) || candles.length < 120) throw new Error("برای بک‌تست حداقل ۱۲۰ کندل معتبر لازم است.");
  const clean = candles.map(c => ({...c,open:+c.open,high:+c.high,low:+c.low,close:+c.close})).filter(c => [c.open,c.high,c.low,c.close].every(Number.isFinite));
  if(clean.length<120) throw new Error("تعداد کندل معتبر برای بک‌تست کافی نیست.");
  const trades=[]; let balance=initialBalance, peak=balance, maxDrawdown=0, position=null;
  const closes=clean.map(c=>c.close);
  const emaAt=(end,period)=>{if(end<period)return null;const k=2/(period+1);let v=closes[end-period+1];for(let i=end-period+2;i<=end;i++)v=closes[i]*k+v*(1-k);return v;};
  const rsiAt=end=>{if(end<15)return 50;let gain=0,loss=0;for(let i=end-13;i<=end;i++){const d=closes[i]-closes[i-1];gain+=Math.max(d,0);loss+=Math.max(-d,0);}return loss===0?100:100-100/(1+gain/loss);};
  const atrAt=end=>{let sum=0;for(let i=end-13;i<=end;i++){const p=clean[i-1],c=clean[i];sum+=Math.max(c.high-c.low,Math.abs(c.high-p.close),Math.abs(c.low-p.close));}return sum/14;};
  const closePosition=(pos,price,time,reason)=>{const pnl=(pos.side==="long"?price-pos.entry:pos.entry-price)*pos.units;balance+=pnl;trades.push({side:pos.side,entry:pos.entry,exit:price,units:pos.units,pnl,returnPct:pnl/initialBalance*100,reason,entryTime:pos.entryTime,exitTime:time,bars:pos.bars});position=null;peak=Math.max(peak,balance);maxDrawdown=Math.max(maxDrawdown,(peak-balance)/peak*100);};
  for(let i=60;i<clean.length-1;i++){
    const c=clean[i],next=clean[i+1],atr=atrAt(i);if(!Number.isFinite(atr)||atr<=0)continue;
    const fast=emaAt(i,20),slow=emaAt(i,50),prevFast=emaAt(i-1,20),prevSlow=emaAt(i-1,50),rsi=rsiAt(i);
    if(position){
      position.bars++;
      const hitStop=position.side==="long"?c.low<=position.stop:c.high>=position.stop;
      const hitTarget=position.side==="long"?c.high>=position.target:c.low<=position.target;
      if(hitStop&&hitTarget){closePosition(position,position.stop,c.time,"stop_and_target_same_bar_stop_assumed");}
      else if(hitStop)closePosition(position,position.stop,c.time,"stop");
      else if(hitTarget)closePosition(position,position.target,c.time,"target");
      else if(position.bars>=maxHoldBars)closePosition(position,c.close,c.time,"time_exit");
      continue;
    }
    const long=prevFast<=prevSlow&&fast>slow&&rsi>50&&rsi<70;
    const short=prevFast>=prevSlow&&fast<slow&&rsi<50&&rsi>30;
    if(!long&&!short)continue;
    const side=long?"long":"short",entry=next.open+(long?1:-1)*atr*(spreadAtr+slippageAtr),stop=entry+(long?-1:1)*atr*1.5,target=entry+(long?1:-1)*atr*2.5;
    const riskCash=balance*riskPercent/100,units=riskCash/Math.abs(entry-stop);
    if(!Number.isFinite(units)||units<=0)continue;
    position={side,entry,stop,target,units,entryTime:next.time,bars:0};
  }
  if(position){const last=clean.at(-1);closePosition(position,last.close,last.time,"end_of_test");}
  const wins=trades.filter(t=>t.pnl>0),losses=trades.filter(t=>t.pnl<=0),grossProfit=wins.reduce((s,t)=>s+t.pnl,0),grossLoss=Math.abs(losses.reduce((s,t)=>s+t.pnl,0)),net=trades.reduce((s,t)=>s+t.pnl,0);
  const returns=trades.map(t=>t.pnl/initialBalance*100),avg=returns.length?returns.reduce((a,b)=>a+b,0)/returns.length:0;
  let equity=initialBalance,high=equity,maxDD=0;for(const t of trades){equity+=t.pnl;high=Math.max(high,equity);maxDD=Math.max(maxDD,(high-equity)/high*100);}
  return {initialBalance,finalBalance:balance,netProfit:net,returnPct:net/initialBalance*100,trades:trades.length,wins:wins.length,losses:losses.length,winRate:trades.length?wins.length/trades.length*100:0,profitFactor:grossLoss?grossProfit/grossLoss:grossProfit?null:0,expectancy:trades.length?net/trades.length:0,maxDrawdown:maxDD,averageTradePct:avg,firstTime:clean[0].time,lastTime:clean.at(-1).time,assumptions:{riskPercent,spreadAtr,slippageAtr,maxHoldBars},history:trades.slice(-100)};
}
