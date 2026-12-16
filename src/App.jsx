import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Activity,ArrowUpRight,ArrowDownRight,Bell,LayoutDashboard,LineChart,LockKeyhole,Menu,Settings,ShieldCheck,Wallet,X,Search,RefreshCw,Star,TrendingUp,TrendingDown,Minus,Clock3} from 'lucide-react';
import TradingViewWidget from './components/TradingViewWidget.jsx';
import AlgorithmicReport from './components/AlgorithmicReport.jsx';
import FundamentalPanel from './components/FundamentalPanel.jsx';
import {supabase} from './lib/supabase';
import {fetchCandles,connectLiveFeed} from './lib/marketData';
import {analyzeCandles} from './lib/analysis';

const markets=[
{symbol:'OANDA:XAUUSD',label:'XAU/USD',name:'طلای جهانی',category:'فلزات',kind:'gold'},
{symbol:'FX:EURUSD',label:'EUR/USD',name:'یورو / دلار',category:'فارکس',kind:'forex'},
{symbol:'FX:GBPUSD',label:'GBP/USD',name:'پوند / دلار',category:'فارکس',kind:'forex'},
{symbol:'FX:USDJPY',label:'USD/JPY',name:'دلار / ین',category:'فارکس',kind:'forex'},
{symbol:'FX:USDCHF',label:'USD/CHF',name:'دلار / فرانک',category:'فارکس',kind:'forex'},
{symbol:'FX:AUDUSD',label:'AUD/USD',name:'دلار استرالیا / دلار',category:'فارکس',kind:'forex'},
{symbol:'FX:USDCAD',label:'USD/CAD',name:'دلار / دلار کانادا',category:'فارکس',kind:'forex'},
{symbol:'FX:NZDUSD',label:'NZD/USD',name:'دلار نیوزیلند / دلار',category:'فارکس',kind:'forex'},
{symbol:'FX:EURGBP',label:'EUR/GBP',name:'یورو / پوند',category:'فارکس',kind:'forex'},
{symbol:'FX:EURJPY',label:'EUR/JPY',name:'یورو / ین',category:'فارکس',kind:'forex'},
{symbol:'FX:GBPJPY',label:'GBP/JPY',name:'پوند / ین',category:'فارکس',kind:'forex'},
{symbol:'BINANCE:BTCUSDT',label:'BTC/USDT',name:'بیت‌کوین',category:'رمزارز',kind:'crypto'},
{symbol:'BINANCE:ETHUSDT',label:'ETH/USDT',name:'اتریوم',category:'رمزارز',kind:'crypto'},
{symbol:'BINANCE:BNBUSDT',label:'BNB/USDT',name:'بایننس کوین',category:'رمزارز',kind:'crypto'},
{symbol:'BINANCE:SOLUSDT',label:'SOL/USDT',name:'سولانا',category:'رمزارز',kind:'crypto'},
{symbol:'BINANCE:XRPUSDT',label:'XRP/USDT',name:'ریپل',category:'رمزارز',kind:'crypto'},
{symbol:'BINANCE:ADAUSDT',label:'ADA/USDT',name:'کاردانو',category:'رمزارز',kind:'crypto'},
{symbol:'BINANCE:DOGEUSDT',label:'DOGE/USDT',name:'دوج‌کوین',category:'رمزارز',kind:'crypto'},
{symbol:'BINANCE:AVAXUSDT',label:'AVAX/USDT',name:'آوالانچ',category:'رمزارز',kind:'crypto'},
{symbol:'BINANCE:LINKUSDT',label:'LINK/USDT',name:'چین‌لینک',category:'رمزارز',kind:'crypto'},
{symbol:'BINANCE:LTCUSDT',label:'LTC/USDT',name:'لایت‌کوین',category:'رمزارز',kind:'crypto'},
{symbol:'BINANCE:TRXUSDT',label:'TRX/USDT',name:'ترون',category:'رمزارز',kind:'crypto'},
{symbol:'OANDA:XAGUSD',label:'XAG/USD',name:'نقره جهانی',category:'فلزات',kind:'metal'},
{symbol:'INDEX:SPX',label:'S&P 500',name:'شاخص اس‌اندپی ۵۰۰',category:'شاخص‌ها',kind:'index'},
{symbol:'INDEX:NDX',label:'NASDAQ 100',name:'شاخص نزدک ۱۰۰',category:'شاخص‌ها',kind:'index'},
{symbol:'INDEX:DJI',label:'Dow Jones',name:'شاخص داوجونز',category:'شاخص‌ها',kind:'index'},
{symbol:'INDEX:FTSE',label:'FTSE 100',name:'شاخص فوتسی ۱۰۰',category:'شاخص‌ها',kind:'index'},
{symbol:'INDEX:DAX',label:'DAX 40',name:'شاخص دکس آلمان',category:'شاخص‌ها',kind:'index'},
{symbol:'INDEX:N225',label:'Nikkei 225',name:'شاخص نیکی ژاپن',category:'شاخص‌ها',kind:'index'}
];
const timeframes=[['5','۵ دقیقه'],['15','۱۵ دقیقه'],['60','۱ ساعت'],['240','۴ ساعت'],['D','روزانه'],['W','هفتگی']];
const nav=[['داشبورد',LayoutDashboard],['بازارها',LineChart],['تحلیل هوشمند',Activity],['سبد مجازی',Wallet],['مدیریت ریسک',ShieldCheck]];
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:5}):'—';
export default function App(){
 const [tab,setTab]=useState('داشبورد'),[symbol,setSymbol]=useState('OANDA:XAUUSD'),[query,setQuery]=useState(''),[category,setCategory]=useState('همه'),[tf,setTf]=useState('60');
 const [analysis,setAnalysis]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[updated,setUpdated]=useState(null);
 const [liveQuote,setLiveQuote]=useState(null),[liveStatus,setLiveStatus]=useState('connecting');
 const [fundamentalRisk,setFundamentalRisk]=useState({loading:true,blocked:true,reason:'در حال بررسی رویدادهای اقتصادی…'});
 const analysisRequest=useRef(0);
 const [trades,setTrades]=useState(()=>{try{return JSON.parse(localStorage.getItem('fip-paper-trades')||'[]')}catch{return[]}});
 const [watchlist,setWatchlist]=useState(()=>{try{return JSON.parse(localStorage.getItem('fip-watchlist')||'["OANDA:XAUUSD","BINANCE:BTCUSDT","FX:EURUSD"]')}catch{return[]}});
 const [risk,setRisk]=useState({balance:'10000',percent:'1',entry:'',stop:''});
 const [login,setLogin]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[notice,setNotice]=useState('');
 const selected=markets.find(m=>m.symbol===symbol)||markets[0];
 const visible=useMemo(()=>markets.filter(m=>(category==='همه'||m.category===category)&&[m.label,m.name,m.symbol].join(' ').toLowerCase().includes(query.toLowerCase())),[query,category]);
 const riskAmount=Number(risk.balance)*Number(risk.percent)/100;
 const positionSize=Number(risk.entry)>0&&Number(risk.stop)>0&&Number(risk.entry)!==Number(risk.stop)?riskAmount/Math.abs(Number(risk.entry)-Number(risk.stop)):null;
 useEffect(()=>{localStorage.setItem('fip-paper-trades',JSON.stringify(trades));},[trades]);
 useEffect(()=>{localStorage.setItem('fip-watchlist',JSON.stringify(watchlist));},[watchlist]);
 useEffect(()=>{setLiveQuote(null);const socket=connectLiveFeed(symbol,setLiveQuote,setLiveStatus);return()=>socket?.close();},[symbol]);
 async function runAnalysis(){
  const requestId=++analysisRequest.current;
  setLoading(true);setError('');setAnalysis(null);
  try{
   const higherTf=({'5':'60','15':'60','60':'240','240':'D','D':'W'})[tf]||null;
   const [rows,higherRows]=await Promise.all([
    fetchCandles(symbol,tf,500),
    higherTf?fetchCandles(symbol,higherTf,500).catch(()=>null):Promise.resolve(null)
   ]);
   let higherAnalysis=null;
   if(higherRows?.length>=60){try{higherAnalysis=analyzeCandles(higherRows);}catch{higherAnalysis=null;}}
   const result=analyzeCandles(rows,{higherTimeframeDirection:higherAnalysis?.direction||null});
   result.higherTimeframe=higherTf;result.higherTimeframeCount=higherRows?.length||0;
   if(requestId!==analysisRequest.current)return;
   setAnalysis(result);setUpdated(new Date());
  }catch(e){if(requestId===analysisRequest.current)setError(e.message||'خطای نامشخص در تحلیل.');}
  finally{if(requestId===analysisRequest.current)setLoading(false);}
 }
 useEffect(()=>{runAnalysis();},[symbol,tf]);
 async function signIn(e){e.preventDefault();if(!supabase){setNotice('ابتدا متغیرهای محیطی Supabase تنظیم شوند.');return;}const {error}=await supabase.auth.signInWithPassword({email,password});setNotice(error?.message||'ورود موفق بود.');}
 async function signUp(){if(!supabase){setNotice('ابتدا Supabase را پیکربندی کنید.');return;}const {error}=await supabase.auth.signUp({email,password});setNotice(error?.message||'حساب ساخته شد؛ ایمیل را بررسی کنید.');}
 function addTrade(plan){if(!analysis){setNotice('برای ثبت معامله مجازی، ابتدا داده قیمت معتبر دریافت کنید.');return;}if(!plan||plan.side==='فعلاً صبر'||!Number.isFinite(plan.entry)||!Number.isFinite(plan.stop)){setNotice('هنوز شرایط ورود معتبر نیست؛ معامله ثبت نشد.');return;}const tfMinutes=({'5':5,'15':15,'60':60,'240':240,'D':1440,'W':10080})[tf]||60;const now=Date.now();setTrades(t=>[{id:Date.now(),symbol:selected.label,side:plan.side,price:plan.entry,entry:plan.entry,stop:plan.stop,target1:plan.target1,target2:plan.target2,time:new Date(now).toISOString(),expiresAt:new Date(now+tfMinutes*3*60000).toISOString(),timeframe:tf,status:'ثبت‌شده؛ منتظر شرط ورود'},...t]);setNotice('معامله آزمایشی با برنامه ورود، حدضرر و اهداف ثبت شد. هیچ سفارش واقعی ارسال نشده است.');}
 const SignalIcon=analysis?.score>=2?TrendingUp:analysis?.score<=-2?TrendingDown:Minus;
 return <div className="app" dir="rtl">
 <aside className="sidebar"><div className="brand"><div className="brandmark">F</div><div><b>FOREX INTELLIGENCE</b><small>PRO TERMINAL</small></div></div><div className="workspace">MARKET INTELLIGENCE <span className="live-dot"/> DATA</div><nav>{nav.map(([label,Icon])=><button key={label} className={tab===label?'active':''} onClick={()=>setTab(label)}><Icon size={18}/>{label}</button>)}</nav><div className="side-bottom"><div className="risk-card"><ShieldCheck size={19}/><b>تحلیل مبتنی بر داده</b><small>بدون تضمین سود یا قطعیت سیگنال</small></div><button onClick={()=>setLogin(true)}><LockKeyhole size={17}/> ورود / عضویت</button><button onClick={()=>setNotice('تنظیمات اتصال داده در README پروژه مستند شده است.')}><Settings size={17}/> تنظیمات اتصال</button></div></aside>
 <main className="main"><header><button className="mobile-menu"><Menu/></button><div><span className="eyebrow">MARKET INTELLIGENCE / ALGORITHMIC TERMINAL</span><h1>{tab}</h1></div><div className="header-actions"><span className="demo-pill">● PAPER MODE</span><button className="icon-btn" onClick={()=>setLogin(true)}><LockKeyhole size={16}/> ورود</button><button className="icon-btn" onClick={()=>setNotice('اطلاعیه جدیدی وجود ندارد.')}><Bell size={16}/></button><div className="avatar">FI</div></div></header>
 <section className="welcome"><div><span className="eyebrow">DATA-DRIVEN MARKET WORKSPACE</span><h2>تحلیل چندبازاری؛ با داده، نه حدس</h2><p>فارکس، طلا و رمزارزها را جست‌وجو کن، نمودار را بررسی کن و شاخص‌های تکنیکال را کنار هم ببین.</p></div><div className="welcome-icon"><LineChart size={40}/></div></section>
 <div className="section-head"><div><h3>جست‌وجو و انتخاب بازار</h3><p>نماد دلخواه را جست‌وجو یا از فهرست انتخاب کن.</p></div><span className="data-note">{markets.length} نماد فهرست‌شده</span></div>
 <section className="panel market-browser"><div className="search-wrap"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="جست‌وجو: BTC، طلا، EUR/USD، بیت‌کوین..."/></div><div className="category-tabs">{['همه','فارکس','فلزات','رمزارز','شاخص‌ها'].map(c=><button className={category===c?'selected':''} key={c} onClick={()=>setCategory(c)}>{c}</button>)}</div><div className="asset-list">{visible.map(m=><div key={m.symbol} className={'asset-item '+(symbol===m.symbol?'selected':'')}><button className="asset-pick" onClick={()=>setSymbol(m.symbol)}><span className="asset-symbol">{m.label}</span><span className="asset-name">{m.name}</span><span className="asset-category">{m.category}</span></button><button className="watch-toggle" aria-label="افزودن به واچ‌لیست" onClick={()=>setWatchlist(w=>w.includes(m.symbol)?w.filter(x=>x!==m.symbol):[...w,m.symbol])}><Star size={15} fill={watchlist.includes(m.symbol)?'currentColor':'none'}/></button></div>)}</div>{!visible.length&&<div className="empty">نمادی با این مشخصات پیدا نشد.</div>}</section>
 <div className="section-head chart-section-head"><div><h3>نمودار پیشرفته · {selected.label}</h3><p>{selected.name} — منبع نمودار TradingView</p></div><span className="data-note live-price-note">{liveQuote&&(liveStatus==='live'||liveStatus==='closed'||liveStatus==='stale')?<>● {liveStatus==='live'?'زنده':liveStatus==='closed'?'بازار بسته · آخرین قیمت':'قیمت قدیمی · با احتیاط'} · {fmt(liveQuote.price)} · {new Date(liveQuote.time * 1000).toLocaleTimeString('fa-IR')}</>:liveStatus==='unavailable'?'فید زنده این نماد فعال نیست':liveStatus==='error'?'خطا در اتصال زنده':'در انتظار اتصال به فید زنده…'}</span></div>
 <section className="panel main-chart-panel"><div className="chart-caption"><b>{selected.label}</b><span>{selected.category}</span><span className="tv-credit">Powered by TradingView</span></div><TradingViewWidget key={symbol} symbol={symbol} type="advanced" height={520} interval={tf==='D'?'D':tf==='W'?'W':tf} locale="en"/></section>
 <div className="section-head"><div><h3>تحلیل تکنیکال هوشمند</h3><p>محاسبه شاخص‌ها از روی کندل‌های بازار؛ بدون API هوش مصنوعی و بدون سیگنال تضمینی</p></div><button className="refresh-btn" onClick={runAnalysis} disabled={loading}><RefreshCw size={15}/> بروزرسانی تحلیل</button></div>
 <section className="panel analysis-panel"><div className="analysis-toolbar"><div className="timeframe-tabs">{timeframes.map(([v,label])=><button key={v} className={tf===v?'selected':''} onClick={()=>setTf(v)}>{label}</button>)}</div><span className="data-note">منبع کندل: Biquote</span></div>
 {loading?<div className="analysis-message"><RefreshCw className="spin"/> در حال دریافت کندل و محاسبه شاخص‌ها…</div>:error?<div className="analysis-error"><b>تحلیل محاسباتی فعلاً در دسترس نیست</b><p>{error}</p></div>:analysis&&<><div className="signal-summary"><div className="signal-icon"><SignalIcon size={25}/></div><div><small>جمع‌بندی قواعد تکنیکال · {analysis.count} کندل</small><h3>{analysis.direction}</h3></div><div className="score">امتیاز همگرایی <b>{analysis.score>0?'+':''}{analysis.score}</b> از ۵</div></div><div className="indicator-grid">{[['قیمت آخرین کندل',fmt(analysis.last)],['RSI (14)',fmt(analysis.rsi)],['EMA 20',fmt(analysis.ema20)],['EMA 50',fmt(analysis.ema50)],[`EMA ${analysis.emaLongPeriod || 200}`,fmt(analysis.ema200)],['MACD',fmt(analysis.macd)],['ATR (14)',fmt(analysis.atr)],['قدرت روند ADX',fmt(analysis.adx)],['حمایت تقریبی',fmt(analysis.support)],['مقاومت تقریبی',fmt(analysis.resistance)]].map(([k,v])=><div className="indicator" key={k}><small>{k}</small><b>{v}</b></div>)}</div><div className="analysis-reasons"><b>دلایل محاسباتی</b>{analysis.reasons.map((r,i)=><p key={i}>• {r}</p>)}</div><div className="data-timestamp"><Clock3 size={14}/> زمان آخرین کندل: {new Date(analysis.updatedAt).toLocaleString('fa-IR')} · دریافت صفحه: {updated?.toLocaleTimeString('fa-IR')}</div></>}
 </section>
 <AlgorithmicReport selected={selected} tf={tf} analysis={analysis} fundamentalRisk={fundamentalRisk} onExecute={addTrade}/>
 <FundamentalPanel selected={selected} onRiskChange={setFundamentalRisk}/>
 <div className="content-grid"><section className="panel"><div className="panel-head"><div><span className="eyebrow">WATCHLIST</span><h3>واچ‌لیست من</h3></div><Star color="#e3c36a"/></div>{watchlist.map(s=>{const m=markets.find(x=>x.symbol===s);return m?<button className="watch-row" key={s} onClick={()=>{setSymbol(s);setTab('بازارها')}}><b>{m.label}</b><span>{m.name}</span><ArrowUpRight size={15}/></button>:null;})}</section>
 <section className="panel"><div className="panel-head"><div><span className="eyebrow">RISK CALCULATOR</span><h3>ماشین‌حساب حجم معامله</h3></div><ShieldCheck color="#50d6ae"/></div><div className="risk-inputs"><label>موجودی حساب ($)<input type="number" value={risk.balance} onChange={e=>setRisk({...risk,balance:e.target.value})}/></label><label>ریسک (%)<input type="number" min="0.1" max="5" step="0.1" value={risk.percent} onChange={e=>setRisk({...risk,percent:e.target.value})}/></label><label>قیمت ورود<input type="number" value={risk.entry} onChange={e=>setRisk({...risk,entry:e.target.value})} placeholder="Entry"/></label><label>حد ضرر<input type="number" value={risk.stop} onChange={e=>setRisk({...risk,stop:e.target.value})} placeholder="Stop"/></label></div><div className="risk-result"><span>مبلغ ریسک مجاز</span><b>{fmt(riskAmount)} $</b></div><div className="risk-result"><span>حجم تقریبی بر حسب واحد دارایی</span><b>{positionSize?fmt(positionSize):'—'}</b></div><small className="muted">برای فارکس، ارزش هر پیپ، ارز پایه حساب، اندازه قرارداد و مشخصات بروکر باید جداگانه لحاظ شود؛ خروجی بالا فقط نسبت ساده ریسک به فاصله قیمت است.</small></section></div>
 <div className="section-head"><div><h3>معاملات مجازی</h3><p>اطلاعات فقط در همین مرورگر ذخیره می‌شود؛ سفارش واقعی ارسال نمی‌شود.</p></div><div className="trade-actions"><button className="buy" onClick={()=>addTrade('خرید')}><ArrowUpRight size={16}/> خرید مجازی</button><button className="sell" onClick={()=>addTrade('فروش')}><ArrowDownRight size={16}/> فروش مجازی</button></div></div>
 <section className="panel trades"><div className="trade-row trade-header"><span>نماد / جهت</span><span>ورود</span><span>حد ضرر</span><span>هدف اول</span><span>هدف دوم</span><span>وضعیت</span></div>{trades.length?trades.map(t=><div className="trade-row" key={t.id}><b>{t.symbol} · {t.side}</b><span>{fmt(t.entry??t.price)}</span><span>{fmt(t.stop)}</span><span>{fmt(t.target1)}</span><span>{fmt(t.target2)}</span><span className="positive">{t.status||"مجازی"}</span></div>):<div className="empty">هنوز معامله مجازی ثبت نشده است.</div>}</section>
 <div className="market-disclaimer">این ابزار پیش‌بینی قطعی یا توصیه خریدوفروش نیست. امتیاز همگرایی، احتمال موفقیت معامله نیست. داده‌های محاسباتی از Worker بازار دریافت می‌شوند؛ نمودار و اخبار/تقویم از ویجت‌های TradingView نمایش داده می‌شوند. دسترس‌پذیری و تأخیر تابع ارائه‌دهنده است.</div>
 {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}　×</div>}<footer>FOREX INTELLIGENCE PRO <span>نسخه تحلیلی · معاملات واقعی غیرفعال</span></footer></main>
 {login&&<div className="modal-backdrop" onClick={()=>setLogin(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={signIn}><button type="button" className="close" onClick={()=>setLogin(false)}><X/></button><h2>ورود / عضویت</h2><p>ورود با Supabase؛ پس از تنظیم متغیرهای محیطی فعال می‌شود.</p><label>ایمیل<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>رمز عبور<input type="password" minLength="8" required value={password} onChange={e=>setPassword(e.target.value)}/></label><div className="auth-actions"><button className="primary" type="submit">ورود</button><button className="secondary" type="button" onClick={signUp}>ساخت حساب</button></div>{notice&&<small>{notice}</small>}</form></div>}
 </div>;
}