import React from "react";
import {Activity,TrendingUp,TrendingDown,Minus,ShieldAlert,GitBranch,Target,Newspaper,Landmark} from "lucide-react";
const n=v=>Number.isFinite(v)?v.toLocaleString("en-US",{maximumFractionDigits:5}):"—";
const positiveTerms=["beats estimates","above forecast","record profit","profit rises","strong growth","rate cut","cuts rates","dovish","inflation cools","jobs growth","inflows","surge","rally","upgrade","bullish","recovery","demand rises","ceasefire"];
const negativeTerms=["misses estimates","below forecast","profit falls","weak growth","rate hike","raises rates","hawkish","inflation rises","job losses","outflows","selloff","crash","downgrade","bearish","recession","default","sanctions","war","escalation"];
function headlineMood(items){
 let positive=0,negative=0;
 for(const item of items){const value=((item.title||item.headline||"")+" "+(item.summary||item.description||"")).toLowerCase();if(positiveTerms.some(term=>value.includes(term)))positive++;if(negativeTerms.some(term=>value.includes(term)))negative++;}
 return {positive,negative,score:positive-negative};
}
export default function IntegratedAnalysis({analysis,fundamentalRisk,fundamentalContext,language="fa",symbol}) {
 const en=language==="en",t=(fa,eng)=>en?eng:fa;
 if(!analysis)return <section className="panel"><h3>{t("گزارش نهایی ترکیبی","Integrated market report")}</h3><p className="muted">{t("پس از دریافت کندل معتبر، گزارش ساخته می‌شود.","Report will be generated after valid candles arrive.")}</p></section>;
 const a=analysis,st=a.structure||{},ch=a.channel||{},events=fundamentalContext?.events||[],news=fundamentalContext?.news||[];
 const mood=headlineMood(news),newsAdjustment=news.length?Math.max(-10,Math.min(10,mood.score*2)):0;
 const htf=a.higherTimeframeDirectionCode==="bullish"?1:a.higherTimeframeDirectionCode==="bearish"?-1:0;
 const structure=st.code==="bullish"?1:st.code==="bearish"?-1:0;
 const technicalScore=(a.score/5)*40+structure*25+htf*20;
 const score=technicalScore+newsAdjustment;
 const bias=score>=20?"bullish":score<=-20?"bearish":"neutral";
 const Icon=bias==="bullish"?TrendingUp:bias==="bearish"?TrendingDown:Minus;
 const location=ch.locationCode==="upper"?t("نزدیک سقف کانال","Near channel ceiling"):ch.locationCode==="lower"?t("نزدیک کف کانال","Near channel floor"):t("در میانه کانال","Mid-channel");
 const riskText=fundamentalRisk?.loading?t("تقویم اقتصادی هنوز در حال بررسی است؛ ورود مسدود بماند.","Calendar is still loading; entries remain blocked."):fundamentalRisk?.blocked?t("ریسک رویداد/داده بنیادی قابل قبول نیست: ","Fundamental/event risk is not cleared: ")+(fundamentalRisk.reason||""):t("رویداد پرریسک در پنجره بررسی‌شده شناسایی نشده؛ این به معنی مثبت بودن جهت بنیادی نیست.","No high-impact event was identified in the checked window; this is not a bullish fundamental signal.");
 const moodText=!news.length?t("داده خبری کافی برای تعیین تمایل بنیادی موجود نیست.","Not enough headline data for a directional fundamental view."):mood.score>=2?t("تمایل تیترهای خبری مثبت است (برآورد واژه‌محور).","Headline tone is positive (keyword-based estimate)."):mood.score<=-2?t("تمایل تیترهای خبری منفی است (برآورد واژه‌محور).","Headline tone is negative (keyword-based estimate)."):t("تمایل تیترهای خبری خنثی یا متناقض است.","Headline tone is neutral or mixed.");
 const plan=a.tradePlan||{};
 const horizon=t("کوتاه‌مدت: ","Short term: ")+(a.directionCode==="bullish"?t("مومنتوم فعلی متمایل به صعود است، اما ادامه حرکت نیازمند حفظ حمایت و EMA20 است.","Current momentum leans bullish, but continuation requires holding support and EMA20."):a.directionCode==="bearish"?t("مومنتوم فعلی متمایل به نزول است؛ شکست مقاومت یا بازپس‌گیری EMA20 سناریو را تضعیف می‌کند.","Current momentum leans bearish; a resistance break or reclaim of EMA20 weakens the case."):t("بازار جهت روشن ندارد؛ معامله در میانه دامنه ریسک نسبتاً بالایی دارد.","Direction is unclear; trading mid-range carries elevated risk."));
 const mid=t("میان‌مدت: ","Medium term: ")+(st.code==="bullish"?t("ساختار سقف‌ها و کف‌های بالاتر از سناریوی صعودی پشتیبانی می‌کند.","Higher swing highs and lows support the bullish scenario."):st.code==="bearish"?t("ساختار سقف‌ها و کف‌های پایین‌تر از سناریوی نزولی پشتیبانی می‌کند.","Lower swing highs and lows support the bearish scenario."):t("ساختار نوسانی/ترکیبی است؛ شکست دامنه باید تأیید شود.","Structure is mixed/ranging; a range break needs confirmation."));
 const long=t("بلندمدت: ","Long term: ")+(a.higherTimeframeDirection?t("تایم‌فریم بالاتر فعلاً ","Higher timeframe currently ")+a.higherTimeframeDirection:t("داده تایم‌فریم بالاتر کافی نیست؛ درباره روند بلندمدت نتیجه قطعی نمی‌دهیم.","Higher-timeframe data is insufficient; no firm long-term conclusion is made."));
 const upcoming=events.slice(0,6),latestNews=news.slice(0,5);
 return <section className="panel integrated-report" dir={en?"ltr":"rtl"}>
  <div className="panel-head"><div><span className="eyebrow">MULTI-FACTOR DECISION ENGINE</span><h3><Activity size={17}/>{t("تحلیل نهایی ترکیبی","Integrated final analysis")} · {symbol}</h3></div><span className="algorithm-tag">{t("تکنیکال + فاندامنتال + اخبار","Technical + fundamentals + news")}</span></div>
  <div className={`integrated-verdict ${bias}`}><Icon size={25}/><div><small>{t("جمع‌بندی تکنیکال، ساختار، خبر و رویداد","Technical, structure, news and event synthesis")}</small><b>{bias==="bullish"?t("تمایل صعودی","Bullish bias"):bias==="bearish"?t("تمایل نزولی","Bearish bias"):t("خنثی / انتظار","Neutral / wait")}</b></div><strong>{Math.round(score)} / 95</strong></div>
  <div className="structure-grid">
   <div><small>{t("جایگاه قیمت در کانال","Channel location")}</small><b>{location} · {n(ch.position)}%</b></div>
   <div><small>{t("جهت کانال رگرسیونی","Regression channel")}</small><b>{ch.direction==="up"?t("صعودی","Rising"):ch.direction==="down"?t("نزولی","Falling"):t("تقریباً افقی","Flat")}</b></div>
   <div><small>{t("ساختار سوئینگ","Swing structure")}</small><b>{st.label||"—"}</b></div>
   <div><small>{t("بازه ۸۰ کندلی","80-candle range")}</small><b>{n(st.recentLow)} — {n(st.recentHigh)}</b></div>
  </div>
  <div className="structure-grid">
   <div><small>{t("قدرت خریداران / فروشندگان (DI)","Buyer / seller pressure (DI)")}</small><b>{a.directional?("DI+ "+n(a.directional.plus)+" · DI− "+n(a.directional.minus)):"—"}</b></div>
   <div><small>{t("استوکاستیک ۱۴","Stochastic 14")}</small><b>{a.stochastic?("K "+n(a.stochastic.k)+" · D "+n(a.stochastic.d)):"—"}</b></div>
   <div><small>{t("جایگاه در باند بولینگر","Bollinger %B position")}</small><b>{Number.isFinite(a.bollingerPosition)?n(a.bollingerPosition)+"%":"—"}</b></div>
   <div><small>{t("نوسان نسبی (ATR%)","Relative volatility (ATR%)")}</small><b>{Number.isFinite(a.atrPercent)?n(a.atrPercent)+"%":"—"}</b></div>
   <div><small>{t("نسبت حجم اخیر به میانگین","Recent volume vs average")}</small><b>{Number.isFinite(a.volumeRatio)?n(a.volumeRatio)+"×":t("حجم معتبر موجود نیست","No reliable volume")}</b></div>
   <div><small>{t("تعدیل خبری محدود","Capped news adjustment")}</small><b>{news.length?((newsAdjustment>0?"+":"")+newsAdjustment+" / 10"):t("بدون داده","No data")}</b></div>
  </div>
  <div className="structure-levels"><b><GitBranch size={15}/>{t("کانال، حمایت و مقاومت","Channel, support & resistance")}</b><div>{[[t("کف کانال","Channel lower"),ch.lower],[t("میانه کانال","Channel mid"),ch.mid],[t("سقف کانال","Channel upper"),ch.upper],[t("حمایت","Support"),a.support],[t("مقاومت","Resistance"),a.resistance]].map(([label,value])=><span key={label}>{label}<b>{n(value)}</b></span>)}</div></div>
  {st.fibLevels&&<div className="structure-levels"><b><Target size={15}/>{t("سطوح اصلاح فیبوناچی از دامنه اخیر","Fibonacci retracement levels from recent range")}</b><div>{[["23.6%",st.fibLevels.level236],["38.2%",st.fibLevels.level382],["50%",st.fibLevels.level500],["61.8%",st.fibLevels.level618],["78.6%",st.fibLevels.level786]].map(([label,value])=><span key={label}>{label}<b>{n(value)}</b></span>)}</div></div>}
  <div className="integrated-story"><b>{t("روایت روان بازار","Plain-language market narrative")}</b><p>{horizon}</p><p>{mid}</p><p>{long}</p><p>{t("موقعیت فعلی قیمت: ","Current price location: ")}{location}. {ch.locationRisk==="extended_high"?t("قیمت در بخش بالایی کانال امتداد یافته؛ تعقیب خرید بدون پولبک می‌تواند نامناسب باشد.","Price is extended in the upper channel; chasing a long without a pullback may be poor risk."):ch.locationRisk==="extended_low"?t("قیمت در بخش پایینی کانال امتداد یافته؛ تعقیب فروش بدون پولبک می‌تواند نامناسب باشد.","Price is extended in the lower channel; chasing a short without a pullback may be poor risk."):t("موقعیت کانال به‌تنهایی سیگنال ورود نیست.","Channel location alone is not an entry signal.")}</p></div>
  <div className="fundamental-status"><ShieldAlert size={16}/><div><b>{t("فیلتر بنیادی و رویدادها","Fundamental & event-risk filter")}</b><p>{riskText}</p><p>{moodText} · {t("مثبت","Positive")} {mood.positive} / {t("منفی","Negative")} {mood.negative}</p></div></div>
  {upcoming.length>0&&<div className="structure-levels"><b><Landmark size={15}/>{t("رویدادهای اقتصادی دریافت‌شده","Retrieved economic events")}</b><div>{upcoming.map((e,i)=><span key={e.id||i}>{e.currency||e.countryCode} · {e.name}<b>{e.actual!=null&&e.actual!==""?String(e.actual):t("در انتظار انتشار","Pending")} / {e.forecast??"—"}</b></span>)}</div></div>}
  {latestNews.length>0&&<div className="structure-levels"><b><Newspaper size={15}/>{t("اخبار لحاظ‌شده در جمع‌بندی","Headlines included in synthesis")}</b><div>{latestNews.map((item,i)=><span key={item.url||i}>{item.title||item.headline||"—"}<b>{item.source||item.publisher||"News"} · {item.publishedAt?new Date(item.publishedAt).toLocaleString(en?"en-US":"fa-IR"):"—"}</b></span>)}</div></div>}
  <div className="integrated-plan"><b>{t("تصمیم معاملاتی فعلی","Current trading decision")}: {plan.side||t("صبر","Wait")}</b><div>{t("ورود","Entry")}: {n(plan.entry)} · {t("حد ضرر","Stop")}: {n(plan.stop)} · {t("هدف ۱","Target 1")}: {n(plan.target1)} · {t("هدف ۲","Target 2")}: {n(plan.target2)}</div><small>{plan.reason||""}</small></div>
  <p className="muted">{t("امتیاز خبری فقط تعدیل محدود و واژه‌محور دارد و رویدادهای اقتصادی به‌تنهایی جهت مثبت یا منفی نمی‌سازند. تفسیر معنایی خبر و مقایسه واقعی/پیش‌بینی در گزارش هوش مصنوعی انجام می‌شود؛ اگر داده‌ای ناقص یا قدیمی باشد، نتیجه باید با احتیاط خوانده شود. امتیاز، احتمال موفقیت نیست.","News contributes only a capped keyword-based adjustment; economic releases alone do not create a directional bias. Semantic interpretation and actual-versus-forecast context are handled by the AI report. Treat incomplete or stale data cautiously. This score is not a win probability.")}</p>
 </section>;
}
