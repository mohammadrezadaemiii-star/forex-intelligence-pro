import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Activity,BrainCircuit,ShieldAlert,TrendingUp,TrendingDown,Layers3,Gauge,RefreshCw} from 'lucide-react';
import {fetchTechnicalSignals,fetchQuote} from '../lib/marketData';
import {supabase} from '../lib/supabase';

const API=(import.meta.env.VITE_MARKET_DATA_API_BASE||'https://forex-intelligence-market-data.mohammadrezadaemiii.workers.dev').replace(/\/$/,'');
const fmt=(v)=>Number.isFinite(Number(v))?Number(v).toLocaleString('en-US',{maximumFractionDigits:5}):'—';
const label=(code,en)=>code==='bullish'?(en?'Bullish':'صعودی'):code==='bearish'?(en?'Bearish':'نزولی'):(en?'Neutral / mixed':'خنثی / ترکیبی');
function friendlyError(error,status,en,code,detail){
 const message=String(error||'');
 if(status===401)return message|| (en?'Authentication was rejected by the AI gateway (HTTP 401).':'درخواست ورود به درگاه هوش مصنوعی رد شد (HTTP 401).');
 if(/sign in|وارد حساب|نشست کاربری/.test(message))return message;
 if(status===429)return en?'The analysis limit has been reached. Please try again in a minute.':'تعداد درخواست‌های تحلیل در این دقیقه به سقف مجاز رسیده؛ یک دقیقه دیگر دوباره امتحان کن.';
 if(status===503||/not configured|متصل نشده|تنظیم نشده|Workers AI|GEMINI_API_KEY|Worker/.test(message))return en?'The AI analysis service is temporarily unavailable. The previous calculation report is still available below.':'سرویس تحلیل هوشمند فعلاً آماده پاسخ‌گویی نیست. گزارش محاسباتی قبلی از بخش پایین صفحه در دسترس است.';
 if(status>=500||/failed|error|network|fetch/i.test(message)){const diagnostic=[code,detail].filter(Boolean).join(' · ').slice(0,220);return en?'AI provider error'+(diagnostic?' — '+diagnostic:'')+'. Retry after a short pause.':'خطای سرویس هوش مصنوعی'+(diagnostic?' — '+diagnostic:'')+'؛ این کد برای عیب‌یابی دقیق است.';}
 return message|| (en?'AI analysis could not be completed.':'تحلیل هوشمند انجام نشد.');
}

