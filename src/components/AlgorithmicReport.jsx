import React from 'react';
import {Activity,ArrowDownRight,ArrowUpRight,ShieldAlert,Target,Clock3} from 'lucide-react';
const n=v=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:5}):'—';
export default function AlgorithmicReport({selected,tf,analysis,fundamentalRisk}){
 if(!analysis)return <section className="panel algorithmic-report"><div className="panel-head"><div><span className="eyebrow">RULE-BASED MARKET ENGINE</span><h3><Activity size={18} style={{verticalAlign:'middle',marginLeft:7}}/> گزارش الگوریتمی</h3></div><ShieldAlert color="#d9b36b"/></div><p className="muted">پس از دریافت کندل معتبر، برنامه ورود، حدضرر و اهداف محاسبه می‌شوند.</p></section>;
 const a=analysis;\n const blocked=Boolean(fundamentalRisk?.blocked);\n const p=blocked?{...a.tradePlan,side:'فعلاً صبر',entry:null,stop:null,target1:null,target2:null,riskReward:null,reason:fundamentalRisk?.reason||'ریسک خبر قابل ارزیابی نیست؛ فعلاً صبر کن.',trigger:'پس از رفع ریسک خبر و بسته‌شدن کندل تأییدی دوباره تحلیل کن.'}:a.tradePlan;
 const bullish=a.score>=2,bearish=a.score<=-2;
 const invalid=bullish?'بسته‌شدن کندل زیر EMA 20 یا شکست حمایت':bearish?'بسته‌شدن کندل بالای EMA 20 یا شکست مقاومت':'شکست معتبر حمایت یا مقاومت همراه با تأیید مومنتوم';
 return <section className="panel algorithmic-report">
  <div className="panel-head"><div><span className="eyebrow">RULE-BASED MARKET ENGINE</span><h3><Activity size={18} style={{verticalAlign:'middle',marginLeft:7}}/> استراتژی معاملاتی محاسباتی</h3></div><span className="algorithm-tag">بر پایه کندل‌های فید بازار</span></div>
  <div className="algorithm-summary"><b>{selected.label} · {selected.name}</b><span>تایم‌فریم {tf==='D'?'روزانه':tf==='W'?'هفتگی':tf==='240'?'۴ ساعته':tf+' دقیقه'}</span><strong className={bullish?'up':bearish?'down':'neutral'}>{a.direction} · امتیاز {a.score>0?'+':''}{a.score}</strong></div>
  <div className="algorithm-grid"><div><small>تأیید تایم‌فریم بالاتر</small><b>{a.higherTimeframe ? (a.higherTimeframe==="D"?"روزانه":a.higherTimeframe==="W"?"هفتگی":a.higherTimeframe==="240"?"۴ ساعته":a.higherTimeframe==="60"?"۱ ساعته":a.higherTimeframe) + " · " + (a.higherTimeframeDirection||"داده کافی نیست") : "ندارد"}</b></div><div><small>قدرت روند (ADX 14)</small><b>{n(a.adx)} {a.adx==null?"":a.adx>=25?"· قوی":a.adx>=18?"· قابل‌قبول":"· ضعیف"}</b></div><div><small>فیلتر ورود</small><b>{p.side==="فعلاً صبر"?"تأیید کامل نشده":"تأیید چندشرطی"}</b></div></div>
  {blocked&&<div className="fundamental-caveat"><ShieldAlert size={15}/>{fundamentalRisk?.reason||"بررسی ریسک بنیادی کامل نشده است."}</div>}\n  <div className="algorithm-plan"><Target size={18}/><div><b>تصمیم فعلی: {p.side}</b><p>{p.reason}</p><small>{p.trigger}</small></div></div>
  <div className="algorithm-grid">
   <div><small>قیمت آخرین کندل</small><b>{n(a.last)}</b></div><div><small>ورود / شرط فعال‌سازی</small><b>{n(p.entry)}</b></div><div><small>حد ضرر</small><b>{n(p.stop)}</b></div>
   <div><small>هدف اول</small><b>{n(p.target1)}</b></div><div><small>هدف دوم</small><b>{n(p.target2)}</b></div><div><small>نسبت سود به ریسک هدف دوم</small><b>{p.riskReward?n(p.riskReward):'—'}</b></div>
   <div><small>حمایت محاسباتی</small><b>{n(a.support)}</b></div><div><small>مقاومت محاسباتی</small><b>{n(a.resistance)}</b></div><div><small>ATR (۱۴)</small><b>{n(a.atr)}</b></div>
  </div>
  <div className="analysis-reasons"><b>دلایل محاسباتی</b>{a.reasons.map((r,i)=><p key={i}>• {r}</p>)}</div>
  <div className="data-timestamp"><Clock3 size={14}/> اعتبار شرط ورود: تا ۳ کندل بعدی؛ زمان دقیق به تایم‌فریم انتخابی وابسته است. شرطی که فعال نشود منقضی می‌شود.</div>
  <p className="muted">ورود فقط با هم‌جهتی تایم‌فریم بالاتر، ADX حداقل ۱۸، نبود رویداد بنیادی پرریسک و تأیید شکست فعال می‌شود. مبنای محاسبه کندل‌های فید بازار است و نه داده داخلی ویجت TradingView. این استراتژی قانون‌محور است؛ تضمین سود، احتمال برد کالیبره‌شده یا توصیه مالی نیست. قبل از استفاده واقعی باید روی داده تاریخی بک‌تست شود.</p>
 </section>;
}
