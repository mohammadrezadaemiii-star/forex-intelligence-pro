import React,{useEffect,useState} from 'react';
import {Globe2,Newspaper,Landmark,AlertTriangle,RefreshCw,Clock3} from 'lucide-react';

const API=(import.meta.env.VITE_MARKET_DATA_API_BASE||'https://forex-intelligence-market-data.mohammadrezadaemiii.workers.dev').replace(/\/$/,'');
const countryByCurrency={USD:'US',EUR:'EU',GBP:'GB',JPY:'JP',CHF:'CH',AUD:'AU',CAD:'CA',NZD:'NZ',CNY:'CN'};
function marketMeta(asset){
 const s=asset?.symbol||'';
 if(s.includes('XAU')||s.includes('XAG'))return {symbol:s.includes('XAU')?'XAUUSD':'XAGUSD',countries:['US'],currencies:['USD'],title:'فلزات گران‌بها',drivers:['شاخص دلار آمریکا و بازده اوراق خزانه','تورم آمریکا و انتظارات نرخ بهره فدرال رزرو','تقاضای دارایی امن و ریسک‌های ژئوپلیتیک']};
 if(s.startsWith('FX:')){const pair=s.slice(3).replace('/','');const base=pair.slice(0,3),quote=pair.slice(3,6);return {symbol:pair,countries:[countryByCurrency[base],countryByCurrency[quote]].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i),currencies:[base,quote].filter((v,i,a)=>a.indexOf(v)===i),title:'جفت‌ارز '+pair,drivers:['تصمیم نرخ بهره بانک مرکزی دو ارز','تورم، اشتغال و رشد اقتصادی هر دو اقتصاد','اختلاف بازده اوراق و انتظارات سیاست پولی']};}
 if(s.startsWith('BINANCE:')){const pair=s.slice(8).toUpperCase();return {symbol:pair,countries:['US'],currencies:['USD'],title:'رمزارزها',drivers:['نقدینگی جهانی، نرخ بهره و قدرت دلار','جریان سرمایه نهادی و وضعیت صندوق‌های قابل معامله','قوانین‌گذاری، اخبار صرافی‌ها و ریسک شبکه']};}
 const index=s==='INDEX:FTSE'?['UK100',['GB']]:s==='INDEX:DAX'?['DE30',['DE']]:s==='INDEX:N225'?['JP225',['JP']]:s==='INDEX:NDX'?['USTEC',['US']]:s==='INDEX:DJI'?['US30',['US']]:['US500',['US']];
 const currency=index[0]==='UK100'?'GBP':index[0]==='DE30'?'EUR':index[0]==='JP225'?'JPY':'USD';return {symbol:index[0],countries:index[1],currencies:[currency],title:'شاخص‌های سهام',drivers:['تصمیم بانک مرکزی و بازده اوراق','رشد اقتصادی، تورم و گزارش‌های اشتغال','سود شرکت‌ها و ریسک‌های ژئوپلیتیک']};
}
async function getJson(url){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const response=await fetch(url,{headers:{Accept:'application/json'},cache:'no-store',signal:controller.signal});
  const data=await response.json().catch(()=>null);
  if(!response.ok)throw new Error(data?.message||data?.error||'دریافت اطلاعات بنیادی ناموفق بود.');
  return data;
 }catch(error){
  if(error?.name==='AbortError')throw new Error('منبع خبر یا تقویم در ۱۲ ثانیه پاسخ نداد.');
  throw error;
 }finally{clearTimeout(timeout);}
}
const dateText=(value,language='fa',dateOnly=false)=>{const d=new Date(value);return Number.isNaN(d.getTime())?(language==='en'?'Time unavailable':'زمان نامشخص'):d.toLocaleString(language==='en'?'en-US':'fa-IR',dateOnly?{dateStyle:'medium'}:{dateStyle:'short',timeStyle:'short'});};
const numberText=(value,event,language='fa')=>{if(value==null||value==='')return '—';const numeric=Number(value);if(!Number.isFinite(numeric))return String(value);const number=numeric.toLocaleString(language==='en'?'en-US':'fa-IR',{maximumFractionDigits:2});const scale=event?.multiplier==='thousands'?(language==='en'?' thousand':' هزار'):event?.multiplier==='millions'?(language==='en'?' million':' میلیون'):event?.multiplier==='billions'?(language==='en'?' billion':' میلیارد'):'';const unit=event?.unit==='percent'?(language==='en'?'%':'٪'):event?.unit==='currency'?'':event?.unit==='barrel'?(language==='en'?' barrels':' بشکه'):'';return number+scale+unit;};

