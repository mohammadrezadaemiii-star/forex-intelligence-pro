import React, { useState } from 'react';
import { Activity, ArrowUpRight, ArrowDownRight, Bell, Globe2, LayoutDashboard, LineChart, LockKeyhole, Menu, Settings, ShieldCheck, Wallet, X, Search } from 'lucide-react';
import TradingViewWidget from './components/TradingViewWidget.jsx';
import { supabase } from './lib/supabase';

const markets = [
  { symbol:'FX:EURUSD', label:'EUR / USD', name:'یورو / دلار', category:'FOREX' },
  { symbol:'FX:GBPUSD', label:'GBP / USD', name:'پوند / دلار', category:'FOREX' },
  { symbol:'OANDA:XAUUSD', label:'XAU / USD', name:'طلای جهانی', category:'GOLD' },
  { symbol:'BINANCE:BTCUSDT', label:'BTC / USDT', name:'بیت‌کوین', category:'CRYPTO' },
  { symbol:'FX:USDJPY', label:'USD / JPY', name:'دلار / ین', category:'FOREX' }
];
const nav = [{label:'داشبورد',icon:LayoutDashboard},{label:'بازارها',icon:LineChart},{label:'تحلیل هوشمند',icon:Activity},{label:'سبد مجازی',icon:Wallet},{label:'مدیریت ریسک',icon:ShieldCheck}];