export default function AIAnalysisPanel({selected,tf,analysis,fundamentalRisk,fundamentalContext,language='fa',authUser=null,authLoading=false,onExecute}){
  const lastAutoRequest=useRef('');
 const en=language==='en';
 const [providerSignal,setProviderSignal]=useState(null);
 const [providerError,setProviderError]=useState('');
 const [report,setReport]=useState(null);
 const [aiError,setAiError]=useState('');
 const [busy,setBusy]=useState(false);
 const [updated,setUpdated]=useState(null);
 const [liveQuoteAt,setLiveQuoteAt]=useState(null);
 const [clockNow,setClockNow]=useState(Date.now());
 useEffect(()=>{const timer=setInterval(()=>setClockNow(Date.now()),5000);return()=>clearInterval(timer);},[]);
 const tr=(fa,eng)=>en?eng:fa;
 const tfLabel=({'5':tr('۵ دقیقه','5 min'),'15':tr('۱۵ دقیقه','15 min'),'60':tr('۱ ساعت','1 hour'),'240':tr('۴ ساعت','4 hours'),'D':tr('روزانه','Daily'),'W':tr('هفتگی','Weekly')})[tf]||tf;
 const pillars=useMemo(()=>{
  if(!analysis)return [];
  const trend=analysis.directionCode;
  const structure=analysis.structure?.code;
  const momentum=analysis.rsi>=55&&analysis.macdHistogram>0?'bullish':analysis.rsi<=45&&analysis.macdHistogram<0?'bearish':'neutral';
  const volatility=analysis.atrPercent>=1.5?'high':analysis.atrPercent<=0.35?'low':'normal';
  return [
   {title:tr('۱. روند و میانگین‌ها','1. Trend & moving averages'),icon:TrendingUp,status:label(trend,en),detail:tr('EMA20: ','EMA20: ')+fmt(analysis.ema20)+' · EMA50: '+fmt(analysis.ema50)+' · EMA'+(analysis.emaLongPeriod||200)+': '+fmt(analysis.ema200),tone:trend},
   {title:tr('۲. مومنتوم','2. Momentum'),icon:Activity,status:label(momentum,en),detail:'RSI(14): '+fmt(analysis.rsi)+' · MACD: '+fmt(analysis.macd)+' · '+tr('ADX: ','ADX: ')+fmt(analysis.adx),tone:momentum},
   {title:tr('۳. ساختار و سطوح','3. Structure & levels'),icon:Layers3,status:label(structure,en),detail:tr('حمایت: ','Support: ')+fmt(analysis.support)+' · '+tr('مقاومت: ','Resistance: ')+fmt(analysis.resistance)+' · '+tr('کانال: ','Channel: ')+(analysis.channel?.locationLabel||'—'),tone:structure},
   {title:tr('۴. نوسان و ریسک بنیادی','4. Volatility & event risk'),icon:Gauge,status:fundamentalRisk?.blocked?tr('ریسک مسدود / نامشخص','Blocked / unknown'):tr(volatility==='high'?'نوسان بالا':volatility==='low'?'نوسان پایین':'نوسان متوسط',volatility==='high'?'High volatility':volatility==='low'?'Low volatility':'Moderate volatility'),detail:'ATR: '+fmt(analysis.atr)+' ('+fmt(analysis.atrPercent)+'%) · '+(fundamentalRisk?.reason||tr('وضعیت تقویم اقتصادی هنوز بررسی نشده است.','Economic calendar has not been checked yet.')),tone:fundamentalRisk?.blocked?'bearish':volatility==='high'?'neutral':'bullish'}
  ];
 },[analysis,fundamentalRisk,en]);
 async function generate(){
  if(!analysis||authLoading)return;
  if(!authUser){setAiError(tr('در حال همگام‌سازی نشست حساب مدیر هستیم؛ چند ثانیه دیگر دوباره تلاش کن.','The manager account session is still syncing. Please retry in a few seconds.'));return;}
  setBusy(true);setAiError('');setReport(null);setLiveQuoteAt(null);
  try{
   // Validate a timestamped live quote before creating a new AI report.
   const liveQuote = await fetchQuote(selected.symbol);
   const quoteAge = Number(liveQuote?.quoteAgeSeconds);
   const timeframeSeconds = ({'5':300,'15':900,'60':3600,'240':14400,'D':86400,'W':604800})[tf] || 3600;
   const lastCandleTime = Number(analysis?.dataQuality?.lastCandleTime || 0);
   const candleAgeSeconds = lastCandleTime > 0 ? Math.max(0,Math.floor(Date.now()/1000-lastCandleTime/1000)) : Infinity;
   if (!liveQuote?.price || liveQuote.stale || !Number.isFinite(quoteAge) || quoteAge > 30 || liveQuote.marketState === 'closed') {
    throw new Error(tr('قیمت لحظه‌ای معتبر در دسترس نیست یا بازار بسته است؛ تحلیل تازه صادر نشد.','No valid live quote is available or the market is closed. A fresh report was not generated.'));
   }
   if (!Number.isFinite(candleAgeSeconds) || candleAgeSeconds > timeframeSeconds * 2.5) {
    throw new Error(tr('کندل‌های تحلیلی قدیمی‌اند؛ تاریخچه تازه دریافت نشد و گزارش جدید صادر نشد.','The analysis candles are stale. Fresh history was not received, so no new report was generated.'));
   }
   setLiveQuoteAt(Date.now());
   let signal=providerSignal;
   if(!signal){
    try{const rows=await fetchTechnicalSignals(selected.symbol,tf,1);signal=rows?.[0]||null;setProviderSignal(signal);}catch(e){setProviderError(e.message||'Provider signals unavailable');}
   }
   let {data:{session},error:sessionError}=await supabase.auth.getSession();
   if(sessionError)throw new Error(tr('بررسی نشست ورود ناموفق بود؛ یک‌بار خارج شو و دوباره وارد شو.','Could not verify your login session. Please sign out and sign in again.'));
   if(!session?.access_token || session.user?.id!==authUser.id){
    const refreshed=await supabase.auth.refreshSession();
    session=refreshed.data?.session||null;
   }
   if(session?.user?.id!==authUser.id)throw new Error(tr('نشست ورود با حساب مدیر فعلی مطابقت ندارد؛ یک‌بار خارج شو و دوباره وارد شو.','The active session does not match the signed-in manager account. Sign in again.'));
   if(!session?.access_token)throw new Error(tr('نشست ورود پیدا نشد یا منقضی شده است؛ دوباره وارد حساب شو.','Your login session is missing or expired. Please sign in again.'));
   const payload={
    instrument:{symbol:selected.label,name:selected.name,category:selected.category},timeframe:tfLabel,
    liveQuote:{price:liveQuote.price,bid:liveQuote.bid,ask:liveQuote.ask,source:liveQuote.source,quoteAgeSeconds:quoteAge,providerTime:new Date(Number(liveQuote.time)*1000).toISOString(),receivedAt:new Date(liveQuote.receivedAt||Date.now()).toISOString()},
    technical:{price:liveQuote.price,candleClose:analysis.last,ema20:analysis.ema20,ema50:analysis.ema50,ema200:analysis.ema200,rsi14:analysis.rsi,macd:analysis.macd,macdSignal:analysis.macdSignal,adx:analysis.adx,atr:analysis.atr,atrPercent:analysis.atrPercent,score:analysis.score,direction:analysis.directionCode,reasons:analysis.reasons},
    structure:{support:analysis.support,resistance:analysis.resistance,channel:analysis.channel,swings:analysis.structure,fibonacci:analysis.structure?.fibLevels},
    multiTimeframe:{higherTimeframe:analysis.higherTimeframe,higherTimeframeDirection:analysis.higherTimeframeDirectionCode},
    providerSignal:signal?{summary:signal.summary,score:signal.score,counts:signal.counts,oscillators:signal.oscillators,movingAverages:signal.moving_averages}:null,
    eventRisk:fundamentalRisk?{blocked:fundamentalRisk.blocked,reason:fundamentalRisk.reason}:null,
    economicEvents:(fundamentalContext?.events||[]).slice(0,12).map(e=>({name:e.name,currency:e.currency||e.country,impact:e.impact,time:e.time,actual:e.actual,forecast:e.forecast,previous:e.previous,status:e.status,confidence:e.confidence,source:e.source})),
    newsHeadlines:(fundamentalContext?.news||[]).slice(0,8).map(n=>({title:n.title||n.headline,summary:n.summary||n.description,source:n.source||n.publisher,publishedAt:n.publishedAt||n.publishedDate,url:n.url||n.link})),
    fundamentalDataSources:{calendar:fundamentalContext?.calendarProvider||null,news:fundamentalContext?.newsProvider||null,calendarStale:Boolean(fundamentalContext?.calendarStale),newsStale:Boolean(fundamentalContext?.newsStale),calendarCacheAgeMs:fundamentalContext?.calendarCacheAgeMs||0,newsCacheAgeMs:fundamentalContext?.newsCacheAgeMs||0,updatedAt:fundamentalContext?.updatedAt||null},
    dataQuality:{...analysis.dataQuality,liveQuoteFresh:true,liveQuoteAgeSeconds:quoteAge,lastCandleAgeSeconds:candleAgeSeconds},tradePlan:analysis.tradePlan
   };
   const request=token=>fetch(API+'/ai-analysis',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(payload),cache:'no-store'});
   let response=await request(session.access_token);
   let body=await response.json().catch(()=>null);
   // A valid browser session can still hold an expired access token. Refresh once
   // and retry before asking the user to authenticate again.
   if(response.status===401){
    const refreshed=await supabase.auth.refreshSession();
    const freshSession=refreshed.data?.session;
    if(freshSession?.access_token){
     response=await request(freshSession.access_token);
     body=await response.json().catch(()=>null);
    }
   }
   if(!response.ok){
    const error=new Error(body?.error||('AI service returned '+response.status));
    error.status=response.status;
    error.code=body?.code||'';
    error.detail=body?.detail||'';
    throw error;
   }
   if(!body?.report)throw new Error(tr('پاسخ موتور هوش مصنوعی ناقص است.','AI response is incomplete.'));
   setReport(body.report);setUpdated(body.generatedAt||new Date().toISOString());
  }catch(e){setAiError(friendlyError(e.message,e.status,en,e.code,e.detail));}
  finally{setBusy(false);}
 }
 useEffect(()=>{setProviderSignal(null);setProviderError('');setReport(null);setAiError('');if(!analysis||authLoading||!authUser)return;const requestKey=[selected.symbol,tf,authUser.id,fundamentalContext?.updatedAt||'no-fundamental-data'].join('|');if(lastAutoRequest.current===requestKey)return;lastAutoRequest.current=requestKey;generate();},[selected.symbol,tf,analysis?.updatedAt,authUser?.id,authLoading,fundamentalContext?.updatedAt]);
 const r=report||{};
 const atr=Number(analysis?.atr)||0;
 const support=Number(analysis?.support)||0;
 const resistance=Number(analysis?.resistance)||0;
 const longEntry=resistance>0&&atr>0?resistance+atr*0.1:null;
 const shortEntry=support>0&&atr>0?support-atr*0.1:null;
 const longPlan=longEntry?{entry:longEntry,stop:longEntry-atr*1.5,target1:longEntry+atr*1.5,target2:longEntry+atr*2.5}:null;
 const shortPlan=shortEntry?{entry:shortEntry,stop:shortEntry+atr*1.5,target1:shortEntry-atr*1.5,target2:shortEntry-atr*2.5}:null;
 const activeSide=analysis?.tradePlan?.sideCode||'wait';
 const quoteFresh=Boolean(liveQuoteAt&&clockNow-liveQuoteAt<=30000);
 const canTrade=quoteFresh&&!fundamentalRisk?.blocked&&!fundamentalRisk?.loading&&!analysis?.dataQuality?.stale;
 const level=(v)=>v==null?'—':fmt(v);
 return <section className="panel ai-analysis-panel">
  <div className="panel-head"><div><span className="eyebrow">SMART MARKET REVIEW</span><h3><BrainCircuit size={19} style={{verticalAlign:'middle',marginInlineEnd:8}}/>{tr('تحلیل چهارلایه و جمع‌بندی هوش مصنوعی','Four-layer analysis & AI synthesis')}</h3></div><button className="refresh-btn" onClick={generate} disabled={!analysis||busy}><RefreshCw size={14} className={busy?'spin':''}/>{tr('تحلیل مجدد','Re-analyze')}</button></div>
  <div className="ai-analysis-meta"><b>{selected.label}</b><span>{tfLabel}</span><span>{analysis?tr('بر پایه کندل بسته‌شده','Based on closed candles'):tr('در انتظار داده','Waiting for data')}</span><span className={quoteFresh?'positive':'muted'}>{quoteFresh?tr('قیمت لحظه‌ای تأیید شد','Live quote verified'):tr('قیمت لحظه‌ای منقضی / بررسی‌نشده','Live quote stale / unchecked')}</span></div>
  <div className="ai-pillar-grid">{pillars.map((p,i)=>{const Icon=p.icon;return <article className="ai-pillar" key={i}><div className="ai-pillar-head"><Icon size={18}/><b>{p.title}</b></div><strong className={p.tone==='bullish'?'up':p.tone==='bearish'?'down':'neutral'}>{p.status}</strong><p>{p.detail}</p></article>;})}</div>
  <div className="ai-provider-signal"><div><b>{tr('مقایسه با شاخص‌های مستقل بازار','Cross-check with independent market indicators')}</b><small>{providerSignal?tr('دریافت شد؛ رأی اسیلاتورها و میانگین‌ها در ورودی مدل لحاظ شده است.','Received; oscillator and moving-average votes are included in the model input.'):(providerError?tr('داده مستقل این بخش فعلاً دریافت نشد.','Independent data is temporarily unavailable.'):tr('در انتظار داده مستقل بازار…','Waiting for independent market data…'))}</small></div>{providerSignal&&<strong>{String(providerSignal.summary||'—').toUpperCase()} · {fmt(providerSignal.score)}</strong>}</div>
  <div className="ai-narrative"><div className="ai-narrative-title"><BrainCircuit size={18}/><b>{tr('گزارش هوش مصنوعی','AI-generated report')}</b><span>{busy?tr('در حال تحلیل…','Analyzing…'):updated?new Date(updated).toLocaleString(en?'en-US':'fa-IR'):'—'}</span></div>
   {busy?<div className="analysis-message"><RefreshCw className="spin"/>{tr('مدل در حال تطبیق روند، مومنتوم، ساختار، ریسک و داده مستقل است…','The model is reconciling trend, momentum, structure, risk and independent data…')}</div>:aiError?<div className="analysis-error"><b>{tr('موتور هوش مصنوعی هنوز پاسخ نداده است','AI engine has not returned a report')}</b><p>{aiError}</p><small>{tr('اگر گزارش هوشمند موقتاً آماده نباشد، تحلیل محاسباتی قبلی همچنان از گزینه پایین صفحه قابل مشاهده است.','If the AI report is temporarily unavailable, the previous calculation report remains available below.')}</small></div>:report?<div className="ai-report-body">
    <div className="ai-executive"><b>{tr('جمع‌بندی اجرایی','Executive summary')}</b><p>{r.executive_summary||'—'}</p><span>{tr('سطح اطمینان کیفی: ','Qualitative confidence: ')}{r.confidence||'—'}</span></div>
    {[[tr('دیدگاه روند','Trend view'),r.trend_view],[tr('دیدگاه مومنتوم','Momentum view'),r.momentum_view],[tr('ساختار قیمت','Price structure'),r.structure_view],[tr('ریسک نوسان','Volatility risk'),r.volatility_risk],[tr('زمینه بنیادی','Fundamental context'),r.fundamental_context],[tr('سناریوی صعودی','Bull case'),r.bull_case],[tr('سناریوی نزولی','Bear case'),r.bear_case],[tr('ابطال سناریو','Invalidation'),r.invalidation],[tr('چه چیزی را زیر نظر بگیریم؟','What to watch'),r.what_to_watch]].filter(x=>x[1]).map(([title,value])=><div className="ai-report-row" key={title}><b>{title}</b><p>{value}</p></div>)}
   </div>:<p className="muted">{tr('پس از دریافت تحلیل محاسباتی، گزارش هوش مصنوعی اینجا نمایش داده می‌شود.','The AI report will appear here after quantitative analysis is ready.')}</p>}
  </div>
  {report&&analysis&&<section className="ai-action-summary">
   <div className="ai-action-heading"><div><span className="eyebrow">ACTIONABLE TRADE PLAN</span><h4>{tr('جمع‌بندی معاملاتی و نقاط ورود و خروج','Actionable trade summary & entry/exit levels')}</h4></div><strong className={activeSide==='buy'?'up':activeSide==='sell'?'down':'neutral'}>{activeSide==='buy'?tr('اولویت خرید مشروط','Conditional BUY bias'):activeSide==='sell'?tr('اولویت فروش مشروط','Conditional SELL bias'):tr('فعلاً بدون ورود','WAIT / NO TRADE')}</strong></div>
   <p className="ai-action-overview">{r.executive_summary||tr('جمع‌بندی مدل در دسترس نیست.','AI summary unavailable.')}</p>
   <div className="ai-action-grid">
    <article className={'ai-action-card '+(activeSide==='buy'?'preferred':'')}><b>{tr('سناریوی صعودی · BUY','Bullish scenario · BUY')}</b><small>{tr('ورود فقط پس از بسته‌شدن کندل بالای مقاومت محاسباتی','Enter only after a candle closes above calculated resistance')}</small>
     <div><span>{tr('ورود','Entry')}</span><strong>{level(longPlan?.entry)}</strong></div><div><span>{tr('حد ضرر','Stop loss')}</span><strong>{level(longPlan?.stop)}</strong></div><div><span>{tr('هدف اول','Target 1')}</span><strong>{level(longPlan?.target1)}</strong></div><div><span>{tr('هدف دوم','Target 2')}</span><strong>{level(longPlan?.target2)}</strong></div><p>{r.bull_case||analysis?.tradePlan?.trigger||'—'}</p>
     <button type="button" className="primary" disabled={!canTrade||!longPlan||typeof onExecute!=='function'} onClick={()=>onExecute({side:tr('خرید','BUY'),sideCode:'buy',entry:Number(longPlan.entry),stop:Number(longPlan.stop),target1:Number(longPlan.target1),target2:Number(longPlan.target2),reason:tr('سناریوی صعودی محاسبه‌شده از مقاومت و ATR','Bullish scenario calculated from resistance and ATR')})}>{tr('ثبت سناریوی خرید در سبد آزمایشی','Add BUY plan to paper portfolio')}</button>
    </article>
    <article className={'ai-action-card '+(activeSide==='sell'?'preferred':'')}><b>{tr('سناریوی نزولی · SELL','Bearish scenario · SELL')}</b><small>{tr('ورود فقط پس از بسته‌شدن کندل زیر حمایت محاسباتی','Enter only after a candle closes below calculated support')}</small>
     <div><span>{tr('ورود','Entry')}</span><strong>{level(shortPlan?.entry)}</strong></div><div><span>{tr('حد ضرر','Stop loss')}</span><strong>{level(shortPlan?.stop)}</strong></div><div><span>{tr('هدف اول','Target 1')}</span><strong>{level(shortPlan?.target1)}</strong></div><div><span>{tr('هدف دوم','Target 2')}</span><strong>{level(shortPlan?.target2)}</strong></div><p>{r.bear_case||'—'}</p>
     <button type="button" className="secondary" disabled={!canTrade||!shortPlan||typeof onExecute!=='function'} onClick={()=>onExecute({side:tr('فروش','SELL'),sideCode:'sell',entry:Number(shortPlan.entry),stop:Number(shortPlan.stop),target1:Number(shortPlan.target1),target2:Number(shortPlan.target2),reason:tr('سناریوی نزولی محاسبه‌شده از حمایت و ATR','Bearish scenario calculated from support and ATR')})}>{tr('ثبت سناریوی فروش در سبد آزمایشی','Add SELL plan to paper portfolio')}</button>
    </article>
   </div>
   <div className="ai-action-verdict"><b>{tr('تصمیم فعلی سیستم','Current system decision')}</b><p>{!canTrade?tr('به‌دلیل ریسک بنیادی، ناقص‌بودن یا کهنگی داده، فعلاً ورود نکن.','Do not enter while event risk is blocked or data is incomplete/stale.'):activeSide==='wait'?(analysis?.tradePlan?.reason||r.invalidation||tr('شرایط ورود هم‌زمان تأیید نشده است؛ منتظر بمان.','Entry conditions are not aligned; wait.')):analysis?.tradePlan?.reason||r.what_to_watch||'—'}</p><small>{tr('سطوح بالا سناریوهای محاسباتی مبتنی بر ATR و حمایت/مقاومت‌اند، نه دستور قطعی معامله. ورود فقط با تأیید بسته‌شدن کندل و بررسی اسپرد/خبر انجام شود؛ حد ضرر خروج اضطراری و اهداف، نقاط برنامه‌ریزی‌شده خروج‌اند.','Levels are calculated scenarios based on ATR and support/resistance, not guaranteed instructions. Require candle-close confirmation and check spread/news; the stop is the risk exit and targets are planned exits.')}</small></div>
  </section>}
  <small className="muted">{tr('این گزارش پژوهشی است، نه پیش‌بینی قطعی یا توصیه مالی. مدل فقط داده‌های ارسال‌شده را تفسیر می‌کند و در صورت ناقص‌بودن داده باید عدم قطعیت را اعلام کند.','This is research, not a certain prediction or financial advice. The model interprets only supplied data and should disclose missing data.')}</small>
 </section>;
}
