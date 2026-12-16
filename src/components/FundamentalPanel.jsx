import React,{useEffect,useState} from 'react';
import {Globe2,Newspaper,Landmark,AlertTriangle,RefreshCw,Clock3} from 'lucide-react';

const API='https://biquote.io/api';
const countryByCurrency={USD:'US',EUR:'EU',GBP:'GB',JPY:'JP',CHF:'CH',AUD:'AU',CAD:'CA',NZD:'NZ',CNY:'CN'};
function marketMeta(asset){
 const s=asset?.symbol||'';
 if(s.includes('XAU')||s.includes('XAG'))return {symbol:s.includes('XAU')?'XAUUSD':'XAGUSD',countries:['US'],title:'فلزات گران‌بها',drivers:['شاخص دلار آمریکا و بازده اوراق خزانه','تورم آمریکا و انتظارات نرخ بهره فدرال رزرو','تقاضای دارایی امن و ریسک‌های ژئوپلیتیک']};
 if(s.startsWith('FX:')){const pair=s.slice(3).replace('/','');const base=pair.slice(0,3),quote=pair.slice(3,6);return {symbol:pair,countries:[countryByCurrency[base],countryByCurrency[quote]].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i),title:'جفت‌ارز '+pair,drivers:['تصمیم نرخ بهره بانک مرکزی دو ارز','تورم، اشتغال و رشد اقتصادی هر دو اقتصاد','اختلاف بازده اوراق و انتظارات سیاست پولی']};}
 if(s.startsWith('BINANCE:')){const pair=s.slice(8).toUpperCase();return {symbol:pair,countries:['US'],title:'رمزارزها',drivers:['نقدینگی جهانی، نرخ بهره و قدرت دلار','جریان سرمایه نهادی و وضعیت صندوق‌های قابل معامله','قوانین‌گذاری، اخبار صرافی‌ها و ریسک شبکه']};}
 const index=s==='INDEX:FTSE'?['UK100',['GB']]:s==='INDEX:DAX'?['DE30',['DE']]:s==='INDEX:N225'?['JP225',['JP']]:s==='INDEX:NDX'?['USTEC',['US']]:s==='INDEX:DJI'?['US30',['US']]:['US500',['US']];
 return {symbol:index[0],countries:index[1],title:'شاخص‌های سهام',drivers:['تصمیم بانک مرکزی و بازده اوراق','رشد اقتصادی، تورم و گزارش‌های اشتغال','سود شرکت‌ها و ریسک‌های ژئوپلیتیک']};
}
async function getJson(url){
 const response=await fetch(url,{headers:{Accept:'application/json'},cache:'no-store'});
 const data=await response.json().catch(()=>null);
 if(!response.ok)throw new Error(data?.message||data?.error||'دریافت اطلاعات بنیادی ناموفق بود.');
 return data;
}
const dateText=value=>{const d=new Date(value);return Number.isNaN(d.getTime())?'زمان نامشخص':d.toLocaleString('fa-IR',{dateStyle:'short',timeStyle:'short'});};
const numberText=(value,event)=>{if(value==null)return '—';const number=Number(value).toLocaleString('fa-IR',{maximumFractionDigits:2});const scale=event?.multiplier==='thousands'?' هزار':event?.multiplier==='millions'?' میلیون':event?.multiplier==='billions'?' میلیارد':'';const unit=event?.unit==='percent'?'٪':event?.unit==='currency'?'':event?.unit==='barrel'?' بشکه':'';return number+scale+unit;};