const positiveTerms=['beats estimates','above forecast','record profit','profit rises','strong growth','rate cut','cuts rates','dovish','inflation cools','jobs growth','approval','inflows','surge','rally','upgrade','bullish','recovery','demand rises'];
const negativeTerms=['misses estimates','below forecast','profit falls','weak growth','rate hike','raises rates','hawkish','inflation rises','job losses','outflows','selloff','crash','downgrade','bearish','recession','default','sanctions','war'];
function scoreNews(items,language='fa'){
 let positive=0,negative=0;
 for(const item of items){const text=((item.title||item.headline||'')+' '+(item.description||item.summary||'')).toLowerCase();if(positiveTerms.some(k=>text.includes(k)))positive++;if(negativeTerms.some(k=>text.includes(k)))negative++;}
 const score=positive-negative;
 return {positive,negative,score,label:score>=2?(language==='en'?'Positive news bias':'تمایل خبری مثبت'):score<=-2?(language==='en'?'Negative news bias':'تمایل خبری منفی'):(language==='en'?'Neutral / unclear news bias':'تمایل خبری خنثی/نامشخص'),tone:score>=2?'positive':score<=-2?'negative':'neutral'};
}

function eventSurprise(e,language='fa'){const en=language==='en';
 if(e.actual==null||e.actual===''||e.forecast==null||e.forecast==='')return en?'Not yet released':'هنوز نتیجه منتشر نشده';
 const parse=v=>{const m=String(v).replace(/,/g,'').trim().match(/^([-+]?\d*\.?\d+)\s*([KMB])?%?$/i);if(!m)return NaN;return Number(m[1])*({K:1e3,M:1e6,B:1e9}[String(m[2]||'').toUpperCase()]||1);};
 const actual=parse(e.actual),forecast=parse(e.forecast);if(!Number.isFinite(actual)||!Number.isFinite(forecast))return en?'Actual published':'عدد واقعی منتشر شده';
 if(actual>forecast)return en?'Above forecast':'بالاتر از پیش‌بینی';if(actual<forecast)return en?'Below forecast':'پایین‌تر از پیش‌بینی';return en?'In line with forecast':'مطابق پیش‌بینی';
}
export default function FundamentalPanel({selected,onRiskChange,onContextChange,language='fa'}){
 const en=language==='en';
 const EN_TRANSLATIONS={"تحلیل فاندامنتال · ":"Fundamental Analysis · ","تقویم رویدادهای مهم ارزهای مرتبط با نماد انتخاب‌شده و خبرهای بازار؛ منابع جایگزین در صورت اختلال فعال می‌شوند.":"US high-impact calendar and market headlines; calendar coverage is currently US-only.","منابع داده":"Data sources","محرک‌های بنیادی که باید پیش از معامله بررسی شوند":"Key fundamental drivers to review before trading","عدد واقعی را با پیش‌بینی مقایسه کن؛ اثر خبر را با واکنش قیمت، دلار و بازده اوراق بسنج. بالاتر یا پایین‌تر بودن عدد به‌تنهایی به معنی مثبت یا منفی بودن آن برای بازار نیست.":"Compare actual data with forecasts, then assess price, dollar and yield reactions. A higher or lower reading is not automatically bullish or bearish.","جمع‌بندی اولیه فضای خبرها":"Initial news sentiment","تمایل خبری مثبت":"Positive news bias","تمایل خبری منفی":"Negative news bias","تمایل خبری خنثی/نامشخص":"Neutral / unclear news bias","این برچسب از واژه‌های مشخص در تیتر و خلاصه خبرها به‌صورت قاعده‌محور استخراج می‌شود؛ تحلیل معنایی هوش مصنوعی نیست و ممکن است زمینه خبر یا اثر متفاوت خبر بر هر دارایی را تشخیص ندهد.":"This label is a rule-based keyword filter, not AI semantic analysis. It may miss context, negation or asset-specific effects.","رویدادهای مهم اقتصادی":"Key Economic Events","مهم":"High impact","قبلی ":"Previous ","پیش‌بینی ":"Forecast ","برای ارزها و بازار انتخاب‌شده رویداد مهمی در بازه پیش‌رو ثبت نشده است.":"No high-impact events are listed for this instrument in the upcoming window.","آخرین خبرهای بازار":"Latest Market News","خبر بدون عنوان":"Untitled news","مشاهده خبر":"Read article","در حال دریافت تقویم…":"Loading economic calendar…","در حال دریافت خبرها…":"Loading market news…","زمان‌ها بر اساس منطقه زمانی دستگاه نمایش داده می‌شوند.":"Times are shown in your device timezone.","تیتر خبرها به زبان منبع هستند. احساسات خبر فقط برآورد واژه‌محور است؛ داده بنیادی ممکن است ناقص یا با تأخیر باشد.":"Headlines remain in their source language unless translated. Sentiment is a basic keyword filter, not full semantic analysis. Fundamental data may be incomplete or delayed.","زمان نامشخص":"Time unavailable","بالاتر از پیش‌بینی":"Above forecast","پایین‌تر از پیش‌بینی":"Below forecast","مطابق پیش‌بینی":"In line with forecast","هنوز نتیجه منتشر نشده":"Not yet released","در حال ترجمه…":"Translating…","نمایش متن اصلی":"Show original","ترجمه خبرها":"Translate news","سرویس ترجمه پاسخ نداد؛ تیترها به زبان اصلی نمایش داده می‌شوند.":"Translation service unavailable; headlines remain in their original language.","فلزات گران‌بها":"Precious Metals","شاخص دلار آمریکا و بازده اوراق خزانه":"US dollar index and Treasury yields","تورم آمریکا و انتظارات نرخ بهره فدرال رزرو":"US inflation and Federal Reserve rate expectations","تقاضای دارایی امن و ریسک‌های ژئوپلیتیک":"Safe-haven demand and geopolitical risk","جفت‌ارز ":"Currency pair ","تصمیم نرخ بهره بانک مرکزی دو ارز":"Central-bank rate decisions for both currencies","تورم، اشتغال و رشد اقتصادی هر دو اقتصاد":"Inflation, employment and growth in both economies","اختلاف بازده اوراق و انتظارات سیاست پولی":"Yield differentials and monetary-policy expectations","رمزارزها":"Crypto assets","نقدینگی جهانی، نرخ بهره و قدرت دلار":"Global liquidity, interest rates and US dollar strength","جریان سرمایه نهادی و وضعیت صندوق‌های قابل معامله":"Institutional flows and ETF activity","قوانین‌گذاری، اخبار صرافی‌ها و ریسک شبکه":"Regulation, exchange news and network risk","شاخص‌های سهام":"Equity Indices","تصمیم بانک مرکزی و بازده اوراق":"Central-bank policy and bond yields","رشد اقتصادی، تورم و گزارش‌های اشتغال":"Economic growth, inflation and employment data","سود شرکت‌ها و ریسک‌های ژئوپلیتیک":"Corporate earnings and geopolitical risks","در حال بررسی تقویم اقتصادی؛ تا تکمیل بررسی ورود انجام نده.":"Checking the economic calendar. Avoid entries until the check is complete.","تقویم اقتصادی دریافت نشد؛ ریسک خبر قابل ارزیابی نیست، فعلاً وارد معامله نشو.":"Economic calendar unavailable; event risk cannot be assessed. Avoid trading for now.","در بازه ۱۵ دقیقه پس از انتشار تا ۳۰ دقیقه پیش از رویداد مهم، خبر پرریسک شناسایی نشد.":"No high-impact event detected from 30 minutes before to 15 minutes after release.","وضعیت خبر نامشخص است.":"Event risk is unknown.","تقویم اقتصادی در دسترس نیست.":"Economic calendar unavailable.","اخبار فعلاً بارگذاری نشدند.":"News could not be loaded."};
 const tx=(fa,english)=>en?(english||EN_TRANSLATIONS[String(fa).trim()]||fa):fa;
 const [showTranslations,setShowTranslations]=useState(false),[translated,setTranslated]=useState({}),[translationBusy,setTranslationBusy]=useState(false),[translationNote,setTranslationNote]=useState('');
 const meta=marketMeta(selected);
 const translateRemote=async(text)=>{try{const url=new URL('https://api.mymemory.translated.net/get');url.searchParams.set('q',String(text).slice(0,480));url.searchParams.set('langpair','en|fa');const res=await fetch(url.toString());const data=await res.json();return data?.responseData?.translatedText||text;}catch{return text;}};
 async function toggleTranslation(){if(showTranslations){setShowTranslations(false);return;}setShowTranslations(true);if(Object.keys(translated).length)return;setTranslationBusy(true);setTranslationNote('');try{const newsItems=await Promise.all(news.map(async(item,i)=>['news-'+i,await translateRemote(item.title||item.headline||'')]));const eventItems=await Promise.all(upcoming.map(async(item)=>['event-'+item.id,await translateRemote(item.name||'')]));const items=[...newsItems,...eventItems];setTranslated(Object.fromEntries(items));if(items.every(([key,v])=>{const [kind,index]=key.split('-');const item=kind==='news'?news[Number(index)]:upcoming.find(e=>String(e.id)===index);return v===(kind==='news'?(item?.title||item?.headline||''):(item?.name||''));}))setTranslationNote(tx('سرویس ترجمه پاسخ نداد؛ تیترها به زبان اصلی نمایش داده می‌شوند.'));}finally{setTranslationBusy(false);}}
 const [events,setEvents]=useState([]),[news,setNews]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[refreshTick,setRefreshTick]=useState(0),[calendarProvider,setCalendarProvider]=useState(''),[newsProvider,setNewsProvider]=useState('');
 useEffect(()=>{const refresh=()=>setRefreshTick(v=>v+1);const onVisibility=()=>{if(document.visibilityState==='visible')refresh();};const timer=setInterval(()=>{if(document.visibilityState==='visible')refresh();},60000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',onVisibility);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',onVisibility);};},[]);
 useEffect(()=>{
  setShowTranslations(false);setTranslated({});setTranslationNote('');
  let active=true;
  setLoading(true);setError('');setEvents([]);setNews([]);setCalendarProvider('');setNewsProvider('');
  onRiskChange?.({loading:true,blocked:true,reason:tx('در حال بررسی تقویم اقتصادی؛ تا تکمیل بررسی ورود انجام نده.','Checking the economic calendar. Avoid entries until the check is complete.')});
  const now=new Date(),from=new Date(now.getTime()-60*60*1000),to=new Date(now.getTime()+7*24*60*60*1000);
  const calendarUrl=new URL(API+'/calendar');
  calendarUrl.searchParams.set('from',from.toISOString());calendarUrl.searchParams.set('to',to.toISOString());
  calendarUrl.searchParams.set('currency',(meta.currencies||['USD']).join(','));calendarUrl.searchParams.set('impact','high');calendarUrl.searchParams.set('limit','100');
  const newsUrl=new URL(API+'/news/market');
  newsUrl.searchParams.set('symbol',meta.symbol);newsUrl.searchParams.set('language','en');newsUrl.searchParams.set('country','US');newsUrl.searchParams.set('maxResults','8');
  Promise.allSettled([getJson(calendarUrl.toString()),getJson(newsUrl.toString())]).then(results=>{
   if(!active)return;
   const calendarOk=results[0].status==='fulfilled'&&results[0].value?.available!==false&&Array.isArray(results[0].value?.events);
   const newsOk=results[1].status==='fulfilled'&&results[1].value?.available!==false&&(Array.isArray(results[1].value?.items)||Array.isArray(results[1].value?.articles)||Array.isArray(results[1].value));
   const list=calendarOk?results[0].value.events.map(e=>({...e,time:e.scheduled_at,timeMode:e.time_mode||'exact',importance:e.impact})):[];
   const articles=newsOk?(Array.isArray(results[1].value)?results[1].value:(results[1].value?.items||results[1].value?.articles||[])):[];
   setCalendarProvider(calendarOk?(results[0].value.provider||'Economic calendar'):'');setNewsProvider(newsOk?(results[1].value.provider||'News provider'):'');
   setEvents(list.sort((a,b)=>new Date(a.time)-new Date(b.time)));
   setNews(articles.slice(0,8));
   const sourceTimes=[results[0].value?.updatedAt,results[1].value?.updatedAt].map(value=>Date.parse(value||'')).filter(Number.isFinite);
   const contextUpdatedAt=new Date(sourceTimes.length?Math.max(...sourceTimes):Date.now()).toISOString();
   onContextChange?.({events:list,news:articles.slice(0,8),calendarProvider:calendarOk?(results[0].value?.provider||null):null,newsProvider:newsOk?(results[1].value?.provider||null):null,calendarStale:Boolean(results[0].value?.stale),newsStale:Boolean(results[1].value?.stale),calendarCacheAgeMs:Number(results[0].value?.cacheAgeMs)||0,newsCacheAgeMs:Number(results[1].value?.cacheAgeMs)||0,updatedAt:contextUpdatedAt});
   const nowMs=Date.now();
   const imminent=list.find(e=>{if(e.importance!=='high')return false;const eventMs=new Date(e.time).getTime();if(!Number.isFinite(eventMs))return false;if(e.timeMode!=='exact'){const start=new Date(nowMs);start.setUTCHours(0,0,0,0);return eventMs>=start.getTime()&&eventMs<start.getTime()+24*60*60*1000;}return eventMs>=nowMs-15*60*1000&&eventMs<=nowMs+30*60*1000;});
   if(!calendarOk){onRiskChange?.({loading:false,blocked:true,reason:tx('تقویم اقتصادی دریافت نشد؛ ریسک خبر قابل ارزیابی نیست، فعلاً وارد معامله نشو.','Economic calendar unavailable; event risk cannot be assessed. Avoid trading for now.')});}
   else if(imminent){onRiskChange?.({loading:false,blocked:true,reason:tx('رویداد مهم ','High-impact event ')+imminent.name+tx(' برای ',' for ')+(imminent.currency||imminent.countryCode)+tx(' در بازه پرریسک قرار دارد؛ پس از انتشار و بسته‌شدن کندل تأییدی دوباره بررسی کن.',' is within the risk window. Reassess after release and a confirming candle close.')});}
   else{onRiskChange?.({loading:false,blocked:false,reason:calendarOk?tx('در بازه ۱۵ دقیقه پس از انتشار تا ۳۰ دقیقه پیش از رویداد مهم، خبر پرریسک شناسایی نشد.'):tx('وضعیت خبر نامشخص است.')});}
   setError(!calendarOk?tx('تقویم اقتصادی در دسترس نیست.','Economic calendar unavailable.'):!newsOk?tx('اخبار فعلاً بارگذاری نشدند.','News could not be loaded.'):'');
   setLoading(false);
  });
  return()=>{active=false;};
 },[selected?.symbol,language,refreshTick]);
 const upcoming=events.filter(e=>{const time=Date.parse(e.time||'');if(!Number.isFinite(time))return false;return e.timeMode!=='exact'?new Date(time).toISOString().slice(0,10)>=new Date().toISOString().slice(0,10):time>=Date.now()-15*60*1000;}).slice(0,8);
 const newsMood=scoreNews(news,language);
 return <section className={`fundamental-section ${en?'is-english':''}`} dir={en?'ltr':'rtl'}>
  <div className="section-head"><div><h3>{tx('تحلیل فاندامنتال','Fundamental Analysis')} · {selected?.label}</h3><p>{tx("تقویم رویدادهای مهم ارزهای مرتبط با نماد انتخاب‌شده و خبرهای بازار؛ منابع جایگزین در صورت اختلال فعال می‌شوند.","Economic events for the selected instrument currencies and market headlines, with fallback providers.")}</p></div><span className="data-note">{tx("منابع داده","Data sources")}: {calendarProvider||tx("تقویم اقتصادی")} · {newsProvider||tx("اخبار بازار")}</span></div>
  <div className="fundamental-context panel"><div className="fundamental-context-title"><Landmark size={19}/><div><b >{tx(meta.title)}</b><small>{tx("محرک‌های بنیادی که باید پیش از معامله بررسی شوند")}</small></div></div><div className="fundamental-drivers">{meta.drivers.map((d,i)=><div key={i}><span>{i+1}</span>{tx(d)}</div>)}</div><p className="fundamental-caveat"><AlertTriangle size={14}/>{tx(" عدد واقعی را با پیش‌بینی مقایسه کن؛ اثر خبر را با واکنش قیمت، دلار و بازده اوراق بسنج. بالاتر یا پایین‌تر بودن عدد به‌تنهایی به معنی مثبت یا منفی بودن آن برای بازار نیست.")}</p></div>
  <div className="panel fundamental-mood">
   <div><span className="eyebrow">HEADLINE SENTIMENT · HEURISTIC</span><h3>{tx("جمع‌بندی اولیه فضای خبرها")}</h3></div>
   <div className={`mood-score ${newsMood.tone}`}><b>{newsMood.label}</b><span>{tx('مثبت ','Positive ')}{newsMood.positive} · {tx('منفی ','Negative ')}{newsMood.negative} · {tx('امتیاز ','Score ')}{newsMood.score>0?'+':''}{newsMood.score}</span></div>
   <p>{tx("این برچسب از واژه‌های مشخص در تیتر و خلاصه خبرها به‌صورت قاعده‌محور استخراج می‌شود؛ تحلیل معنایی هوش مصنوعی نیست و ممکن است زمینه خبر یا اثر متفاوت خبر بر هر دارایی را تشخیص ندهد.")}</p>
  </div>
  <div className="fundamental-grid">
   <div className="panel fundamental-card"><div className="panel-head"><div><span className="eyebrow">ECONOMIC CALENDAR</span><h3><Landmark size={16}/>{tx(" رویدادهای مهم اقتصادی")}</h3></div><Globe2 color="#60bfa9"/></div>
    {loading?<div className="analysis-message"><RefreshCw className="spin"/>{tx(" در حال دریافت تقویم…")}</div>:upcoming.length?<div className="fundamental-list">{upcoming.map(e=><div className="fundamental-row" key={e.id}><div><b>{showTranslations?(translated['event-'+e.id]||tx('در حال ترجمه…')):e.name}</b><small>{e.currency||e.countryCode} · {dateText(e.time,language,e.timeMode!=='exact')}</small></div><span className="importance-high">{tx("مهم")}</span><div className="event-values"><small>{tx('قبلی ','Previous ')}{numberText(e.previous,e,language)} · {tx('پیش‌بینی ','Forecast ')}{numberText(e.forecast,e,language)}</small><b>{eventSurprise(e,language)}{e.actual!=null?(language==='en'?' · Actual ':' · واقعی ')+numberText(e.actual,e,language):''}</b></div></div>)}</div>:<p className="muted">{tx("برای ارزها و بازار انتخاب‌شده رویداد مهمی در بازه پیش‌رو ثبت نشده است.")}</p>}
   </div>
   <div className="panel fundamental-card"><div className="panel-head"><div><span className="eyebrow">MARKET NEWS</span><h3><Newspaper size={16}/> {tx('آخرین خبرهای بازار')}</h3></div><button className="translate-button" onClick={toggleTranslation} disabled={translationBusy}>{translationBusy?tx('در حال ترجمه…'):showTranslations?tx('نمایش متن اصلی','Show original'):tx('ترجمه خبرها','Translate to Persian')}</button><Globe2 color="#60bfa9"/></div>
    {translationNote&&<p className="muted">{translationNote}</p>}{loading?<div className="analysis-message"><RefreshCw className="spin"/> {tx('در حال دریافت خبرها…')}</div>:news.length?<div className="fundamental-list">{news.map((item,i)=><div className="fundamental-row news-row" key={item.url||item.link||i}><div><b>{showTranslations?(translated['news-'+i]||tx('در حال ترجمه…','Translating…')):(item.title||item.headline||tx('خبر بدون عنوان','Untitled news'))}</b><small>{item.publisher||item.source||(en?'News source':'منبع خبری')} · {dateText(item.publishedDate||item.publishedAt||item.date,language)}</small></div >{(item.url||item.link)&&<a href={item.url||item.link} target="_blank" rel="noreferrer">{tx('مشاهده خبر')}</a>}</div>)}</div>:<p className="muted">{tx("در حال حاضر خبری برای این نماد دریافت نشد.")}</p>}
   </div>
  </div>
  {error&&<p className="fundamental-caveat"><AlertTriangle size={14}/> {error}</p>}
  <p className="fundamental-footnote"><Clock3 size={13}/>{tx(" زمان‌ها بر اساس منطقه زمانی دستگاه نمایش داده می‌شوند. تیتر خبرها به زبان منبع هستند. جمع‌بندی احساسات فقط یک فیلتر واژه‌محور ابتدایی است و تحلیل معنایی کامل یا ترجمه خودکار نیست؛ داده بنیادی ممکن است ناقص یا با تأخیر باشد.")}</p>
 </section>;
}
