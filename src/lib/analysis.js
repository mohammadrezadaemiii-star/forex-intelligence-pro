export function ema(values, period) {
 if(!Array.isArray(values)||values.length<period)return null;
 const k=2/(period+1);let value=values.slice(0,period).reduce((a,b)=>a+b,0)/period;
 for(const price of values.slice(period))value=price*k+value*(1-k);
 return value;
}
export function rsi(values,period=14){
 if(values.length<=period)return null;
 let gains=0,losses=0;
 for(let i=1;i<=period;i++){const d=values[i]-values[i-1];if(d>=0)gains+=d;else losses-=d;}
 let avgGain=gains/period,avgLoss=losses/period;
 for(let i=period+1;i<values.length;i++){const d=values[i]-values[i-1];avgGain=(avgGain*(period-1)+Math.max(d,0))/period;avgLoss=(avgLoss*(period-1)+Math.max(-d,0))/period;}
 if(avgLoss===0)return 100;return 100-(100/(1+avgGain/avgLoss));
}
export function analyzeCandles(candles){
 if(!Array.isArray(candles)||candles.length<60)throw new Error('برای تحلیل معتبر حداقل ۶۰ کندل لازم است.');
 const close=candles.map(x=>Number(x.close)),highs=candles.map(x=>Number(x.high)),lows=candles.map(x=>Number(x.low));
 if(close.some(x=>!Number.isFinite(x))||highs.some(x=>!Number.isFinite(x))||lows.some(x=>!Number.isFinite(x)))throw new Error('داده کندلی ناقص یا نامعتبر است.');
 const last=close.at(-1),e20=ema(close,20),e50=ema(close,50),e200=ema(close,200),r=rsi(close);
 const macdLine=close.map((_,i)=>{const f=ema(close.slice(0,i+1),12),s=ema(close.slice(0,i+1),26);return f===null||s===null?null:f-s;}).filter(Number.isFinite);
 const signal=ema(macdLine,9),macd=macdLine.at(-1),histogram=macd-signal;
 const tr=candles.slice(1).map((c,i)=>Math.max(highs[i+1]-lows[i+1],Math.abs(highs[i+1]-close[i]),Math.abs(lows[i+1]-close[i])));
 const atr=tr.slice(-14).reduce((a,b)=>a+b,0)/Math.min(14,tr.length);
 const sample=close.slice(-20),mean=sample.reduce((a,b)=>a+b,0)/sample.length,variance=sample.reduce((a,b)=>a+(b-mean)**2,0)/sample.length,deviation=Math.sqrt(variance);
 const recent=candles.slice(-21,-1),support=Math.min(...recent.map(x=>Number(x.low))),resistance=Math.max(...recent.map(x=>Number(x.high)));
 let score=0,reasons=[];
 if(e20>e50){score++;reasons.push('EMA 20 بالاتر از EMA 50 است');}else{score--;reasons.push('EMA 20 پایین‌تر از EMA 50 است');}
 if(last>e20){score++;reasons.push('قیمت بالاتر از EMA 20 قرار دارد');}else{score--;reasons.push('قیمت پایین‌تر از EMA 20 قرار دارد');}
 if(macd>signal){score++;reasons.push('MACD بالاتر از خط سیگنال است');}else{score--;reasons.push('MACD پایین‌تر از خط سیگنال است');}
 if(r>=55&&r<70){score++;reasons.push('مومنتوم RSI صعودی است');}else if(r<=45&&r>30){score--;reasons.push('مومنتوم RSI نزولی است');}else if(r>=70)reasons.push('RSI در ناحیه اشباع خرید است');else if(r<=30)reasons.push('RSI در ناحیه اشباع فروش است');
 if(e200!==null){if(last>e200){score++;reasons.push('قیمت بالاتر از EMA 200 است');}else{score--;reasons.push('قیمت پایین‌تر از EMA 200 است');}}
 const direction=score>=2?'صعودی':score<=-2?'نزولی':'خنثی';
 const longReady=score>=3&&last>e20&&r>=50&&r<70&&macd>signal;
 const shortReady=score<=-3&&last<e20&&r<=50&&r>30&&macd<signal;
 const buffer=atr*0.1;
 let tradePlan;
 if(longReady){
  const entry=resistance+buffer,stop=entry-1.5*atr;
  tradePlan={side:'خرید مشروط',entry,stop,target1:entry+1.5*atr,target2:entry+2.5*atr,trigger:'پس از بسته‌شدن یک کندل بالای مقاومت محاسباتی و تأیید شکست',riskReward:2.5/1.5,validityBars:3,reason:'روند، مومنتوم و MACD هم‌جهت‌اند؛ ورود فقط پس از شکست تأییدشده.'};
 }else if(shortReady){
  const entry=support-buffer,stop=entry+1.5*atr;
  tradePlan={side:'فروش مشروط',entry,stop,target1:entry-1.5*atr,target2:entry-2.5*atr,trigger:'پس از بسته‌شدن یک کندل زیر حمایت محاسباتی و تأیید شکست',riskReward:2.5/1.5,validityBars:3,reason:'روند، مومنتوم و MACD نزولی‌اند؛ ورود فقط پس از شکست تأییدشده.'};
 }else{
  tradePlan={side:'فعلاً صبر',entry:null,stop:null,target1:null,target2:null,trigger:'تا هم‌جهت‌شدن روند، مومنتوم و MACD یا شکست معتبر حمایت/مقاومت',riskReward:null,validityBars:0,reason:'شرایط ورود با فیلترهای محافظه‌کارانه هم‌زمان نشده است.'};
 }
 return {last,ema20:e20,ema50:e50,ema200:e200,rsi:r,macd,macdSignal:signal,macdHistogram:histogram,atr,bollingerUpper:mean+2*deviation,bollingerMiddle:mean,bollingerLower:mean-2*deviation,support,resistance,score,direction,reasons,count:candles.length,updatedAt:candles.at(-1).time,tradePlan};
}