export default function App(){
 const [lang,setLang]=useState('fa');
 const [tab,setTab]=useState('داشبورد');
 const [symbol,setSymbol]=useState('OANDA:XAUUSD');
 const [trades,setTrades]=useState([]);
 const [login,setLogin]=useState(false);
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [notice,setNotice]=useState('');
 const isFa=lang==='fa';
 const selected=markets.find(m=>m.symbol===symbol)||markets[2];

 async function signIn(e){
   e.preventDefault();
   if(!supabase){setNotice(isFa?'ابتدا آدرس و کلید عمومی Supabase را در تنظیمات میزبانی وارد کنید.':'Configure Supabase environment variables first.');return;}
   const {error}=await supabase.auth.signInWithPassword({email,password});
   setNotice(error?.message||(isFa?'ورود موفق بود':'Signed in'));
 }
 async function signUp(e){
   e.preventDefault();
   if(!supabase){setNotice(isFa?'ابتدا Supabase را پیکربندی کنید.':'Configure Supabase first.');return;}
   const {error}=await supabase.auth.signUp({email,password});
   setNotice(error?.message||(isFa?'حساب ساخته شد؛ ایمیل خود را بررسی کنید.':'Account created. Check your email.'));
 }
 function addTrade(side){
   setTrades(t=>[{id:Date.now(),symbol:selected.label,side,price:'قیمت لحظه ثبت در نمودار',status:'مجازی'},...t]);
 }
 return <div className={isFa?'app':'app ltr'} dir={isFa?'rtl':'ltr'}>
  <aside className="sidebar">
   <div className="brand"><div className="brandmark">F</div><div><b>FOREX INTELLIGENCE</b><small>PRO TERMINAL</small></div></div>
   <div className="workspace">WORKSPACE <span className="live-dot"/> MARKET DATA</div>
   <nav>{nav.map(({label,icon:Icon})=><button key={label} className={tab===label?'active':''} onClick={()=>setTab(label)}><Icon size={18}/>{label}</button>)}</nav>
   <div className="side-bottom"><div className="risk-card"><ShieldCheck size={19}/><b>حالت محافظه‌کارانه</b><small>ریسک کنترل‌شده · معاملات آزمایشی</small></div><button onClick={()=>setLogin(true)}><LockKeyhole size={17}/> ورود / عضویت</button><button onClick={()=>setNotice('بخش تنظیمات در مرحله بعد تکمیل می‌شود.')}><Settings size={17}/> تنظیمات</button></div>
  </aside>
  <main className="main">
   <header><button className="mobile-menu"><Menu/></button><div><span className="eyebrow">MARKET INTELLIGENCE / OVERVIEW</span><h1>{tab}</h1></div><div className="header-actions"><span className="demo-pill">● PAPER TRADING</span><button className="icon-btn" onClick={()=>setLang(isFa?'en':'fa')}><Globe2 size={17}/>{isFa?'EN':'فا'}</button><button className="icon-btn" onClick={()=>setNotice('اعلان جدیدی وجود ندارد.')}><Bell size={17}/></button><div className="avatar">FI</div></div></header>
   <section className="welcome"><div><span className="eyebrow">LIVE MARKET CHARTS · TRADINGVIEW</span><h2>{isFa?'بازار را زنده ببین؛ هوشمندانه تصمیم بگیر':'Live market charts. Smarter decisions.'}</h2><p>{isFa?'نمودارهای تعاملی بازار در کنار تحلیل و مدیریت ریسک.':'Interactive market charts alongside analysis and risk management.'}</p></div><div className="welcome-icon"><LineChart size={42}/></div></section>

   <div className="section-head"><div><h3>پیش‌نمایش بازارها</h3><p>نمودارهای تعاملی ارائه‌شده توسط TradingView</p></div><span className="data-note">منبع نمودار: TradingView</span></div>
   <section className="market-grid">
    {markets.map(m=><article key={m.symbol} className={'market-card '+(symbol===m.symbol?'chosen':'')}><button className="market-select" onClick={()=>setSymbol(m.symbol)}><span>{m.label}</span><small>{m.name} · {m.category}</small></button><button className="mini-chart-button" onClick={()=>setSymbol(m.symbol)} aria-label={'نمایش نمودار '+m.label}><TradingViewWidget symbol={m.symbol} type="mini" height={150}/></button></article>)}
   </section>

   <div className="section-head chart-section-head"><div><h3>نمودار حرفه‌ای</h3><p>تغییر نماد، بازه زمانی و ابزارهای نموداری</p></div><select className="symbol-select" value={symbol} onChange={e=>setSymbol(e.target.value)}>{markets.map(m=><option key={m.symbol} value={m.symbol}>{m.label} — {m.name}</option>)}</select></div>
   <section className="panel main-chart-panel"><div className="chart-caption"><b>{selected.label}</b><span>{selected.name}</span><span className="tv-credit">Powered by TradingView</span></div><TradingViewWidget key={symbol} symbol={symbol} type="advanced" height={540} interval="60" locale={isFa?'fa_IR':'en'}/></section>

   <div className="content-grid">
    <section className="panel ai-panel"><div className="panel-head"><div><span className="eyebrow">AI MARKET ASSISTANT</span><h3>تحلیل‌گر هوشمند</h3></div><div className="ai-orb"><Activity/></div></div><div className="ai-status"><span className="status-dot"/> آماده اتصال به موتور AI</div><h4>{selected.label} — تحلیل بازار</h4><p>نمودار زنده/به‌روز را در TradingView بررسی کنید. تولید تحلیل هوش مصنوعی، تشخیص الگو و پیشنهاد سناریو تا اتصال سرویس داده و مدل AI غیرفعال است.</p><div className="ai-tags"><span>تحلیل تکنیکال</span><span>کنترل ریسک</span><span>AI integration pending</span></div><button className="primary full" onClick={()=>setNotice('برای تحلیل واقعی باید سرویس AI و فید داده قابل استفاده در سمت سرور متصل شود.')}>اجرای تحلیل هوشمند</button></section>
    <section className="panel risk-panel"><div className="panel-head"><div><span className="eyebrow">RISK MANAGEMENT</span><h3>قواعد مدیریت ریسک</h3></div><ShieldCheck color="#50d6ae"/></div><div className="risk-stat"><span>حد ریسک پیشنهادی اولیه</span><b>۰.۵٪ تا ۱٪</b></div><div className="risk-stat"><span>معاملات واقعی</span><b className="negative">غیرفعال</b></div><p>این مقادیر صرفاً تنظیمات نمونه هستند و قبل از استفاده باید متناسب با حساب و استراتژی کاربر تعیین شوند.</p></section>
   </div>

   <div className="section-head"><div><h3>معاملات مجازی</h3><p>هیچ سفارشی به بروکر ارسال نمی‌شود.</p></div><div className="trade-actions"><button className="buy" onClick={()=>addTrade('خرید')}><ArrowUpRight size={16}/> خرید مجازی</button><button className="sell" onClick={()=>addTrade('فروش')}><ArrowDownRight size={16}/> فروش مجازی</button></div></div>
   <section className="panel trades"><div className="trade-row trade-header"><span>نماد</span><span>جهت</span><span>قیمت</span><span>وضعیت</span></div>{trades.length?trades.map(t=><div className="trade-row" key={t.id}><b>{t.symbol}</b><span>{t.side}</span><span>{t.price}</span><span className="positive">{t.status}</span></div>):<div className="empty">هنوز معامله مجازی ثبت نشده است.</div>}</section>
   <div className="market-disclaimer">داده و نمودار از ویجت‌های TradingView نمایش داده می‌شود. پوشش نمادها، تأخیر قیمت و سطح دسترسی به داده زنده به بازار و منبع داده TradingView بستگی دارد؛ برای داده Real-time تضمین‌شده باید مجوز و فید مستقیم تأمین‌کننده بازار تهیه شود.</div>
   {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}　×</div>}
   <footer>FOREX INTELLIGENCE PRO <span>نسخه آزمایشی · معاملات واقعی غیرفعال</span></footer>
  </main>
  {login&&<div className="modal-backdrop" onClick={()=>setLogin(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={signIn}><button type="button" className="close" onClick={()=>setLogin(false)}><X/></button><h2>ورود / عضویت</h2><p>ورود و ثبت‌نام با Supabase؛ پس از تنظیم متغیرهای محیطی فعال می‌شود.</p><label>ایمیل<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>رمز عبور<input type="password" minLength="8" required value={password} onChange={e=>setPassword(e.target.value)}/></label><div className="auth-actions"><button className="primary" type="submit">ورود</button><button className="secondary" type="button" onClick={signUp}>ساخت حساب</button></div>{notice&&<small>{notice}</small>}</form></div>}
 </div>
}
