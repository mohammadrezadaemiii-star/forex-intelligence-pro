import React from 'react';
import {Activity,ArrowDownRight,ArrowUpRight,ShieldAlert,Target,Clock3} from 'lucide-react';
const n=v=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:5}):'—';
export default function AlgorithmicReport({selected,tf,analysis,fundamentalRisk,onExecute,language='fa'}){
 const en=language==='en';
 const tx=(fa,english=fa)=>en?(english===fa?fa:english):fa;
 if(!analysis)return <section className={`panel algorithmic-report ${en?'is-english':''}`} dir={en?'ltr':'rtl'}><div className="panel-head"><div><span className="eyebrow">RULE-BASED MARKET ENGINE</span><h3><Activity size={18} style={{verticalAlign:'middle',marginLeft:7}}/>{tx(" گزارش الگوریتمی")}</h3></div><ShieldAlert color="#d9b36b"/></div><p className="muted">{tx("پس از دریافت کندل معتبر، برنامه ورود، حدضرر و اهداف محاسبه می‌شوند.")}</p></section>;
 const a=analysis;
 const blocked=Boolean(fundamentalRisk?.blocked);
 const p=blocked?{...a.tradePlan,side:tx('فعلاً صبر','Wait'),sideCode:'wait',entry:null,stop:null,target1:null,target2:null,riskReward:null,reason:fundamentalRisk?.reason||'ریسک خبر قابل ارزیابی نیست؛ فعلاً صبر کن.',trigger:'پس از رفع ریسک خبر و بسته‌شدن کندل تأییدی دوباره تحلیل کن.'}:a.tradePlan;
 const bullish=a.score>=2,bearish=a.score<=-2;
 const tfMinutes=({'5':5,'15':15,'60':60,'240':240,'D':1440,'W':10080})[tf]||60;
 const entryDeadline=new Date(Date.now()+tfMinutes*3*60000);
 const entryWindow=Number.isFinite(entryDeadline.getTime())?entryDeadline.toLocaleString(en?'en-US':'fa-IR',{dateStyle:'short',timeStyle:'short'}):'—';
 const exitHorizon=tfMinutes<60?'حدود ۱ تا ۳ کندل؛ زمان قطعی قابل پیش‌بینی نیست':tfMinutes<1440?'در چند کندل آینده؛ وابسته به رسیدن قیمت به حد سود یا حد ضرر':'در افق چند کندل روزانه/هفتگی؛ وابسته به رفتار قیمت';
 const invalid=bullish?'بسته‌شدن کندل زیر EMA 20 یا شکست حمایت':bearish?'بسته‌شدن کندل بالای EMA 20 یا شکست مقاومت':'شکست معتبر حمایت یا مقاومت همراه با تأیید مومنتوم';
 return <section className="panel algorithmic-report">
  <div className="panel-head"><div><span className="eyebrow">RULE-BASED MARKET ENGINE</span><h3><Activity size={18} style={{verticalAlign:'middle',marginLeft:7}}/>{tx(" استراتژی معاملاتی محاسباتی")}</h3></div><span className="algorithm-tag">{tx("بر پایه کندل‌های فید بازار")}</span></div>
  <div className="algorithm-summary"><b>{selected.label} · {selected.name}</b><span>تایم‌فریم {tf==='D'?'روزانه':tf==='W'?'هفتگی':tf==='240'?'۴ ساعته':tf+' دقیقه'}</span><strong className={bullish?'up':bearish?'down':'neutral'}>{a.direction} · امتیاز {a.score>0?'+':''}{a.score}</strong></div>
  <div className="algorithm-grid"><div><small>{tx("تأیید تایم‌فریم بالاتر")}</small><b>{a.higherTimeframe ? (a.higherTimeframe==="D"?"روزانه":a.higherTimeframe==="W"?"هفتگی":a.higherTimeframe==="240"?"۴ ساعته":a.higherTimeframe==="60"?"۱ ساعته":a.higherTimeframe) + " · " + (a.higherTimeframeDirection||"داده کافی نیست") : "ندارد"}</b></div><div><small>{tx("قدرت روند (ADX 14)")}</small><b>{n(a.adx)} {a.adx==null?"":a.adx>=25?"· قوی":a.adx>=18?"· قابل‌قبول":"· ضعیف"}</b></div><div><small>{tx("فیلتر ورود")}</small><b>{p.sideCode==='wait'?"تأیید کامل نشده":"تأیید چندشرطی"}</b></div></div>
  {blocked&&<div className="fundamental-caveat"><ShieldAlert size={15}/>{fundamentalRisk?.reason||"بررسی ریسک بنیادی کامل نشده است."}</div>}
  <div className="algorithm-plan"><Target size={18}/><div><b>تصمیم فعلی: {p.side}</b><p>{p.reason}</p><small>{p.trigger}</small></div></div>
  <div className="algorithm-grid">
   <div><small>{tx("قیمت آخرین کندل")}</small><b>{n(a.last)}</b></div><div><small>{tx("ورود / شرط فعال‌سازی")}</small><b>{n(p.entry)}</b></div><div><small>{tx("حد ضرر")}</small><b>{n(p.stop)}</b></div>
   <div><small>{tx("هدف اول")}</small><b>{n(p.target1)}</b></div><div><small>{tx("هدف دوم")}</small><b>{n(p.target2)}</b></div><div><small>{tx("نسبت سود به ریسک هدف دوم")}</small><b>{p.riskReward?n(p.riskReward):'—'}</b></div>
   <div><small>{tx("حمایت محاسباتی")}</small><b>{n(a.support)}</b></div><div><small>{tx("مقاومت محاسباتی")}</small><b>{n(a.resistance)}</b></div><div><small>{tx("ATR (۱۴)")}</small><b>{n(a.atr)}</b></div>
  </div>
  <div className="algorithm-grid trade-timing-grid">
   <div><small>{tx("بازه اعتبار ورود")}</small><b>{p.sideCode==='wait'?'فعلاً غیرفعال':'از اکنون تا '+entryWindow}</b></div>
   <div><small>{tx("شرط ورود")}</small><b>{p.trigger}</b></div>
   <div><small>{tx("زمان خروج تخمینی")}</small><b>{p.sideCode==='wait'?'پس از فعال‌شدن یک برنامه معتبر':exitHorizon}</b></div>
   <div><small>{tx("شرط خروج")}</small><b>{tx("حد سود اول/دوم یا حد ضرر؛ خروج زودتر در صورت نقض ساختار")}</b></div>
   <div><small>{tx("انقضای سفارش شرطی")}</small><b>{p.sideCode==='wait'?'—':'پس از ۳ کندل بدون فعال‌شدن ورود'}</b></div>
   <div><small>{tx("نوع سفارش")}</small><b>{tx("شبیه‌سازی شرطی؛ بدون اتصال به بروکر")}</b></div>
  </div>
  <div className="paper-execute-row"><div><b>{tx("اجرای برنامه روی حساب آزمایشی")}</b><small>{tx("با فشردن دکمه، برنامه شرطی در دفتر معاملات مجازی ذخیره می‌شود؛ سفارش به بازار ارسال نمی‌شود.")}</small></div><button type="button" className="paper-execute" disabled={p.sideCode==='wait'||blocked||!Number.isFinite(p.entry)||!Number.isFinite(p.stop)} onClick={()=>onExecute?.(p)}>{tx("ثبت برنامه در سبد آزمایشی")}</button></div>
  <div className="analysis-reasons"><b>{tx("دلایل محاسباتی")}</b>{a.reasons.map((r,i)=><p key={i}>• {r}</p>)}</div>
  <div className="data-timestamp"><Clock3 size={14}/>{tx(" اعتبار شرط ورود: تا ۳ کندل بعدی؛ زمان دقیق به تایم‌فریم انتخابی وابسته است. شرطی که فعال نشود منقضی می‌شود.")}</div>
  <p className="muted">ورود فقط با هم‌جهتی تایم‌فریم بالاتر، ADX حداقل ۱۸، نبود رویداد بنیادی پرریسک و تأیید شکست فعال می‌شود. مبنای محاسبه کندل‌های فید بازار است و نه داده داخلی ویجت TradingView. این استراتژی قانون‌محور است؛ تضمین سود، احتمال برد کالیبره‌شده یا توصیه مالی نیست. قبل از استفاده واقعی باید روی داده تاریخی بک‌تست شود.</p>
 </section>;
}
