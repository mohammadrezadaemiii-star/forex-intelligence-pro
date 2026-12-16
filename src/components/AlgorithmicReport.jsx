import React from 'react';
import {Activity,ArrowDownRight,ArrowUpRight,ShieldAlert,Target} from 'lucide-react';
const n=(v)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:5}):'—';
export default function AlgorithmicReport({selected,tf,analysis}){
 if(!analysis) return <section className="panel algorithmic-report"><div className="panel-head"><div><span className="eyebrow">RULE-BASED MARKET ENGINE</span><h3><Activity size={18} style={{verticalAlign:'middle',marginLeft:7}}/> گزارش الگوریتمی</h3></div><ShieldAlert color="#d9b36b"/></div><p className="muted">پس از دریافت کندل معتبر، سناریوها، سطوح ATR و همگرایی شاخص‌ها در این بخش محاسبه می‌شوند.</p></section>;
 const a=analysis, bullish=a.score>=2, bearish=a.score<=-2;
 const stop=bullish?a.last-1.5*a.atr:bearish?a.last+1.5*a.atr:null;
 const target=bullish?a.last+2*a.atr:bearish?a.last-2*a.atr:null;
 const invalid=bullish?'بسته‌شدن کندل زیر حمایت اخیر یا برگشت امتیاز به محدوده خنثی':bearish?'بسته‌شدن کندل بالای مقاومت اخیر یا برگشت امتیاز به محدوده خنثی':'شکست معتبر حمایت یا مقاومت همراه با افزایش دامنه نوسان';
 return <section className="panel algorithmic-report">
  <div className="panel-head"><div><span className="eyebrow">RULE-BASED MARKET ENGINE</span><h3><Activity size={18} style={{verticalAlign:'middle',marginLeft:7}}/> گزارش الگوریتمی فارسی</h3></div><span className="algorithm-tag">بدون API هوش مصنوعی</span></div>
  <div className="algorithm-summary"><b>{selected.label} · {selected.name}</b><span>تایم‌فریم {tf==='D'?'روزانه':tf==='W'?'هفتگی':tf==='240'?'۴ ساعته':tf+' دقیقه'}</span><strong className={bullish?'up':bearish?'down':'neutral'}>{a.direction} · امتیاز {a.score>0?'+':''}{a.score}</strong></div>
  <div className="algorithm-grid">
   <div><small>باند بالایی بولینگر</small><b>{n(a.bollingerUpper)}</b></div><div><small>میانگین بولینگر</small><b>{n(a.bollingerMiddle)}</b></div><div><small>باند پایینی بولینگر</small><b>{n(a.bollingerLower)}</b></div>
   <div><small>هیستوگرام MACD</small><b>{n(a.macdHistogram)}</b></div><div><small>حمایت محاسباتی</small><b>{n(a.support)}</b></div><div><small>مقاومت محاسباتی</small><b>{n(a.resistance)}</b></div>
  </div>
  <div className="algorithm-scenarios">
   <div><h4><ArrowUpRight size={16}/> سناریوی صعودی</h4><p>تثبیت قیمت بالای EMA 20 و مقاومت اخیر، همراه با RSI بالای ۵۰ و MACD مثبت، می‌تواند سناریوی ادامه حرکت صعودی را تقویت کند.</p></div>
   <div><h4><ArrowDownRight size={16}/> سناریوی نزولی</h4><p>تثبیت زیر EMA 20 و شکست حمایت اخیر، به‌ویژه با RSI زیر ۵۰ و MACD منفی، سناریوی نزولی را تقویت می‌کند.</p></div>
  </div>
  <div className="algorithm-plan"><Target size={17}/><div><b>سطوح نوسان مبتنی بر ATR (راهنمای سناریو، نه سفارش)</b><p>{stop===null?'جهت فعلی خنثی است؛ سطح ورود و حدضرر جهت‌دار پیشنهاد نمی‌شود.': 'حدضرر نمونه: '+n(stop)+' · هدف نمونه: '+n(target)}</p><small>ابطال سناریو: {invalid}.</small></div></div>
  <div className="analysis-reasons"><b>دلایل امتیازدهی</b>{a.reasons.map((r,i)=><p key={i}>• {r}</p>)}</div>
  <p className="muted">این گزارش با قواعد ثابت تکنیکال محاسبه شده و مدل زبانی یا پیش‌بینی قطعی نیست. امتیاز، احتمال برد نیست؛ سطوح ATR صرفاً نمونه آموزشی‌اند.</p>
 </section>;
}