const keyOf = s => [s.symbol,s.timeframe,s.candleTime,s.sideCode].join('|');

export function recordSignal(history, signal) {
  if (!signal || !['buy','sell'].includes(signal.sideCode)) return history;
  const key=keyOf(signal);
  if (history.some(item=>item.key===key)) return history;
  return [{...signal,key,status:'pending',createdAt:new Date().toISOString(),barsObserved:0,entryReached:false,target1Reached:false},...history].slice(0,500);
}

export function evaluateSignals(history, symbol, timeframe, candles) {
  if (!Array.isArray(candles) || !candles.length) return history;
  const rows=[...candles].sort((a,b)=>Number(a.time)-Number(b.time));
  let changed=false;
  const next=history.map(signal=>{
    if(signal.symbol!==symbol||signal.timeframe!==timeframe||!['pending','open','partial'].includes(signal.status))return signal;
    let s={...signal};
    const future=rows.filter(c=>Number(c.time)>Number(s.candleTime));
    for(const c of future){
      if(!['pending','open','partial'].includes(s.status))break;
      if(s.lastEvaluatedCandleTime!=null&&Number(c.time)<=Number(s.lastEvaluatedCandleTime))continue;
      s.lastEvaluatedCandleTime=Number(c.time);
      s.barsObserved++;
      const high=Number(c.high),low=Number(c.low),open=Number(c.open);
      if(![high,low,open].every(Number.isFinite))continue;
      if(s.status==='pending'){
        if(s.barsObserved>3){s.status='expired';s.outcome='expired';s.resolvedAt=c.time;break;}
        const triggered=s.sideCode==='buy'?high>=s.entry:low<=s.entry;
        if(!triggered)continue;
        s.entryReached=true;s.status='open';s.activatedAt=c.time;
        s.actualEntry=s.sideCode==='buy'?Math.max(s.entry,open):Math.min(s.entry,open);
      }
      const stopHit=s.sideCode==='buy'?low<=s.stop:high>=s.stop;
      const t1Hit=!s.target1Reached&&(s.sideCode==='buy'?high>=s.target1:low<=s.target1);
      const t2Hit=s.sideCode==='buy'?high>=s.target2:low<=s.target2;
      // Conservative intrabar assumption: if stop and a target are both touched, count the stop first.
      if(stopHit){s.status='resolved';s.outcome=s.target1Reached?'breakeven_after_partial':'loss';s.exitPrice=s.stop;s.resolvedAt=c.time;break;}
      if(t2Hit){s.status='resolved';s.outcome='win';s.exitPrice=s.target2;s.resolvedAt=c.time;break;}
      if(t1Hit){s.target1Reached=true;s.status='partial';s.stop=s.actualEntry||s.entry;s.firstTargetAt=c.time;}
    }
    if(s!==signal)changed=true;
    return s;
  });
  return changed?next:history;
}