const positiveTerms=['beats estimates','above forecast','record profit','profit rises','strong growth','rate cut','cuts rates','dovish','inflation cools','jobs growth','approval','inflows','surge','rally','upgrade','bullish','recovery','demand rises'];
const negativeTerms=['misses estimates','below forecast','profit falls','weak growth','rate hike','raises rates','hawkish','inflation rises','job losses','outflows','selloff','crash','downgrade','bearish','recession','default','sanctions','war'];
function scoreNews(items){
 let positive=0,negative=0;
 for(const item of items){const text=((item.title||item.headline||'')+' '+(item.description||item.summary||'')).toLowerCase();if(positiveTerms.some(k=>text.includes(k)))positive++;if(negativeTerms.some(k=>text.includes(k)))negative++;}
 const score=positive-negative;
 return {positive,negative,score,label:score>=2?'تمایل خبری مثبت':score<=-2?'تمایل خبری منفی':'تمایل خبری خنثی/نامشخص',tone:score>=2?'positive':score<=-2?'negative':'neutral'};
}
\nfunction eventSurprise(e){
 if(e.actual==null||e.forecast==null)return 'هنوز نتیجه منتشر نشده';
 if(Number(e.actual)>Number(e.forecast))return 'بالاتر از پیش‌بینی';
 if(Number(e.actual)<Number(e.forecast))return 'پایین‌تر از پیش‌بینی';
 return 'مطابق پیش‌بینی';
}
export default function FundamentalPanel({selected,onRiskChange}){
 const meta=marketMeta(selected);
 const [events,setEvents]=useState([]),[news,setNews]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let active=true;
  setLoading(true);setError('');setEvents([]);setNews([]);
  onRiskChange?.({loading:true,blocked:true,reason:'در حال بررسی تقویم اقتصادی؛ تا تکمیل بررسی ورود انجام نده.'});
  const now=new Date(),from=new Date(now.getTime()-60*60*1000),to=new Date(now.getTime()+7*24*60*60*1000);
  const calendarUrl=new URL(API+'/calendar');
  calendarUrl.searchParams.set('from',from.toISOString());calendarUrl.searchParams.set('to',to.toISOString());
  calendarUrl.searchParams.set('countries',meta.countries.join(','));calendarUrl.searchParams.set('importance','high');calendarUrl.searchParams.set('limit','100');
  const newsUrl=new URL(API+'/news/market');
  newsUrl.searchParams.set('symbol',meta.symbol);newsUrl.searchParams.set('language','en');newsUrl.searchParams.set('country','US');newsUrl.searchParams.set('maxResults','8');
  Promise.allSettled([getJson(calendarUrl.toString()),getJson(newsUrl.toString())]).then(results=>{
   if(!active)return;
   const calendarOk=results[0].status==='fulfilled'&&Array.isArray(results[0].value);
   const newsOk=results[1].status==='fulfilled';
   const list=calendarOk?results[0].value:[];
   const articles=newsOk?(Array.isArray(results[1].value)?results[1].value:(results[1].value?.items||results[1].value?.articles||[])):[];
   setEvents(list.sort((a,b)=>new Date(a.time)-new Date(b.time)));
   setNews(articles.slice(0,8));
   const nowMs=Date.now();
   const imminent=list.find(e=>{if(e.importance!=='high')return false;const eventMs=new Date(e.time).getTime();if(!Number.isFinite(eventMs))return false;if(e.timeMode!=='exact'){const start=new Date(nowMs);start.setUTCHours(0,0,0,0);return eventMs>=start.getTime()&&eventMs<start.getTime()+24*60*60*1000;}return eventMs>=nowMs-15*60*1000&&eventMs<=nowMs+30*60*1000;});
   if(!calendarOk){onRiskChange?.({loading:false,blocked:true,reason:'تقویم اقتصادی دریافت نشد؛ ریسک خبر قابل ارزیابی نیست، فعلاً وارد معامله نشو.'});}
   else if(imminent){onRiskChange?.({loading:false,blocked:true,reason:'رویداد مهم '+imminent.name+' برای '+(imminent.currency||imminent.countryCode)+' در بازه پرریسک قرار دارد؛ پس از انتشار و بسته‌شدن کندل تأییدی دوباره بررسی کن.'});}
   else{onRiskChange?.({loading:false,blocked:false,reason:calendarOk?'در بازه ۱۵ دقیقه پس از انتشار تا ۳۰ دقیقه پیش از رویداد مهم، خبر پرریسک شناسایی نشد.':'وضعیت خبر نامشخص است.'});}
   setError(!calendarOk?'تقویم اقتصادی در دسترس نیست.':!newsOk?'اخبار فعلاً بارگذاری نشدند.':'');
   setLoading(false);
  });
  return()=>{active=false;};
 },[selected?.symbol]);
 const upcoming=events.filter(e=>new Date(e.time).getTime()>=Date.now()-15*60*1000).slice(0,8);\n const newsMood=scoreNews(news);
 return <section className="fundamental-section">
  <div className="section-head"><div><h3>تحلیل فاندامنتال · {selected?.label}</h3><p>تقویم واقعی رویدادها و خبرهای مرتبط با نماد</p></div><span className="data-note">منبع: Biquote · بدون کلید API</span></div>
  <div className="fundamental-context panel"><div className="fundamental-context-title"><Landmark size={19}/><div><b>{meta.title}</b><small>محرک‌های بنیادی که باید پیش از معامله بررسی شوند</small></div></div><div className="fundamental-drivers">{meta.drivers.map((d,i)=><div key={i}><span>{i+1}</span>{d}</div>)}</div><p className="fundamental-caveat"><AlertTriangle size={14}/> عدد واقعی را با پیش‌بینی مقایسه کن؛ اثر خبر را با واکنش قیمت، دلار و بازده اوراق بسنج. بالاتر یا پایین‌تر بودن عدد به‌تنهایی به معنی مثبت یا منفی بودن آن برای بازار نیست.</p></div>
  <div className="panel fundamental-mood">
   <div><span className="eyebrow">HEADLINE SENTIMENT · HEURISTIC</span><h3>جمع‌بندی اولیه فضای خبرها</h3></div>
   <div className={`mood-score ${newsMood.tone}`}><b>{newsMood.label}</b><span>مثبت {newsMood.positive} · منفی {newsMood.negative} · امتیاز {newsMood.score>0?'+':''}{newsMood.score}</span></div>
   <p>این برچسب از واژه‌های مشخص در تیتر و خلاصه خبرها به‌صورت قاعده‌محور استخراج می‌شود؛ تحلیل معنایی هوش مصنوعی نیست و ممکن است زمینه خبر یا اثر متفاوت خبر بر هر دارایی را تشخیص ندهد.</p>
  </div>
  <div className="fundamental-grid">
   <div className="panel fundamental-card"><div className="panel-head"><div><span className="eyebrow">ECONOMIC CALENDAR</span><h3><Landmark size={16}/> رویدادهای مهم اقتصادی</h3></div><Globe2 color="#60bfa9"/></div>
    {loading?<div className="analysis-message"><RefreshCw className="spin"/> در حال دریافت تقویم…</div>:upcoming.length?<div className="fundamental-list">{upcoming.map(e=><div className="fundamental-row" key={e.id}><div><b>{e.name}</b><small>{e.currency||e.countryCode} · {dateText(e.time)}</small></div><span className="importance-high">مهم</span><div className="event-values"><small>قبلی {numberText(e.previous,e)} · پیش‌بینی {numberText(e.forecast,e)}</small><b>{eventSurprise(e)}{e.actual!=null?' · واقعی '+numberText(e.actual,e):''}</b></div></div>)}</div>:<p className="muted">برای ارزها و بازار انتخاب‌شده رویداد مهمی در بازه پیش‌رو ثبت نشده است.</p>}
   </div>
   <div className="panel fundamental-card"><div className="panel-head"><div><span className="eyebrow">MARKET NEWS</span><h3><Newspaper size={16}/> آخرین خبرهای بازار</h3></div><Globe2 color="#60bfa9"/></div>
    {loading?<div className="analysis-message"><RefreshCw className="spin"/> در حال دریافت خبرها…</div>:news.length?<div className="fundamental-list">{news.map((item,i)=><div className="fundamental-row news-row" key={item.url||item.link||i}><div><b>{item.title||item.headline||'خبر بدون عنوان'}</b><small>{item.publisher||item.source||'منبع خبری'} · {dateText(item.publishedDate||item.publishedAt||item.date)}</small></div>{(item.url||item.link)&&<a href={item.url||item.link} target="_blank" rel="noreferrer">مشاهده خبر</a>}</div>)}</div>:<p className="muted">در حال حاضر خبری برای این نماد دریافت نشد.</p>}
   </div>
  </div>
  {error&&<p className="fundamental-caveat"><AlertTriangle size={14}/> {error}</p>}
  <p className="fundamental-footnote"><Clock3 size={13}/> زمان‌ها بر اساس منطقه زمانی دستگاه نمایش داده می‌شوند. تیتر خبرها به زبان منبع هستند. جمع‌بندی احساسات فقط یک فیلتر واژه‌محور ابتدایی است و تحلیل معنایی کامل یا ترجمه خودکار نیست؛ داده بنیادی ممکن است ناقص یا با تأخیر باشد.</p>
 </section>;
}
