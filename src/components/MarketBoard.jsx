import React,{useEffect,useMemo,useState} from 'react';
import {Activity,Clock3,Wifi,WifiOff} from 'lucide-react';

const price=value=>Number.isFinite(value)?value.toLocaleString('en-US',{maximumFractionDigits:6}):'—';
const ageText=(seconds,language)=>seconds<2?(language==='fa'?'همین الان':'just now'):seconds<60?(language==='fa'?seconds+' ثانیه پیش':seconds+'s ago'):seconds<3600?(language==='fa'?Math.floor(seconds/60)+' دقیقه پیش':Math.floor(seconds/60)+'m ago'):(language==='fa'?Math.floor(seconds/3600)+' ساعت پیش':Math.floor(seconds/3600)+'h ago');

export default function MarketBoard({markets,quotes={},statuses={},selected,onSelect,language='fa'}){
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
 const rows=useMemo(()=>markets.map(m=>{const q=quotes[m.symbol];const received=Number(q?.receivedAt)||0;const localAge=received?Math.max(0,Math.floor((now-received)/1000)):Infinity;const providerAge=Number(q?.quoteAgeSeconds)||0;const age=Math.max(localAge,providerAge);return {...m,quote:q,status:statuses[m.symbol]||'connecting',age,hasQuote:Number.isFinite(Number(q?.price))&&Number(q.price)>0,stale:age>30};}),[markets,quotes,statuses,now]);
 const live=rows.filter(r=>r.hasQuote&&!r.stale).length;
 return <section className="panel market-board">
  <div className="panel-head"><div><span className="eyebrow">MULTI-ASSET LIVE TAPE</span><h3>{language==='fa'?'تابلوی زنده بازارها':'Live market board'}</h3></div><span className="market-board-status">{live>0?<Wifi size={14}/>:<WifiOff size={14}/>} {live} / {markets.length} {language==='fa'?'جریان تازه':'fresh feeds'}</span></div>
  <div className="market-board-table">
   <div className="market-board-row market-board-head"><span>{language==='fa'?'نماد':'Instrument'}</span><span>{language==='fa'?'آخرین قیمت':'Last'}</span><span>{language==='fa'?'خرید / فروش':'Bid / Ask'}</span><span>{language==='fa'?'وضعیت و زمان':'Status / age'}</span></div>
   {rows.map(r=><button type="button" className={'market-board-row '+(r.symbol===selected?'selected':'')} key={r.symbol} onClick={()=>onSelect(r.symbol)}>
    <span className="market-board-symbol"><b>{r.label}</b><small>{language==='fa'?r.name:r.name}</small></span>
    <b className="market-board-price">{r.hasQuote?price(Number(r.quote.price)):'—'}</b>
    <span className="market-board-spread">{r.hasQuote?price(Number(r.quote.bid))+' / '+price(Number(r.quote.ask)):'—'}</span>
    <span className={'market-board-age '+(r.hasQuote&&!r.stale?'fresh':'stale')}>{r.hasQuote?(r.stale?(language==='fa'?'بدون تیک تازه':'No fresh tick'):(r.status==='polling'?(language==='fa'?'دریافت دوره‌ای':'REST fallback'):r.status==='snapshot'?(language==='fa'?'آخرین مظنه':'Latest snapshot'):(language==='fa'?'زنده':'Live'))):(r.status==='error'?(language==='fa'?'خطای اتصال':'Connection error'):r.status==='unavailable'?(language==='fa'?'فید پشتیبانی نمی‌شود':'Feed unsupported'):r.status==='reconnecting'?(language==='fa'?'اتصال مجدد':'Reconnecting'):(language==='fa'?'در انتظار داده':'Waiting for data'))}<small>{r.hasQuote?ageText(r.age,language):r.status==='error'?(language==='fa'?'منبع پاسخ نداد':'Provider did not respond'):'—'}</small>{r.hasQuote&&<small className="market-board-source">{r.quote?.source||'Market feed'}</small>}</span>
   </button>)}
  </div>
  <small className="muted market-board-note"><Clock3 size={12}/> {language==='fa'?'سن داده بر اساس زمان دریافت در این دستگاه است؛ نبود تیک تازه به‌معنی توقف یا بسته‌بودن قطعی بازار نیست. قیمت‌ها ممکن است به‌دلیل منبع داده یا شبکه تأخیر داشته باشند.':'Age is measured from local receipt. No fresh tick does not prove the market is closed. Provider and network delays may occur.'}</small>
 </section>;
}
