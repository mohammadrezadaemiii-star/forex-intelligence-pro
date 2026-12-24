import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Activity,Users,ArrowLeft,ArrowUpRight,ArrowDownRight,Bell,LayoutDashboard,LineChart,LockKeyhole,Menu,Settings,ShieldCheck,Wallet,X,Search,RefreshCw,Star,TrendingUp,TrendingDown,Minus,Clock3,CalendarDays,ArrowLeftRight,AlertTriangle,CheckCircle2,CircleDollarSign,BriefcaseBusiness,Radar,BellRing,FlaskConical,Download,BookOpen} from 'lucide-react';
import TradingViewWidget from './components/TradingViewWidget.jsx';
import AlgorithmicReport from './components/AlgorithmicReport.jsx';
import PositionRiskCalculator from './components/PositionRiskCalculator.jsx';
import EducationCenter from './components/EducationCenter.jsx';
import FundamentalPanel from './components/FundamentalPanel.jsx';
import AIAnalysisPanel from './components/AIAnalysisPanel.jsx';
import IntegratedAnalysis from './components/IntegratedAnalysis.jsx';
import SubscriptionCenter from './components/SubscriptionCenter.jsx';
import AccessAdmin from './components/AccessAdmin.jsx';
import PublicLanding from './components/PublicLanding.jsx';
import {supabase} from './lib/supabase';
import {fetchCandles,connectLiveFeed,connectCandleFeed,connectMarketBoard} from './lib/marketData';
import MarketBoard from './components/MarketBoard.jsx';
import {runBacktest} from './lib/backtest';
import {analyzeCandles} from './lib/analysis';
import {recordSignal,evaluateSignals} from './lib/signalJournal';

const TIMEFRAME_SECONDS={'5':300,'15':900,'60':3600,'240':14400,'D':86400,'W':604800,'2W':1209600};
function aggregateCandlesToHigher(candles,fromTf,toTf){
 const fromSeconds=TIMEFRAME_SECONDS[fromTf],toSeconds=TIMEFRAME_SECONDS[toTf];
 if(!Array.isArray(candles)||!fromSeconds||!toSeconds||toSeconds<=fromSeconds)return [];
 const grouped=new Map();
 for(const candle of candles){
  const time=Number(candle.time);if(!Number.isFinite(time))continue;
  const bucket=toTf==='W'?Math.floor((time+3*86400)/toSeconds)*toSeconds-3*86400:Math.floor(time/toSeconds)*toSeconds;
  const existing=grouped.get(bucket);
  if(!existing)grouped.set(bucket,{time:bucket,open:Number(candle.open),high:Number(candle.high),low:Number(candle.low),close:Number(candle.close),volume:Number(candle.volume)||0});
  else{existing.high=Math.max(existing.high,Number(candle.high));existing.low=Math.min(existing.low,Number(candle.low));existing.close=Number(candle.close);existing.volume+=Number(candle.volume)||0;}
 }
 const lastTime=Math.max(...candles.map(x=>Number(x.time)).filter(Number.isFinite));
 return [...grouped.values()].filter(x=>x.time+toSeconds<=lastTime).sort((a,b)=>a.time-b.time);
}
const OWNER_EMAIL='mohammadrezadaemiii@gmail.com';
const MARKET_AI_API=(import.meta.env.VITE_MARKET_DATA_API_BASE||'https://forex-intelligence-market-data.mohammadrezadaemiii.workers.dev').replace(/\/$/,'');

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
const nav=[['داشبورد',LayoutDashboard],['بازارها',LineChart],['تحلیل هوشمند',Activity],['راهنما و آموزش',BookOpen],['سبد معاملاتی',Wallet],['تاریخچه معاملات',ArrowLeftRight],['تقویم اقتصادی',CalendarDays],['مدیریت ریسک',ShieldCheck],['اسکنر هوشمند',Radar],['بک‌تست',FlaskConical],['هشدارها',BellRing],['اشتراک',Wallet],['مدیریت کاربران',Users]];
const TAB_FEATURES={'تحلیل هوشمند':'analysis','سبد معاملاتی':'portfolio','تاریخچه معاملات':'history','تقویم اقتصادی':'calendar','اسکنر هوشمند':'scanner','بک‌تست':'backtest','هشدارها':'alerts'};
const FREE_TABS=new Set(['داشبورد','بازارها','راهنما و آموزش','مدیریت ریسک','اشتراک']);
const ALL_FEATURES=['analysis','portfolio','history','calendar','scanner','backtest','alerts','ai_analysis'];
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:5}):'—';
const quoteCurrencyFor = market => market?.symbol?.startsWith('FX:') ? market.symbol.slice(-3) : market?.kind==='crypto' ? 'USDT' : ['gold','metal'].includes(market?.kind) ? 'USD' : 'POINTS';
const usdPerQuoteUnit = (currency, quotes) => {
 if(currency==='USD'||currency==='USDT')return 1;
 const rates={EUR:['FX:EURUSD',1],GBP:['FX:GBPUSD',1],AUD:['FX:AUDUSD',1],NZD:['FX:NZDUSD',1],JPY:['FX:USDJPY',-1],CHF:['FX:USDCHF',-1],CAD:['FX:USDCAD',-1]};
 const rule=rates[currency];if(!rule)return null;
 const price=Number(quotes?.[rule[0]]?.price);if(!(price>0))return null;
 return rule[1]===-1?1/price:price;
};

const EN_TRANSLATIONS={"داشبورد":"Dashboard","بازارها":"Markets","تحلیل هوشمند":"Smart Analysis","راهنما و آموزش":"Help & Learning","اشتراک":"Membership","سبد مجازی":"Paper Portfolio","مدیریت ریسک":"Risk Management","سبد معاملاتی":"Trading Portfolio","تاریخچه معاملات":"Trade History","تقویم اقتصادی":"Economic Calendar","همه":"All","فارکس":"Forex","فلزات":"Metals","رمزارز":"Crypto","شاخص‌ها":"Indices","طلای جهانی":"Gold","یورو / دلار":"Euro / US Dollar","پوند / دلار":"British Pound / US Dollar","دلار / ین":"US Dollar / Yen","دلار / فرانک":"US Dollar / Swiss Franc","دلار استرالیا / دلار":"Australian Dollar / US Dollar","دلار / دلار کانادا":"US Dollar / Canadian Dollar","دلار نیوزیلند / دلار":"New Zealand Dollar / US Dollar","یورو / پوند":"Euro / Pound","یورو / ین":"Euro / Yen","پوند / ین":"Pound / Yen","بیت‌کوین":"Bitcoin","اتریوم":"Ethereum","بایننس کوین":"BNB","ریپل":"XRP","کاردانو":"Cardano","دوج‌کوین":"Dogecoin","آوالانچ":"Avalanche","چین‌لینک":"Chainlink","لایت‌کوین":"Litecoin","ترون":"TRON","نقره جهانی":"Silver","شاخص اس‌اندپی ۵۰۰":"S&P 500","شاخص نزدک ۱۰۰":"NASDAQ 100","شاخص داوجونز":"Dow Jones","شاخص فوتسی ۱۰۰":"FTSE 100","شاخص دکس آلمان":"Germany DAX 40","شاخص نیکی ژاپن":"Japan Nikkei 225","تحلیل مبتنی بر داده":"DATA-DRIVEN ANALYSIS","بدون تضمین سود یا قطعیت سیگنال":"No profit or signal guarantees","ورود / عضویت":"Sign in / Register","تنظیمات اتصال":"Connection Settings","تحلیل چندبازاری؛ با داده، نه حدس":"Multi-market intelligence, driven by data","فارکس، طلا و رمزارزها را جست‌وجو کن، نمودار را بررسی کن و شاخص‌های تکنیکال را کنار هم ببین.":"Explore forex, metals and crypto. Review charts and technical indicators in one workspace.","جست‌وجو و انتخاب بازار":"Explore Markets","نماد دلخواه را جست‌وجو یا از فهرست انتخاب کن.":"Search for an instrument or choose one from the list.","نماد فهرست‌شده":"listed instruments","نمادی با این مشخصات پیدا نشد.":"No matching instruments found.","نمودار پیشرفته":"Advanced Chart","منبع نمودار TradingView":"Chart powered by TradingView","زنده":"Live","بروزرسانی دوره‌ای":"Periodic refresh","اتصال مجدد…":"Reconnecting…","بازار بسته · آخرین قیمت":"Market closed · Last price","قیمت قدیمی · با احتیاط":"Stale price · Use caution","فید زنده این نماد فعال نیست":"Live feed unavailable for this symbol","خطا در اتصال زنده":"Live connection error","در انتظار اتصال به فید زنده…":"Connecting to live feed…","تحلیل تکنیکال هوشمند":"Technical Analysis","تحلیل چندموتوره: شاخص‌های تکنیکال، سیگنال مستقل ارائه‌دهنده، ساختار قیمت و هوش مصنوعی":"Indicators calculated from market candles; no AI API or guaranteed signals","بروزرسانی تحلیل":"Refresh Analysis","منبع کندل: Twelve Data":"Candle source: Twelve Data","منبع کندل: Binance Spot":"Candle source: Binance Spot","در حال دریافت کندل و محاسبه شاخص‌ها…":"Fetching candles and calculating indicators…","تحلیل محاسباتی فعلاً در دسترس نیست":"Quantitative analysis unavailable","جمع‌بندی قواعد تکنیکال":"Rule-based technical summary","امتیاز همگرایی":"Confluence score","قیمت آخرین کندل":"Last candle price","قدرت روند ADX":"Trend strength (ADX)","حمایت تقریبی":"Estimated support","مقاومت تقریبی":"Estimated resistance","دلایل محاسباتی":"Calculation rationale","زمان آخرین کندل:":"Last candle:","واچ‌لیست من":"My Watchlist","ماشین‌حساب حجم معامله":"Position Size Calculator","موجودی حساب ($)":"Account balance ($)","ریسک (%)":"Risk (%)","قیمت ورود":"Entry price","حد ضرر":"Stop loss","مبلغ ریسک مجاز":"Risk amount","حجم تقریبی بر حسب واحد دارایی":"Estimated position size (units)","معاملات مجازی":"Paper Trades","معاملات باز":"Open trades","در انتظار ورود":"Pending entry","در حال اجرا":"Running","سرمایه آزمایشی":"Paper equity","ریسک باز":"Open risk","کل برنامه‌ها":"Total plans","سیگنال فعلی":"Current signal","هشدار هوشمند":"Smart alert","روند بازار":"Market trend","نمای کلی بازار":"Market overview","ورود به بازارها":"Explore markets","مشاهده تحلیل":"View analysis","بدون موقعیت باز":"No active positions","بستن آزمایشی":"Close paper trade","فعال":"Active","منقضی":"Expired","حد ضرر فعال شد":"Stop loss hit","هدف دوم محقق شد":"Target 2 reached","هدف اول لمس شد":"Target 1 touched","سبد خالی است":"Your portfolio is empty","آخرین قیمت":"Last price","به‌روزرسانی خودکار":"Automatic paper monitoring","فقط شبیه‌سازی؛ بدون سفارش واقعی":"Simulation only; no live orders","اطلاعات فقط در همین مرورگر ذخیره می‌شود؛ سفارش واقعی ارسال نمی‌شود.":"Data is stored in this browser only. No live orders are sent.","ثبت سفارش فقط از برنامه محاسباتی بالا انجام می‌شود.":"Trades can only be added from the strategy panel above.","نماد / جهت":"Symbol / Side","ورود":"Entry","هدف اول":"Target 1","هدف دوم":"Target 2","وضعیت":"Status","هنوز معامله مجازی ثبت نشده است.":"No paper trades yet.","{tx('این ابزار پیش‌بینی قطعی یا توصیه خریدوفروش نیست. امتیاز همگرایی، احتمال موفقیت معامله نیست. داده‌های محاسباتی از Worker بازار دریافت می‌شوند؛ نمودار و اخبار/تقویم از ویجت‌های TradingView نمایش داده می‌شوند. دسترس‌پذیری و تأخیر تابع ارائه‌دهنده است.','This tool is not a guaranteed prediction or investment recommendation. Confluence score is not a probability of success. Market data, chart, news and calendar availability and latency depend on their providers.')}":"This tool is not a guaranteed prediction or investment recommendation. Confluence score is not a probability of success. Data availability and latency depend on providers.","نسخه تحلیلی · معاملات واقعی غیرفعال":"Analytics build · Live trading disabled","اطلاعیه جدیدی وجود ندارد.":"No new notifications.","ورود موفق بود.":"Signed in successfully.","ساخت حساب":"Create account","ایمیل":"Email","رمز عبور":"Password","حساب ساخته شد؛ ایمیل را بررسی کنید.":"Account created; check your email."};


Object.assign(EN_TRANSLATIONS,{
"نمای کلی بازار":"Market overview","خلاصه‌ای از وضعیت بازار، سیگنال فعلی و سبد معاملاتی آزمایشی شما.":"A snapshot of market conditions, current signals and your paper portfolio.",
"آخرین داده دریافت‌شده":"Latest received data","تایم‌فریم":"Timeframe","در انتظار تحلیل":"Waiting for analysis","در انتظار دریافت داده معتبر بازار…":"Waiting for valid market data…",
"وضعیت بازار، سرمایه، سود و زیان، تعداد معاملات باز و هشدارهای مهم.":"Market status, equity, P&L, open trades and important alerts.",
"هشدار هوشمند":"Smart alert","روند بازار":"Market trend","معاملات باز":"Open trades","در انتظار ورود":"Pending entry","در حال اجرا":"Running","کل برنامه‌ها":"Total plans","سرمایه آزمایشی":"Paper equity","ریسک باز":"Open risk","فاصله قیمت تا حد ضرر":"Price distance to stop",
"موقعیت‌ها و سفارش‌های شرطی":"Positions & conditional orders","ثبت":"Created","بستن آزمایشی":"Close paper trade","سبد خالی است":"Your portfolio is empty","برای ساخت برنامه، به بخش تحلیل هوشمند برو.":"Create a plan from Smart Analysis.",
"پایش خودکار فقط برای نماد انتخاب‌شده و در زمان دریافت فید قیمت انجام می‌شود. در نسخه فعلی هیچ سفارش واقعی به بروکر ارسال نمی‌شود و نتایج شبیه‌سازی ممکن است با اجرای واقعی متفاوت باشد.":"Automatic monitoring currently runs only for the selected symbol while its price feed is active. No live broker orders are sent; simulated results may differ from live execution.",
"فیلتر ریسک بنیادی فعال است؛ تا روشن‌شدن وضعیت خبر، ورود نکن.":"Fundamental risk filter is active. Do not enter until the event risk is clear.",
"آخرین قیمت":"Last price","ورود به بازارها":"Explore markets","مشاهده تحلیل":"View analysis","واچ‌لیست من":"My watchlist",
"در انتظار ورود":"Pending entry","هدف اول لمس شد":"Target 1 touched","حد ضرر فعال شد":"Stop loss hit","هدف دوم محقق شد":"Target 2 reached","منقضی":"Expired","بسته‌شده دستی":"Manually closed",
"سیگنال فعلی":"Current signal","نمای کلی بازار":"Market overview","تحلیل مبتنی بر داده":"Data-driven analysis","بدون تضمین سود یا قطعیت سیگنال":"No profit or signal guarantees",
"فقط شبیه‌سازی؛ بدون سفارش واقعی":"Simulation only; no live orders","به‌روزرسانی خودکار":"Automatic monitoring","موجودی مبنا":"Reference balance","برنامه شرطی":"Conditional plans","معاملات باز":"Open positions","تقویم اقتصادی":"Economic calendar","تاریخچه معاملات":"Trade history","سبد معاملاتی":"Trading portfolio"
});



Object.assign(EN_TRANSLATIONS,{"اسکنر هوشمند":"Market Scanner","بک‌تست":"Backtest","هشدارها":"Alerts","شروع اسکن بازارها":"Scan all markets","در حال اسکن بازارها…":"Scanning markets…","نتیجه اسکن":"Scan results","نماد":"Instrument","روند":"Trend","موقعیت در کانال":"Channel position","ساختار قیمت":"Price structure","نزدیک سقف کانال":"Near channel top","نزدیک کف کانال":"Near channel bottom","میانه کانال":"Middle of channel","بدون نتیجه":"No results","اجرای بک‌تست":"Run backtest","بازده کل":"Total return","سود خالص":"Net profit","نرخ برد":"Win rate","تعداد معاملات":"Trades","حداکثر افت سرمایه":"Max drawdown","ضریب سود":"Profit factor","میانگین هر معامله":"Average trade","سرمایه اولیه":"Initial balance","دوره داده":"Data period","فرضیات بک‌تست":"Backtest assumptions","ریسک هر معامله":"Risk per trade","فعال‌سازی اعلان موبایل":"Enable mobile alerts","اعلان‌ها فعال هستند":"Alerts enabled","اعلان مرورگر":"Browser notifications","سقف ضرر روزانه (%)":"Daily loss limit (%)","سقف ریسک باز (%)":"Max open risk (%)","حداکثر موقعیت هم‌زمان":"Maximum concurrent positions","ذخیره تنظیمات ریسک":"Save risk settings","موقعیت باز":"Open position","سود و زیان شناور":"Unrealized P&L","سود و زیان تحقق‌یافته":"Realized P&L","بستن آزمایشی":"Close paper position","هدف اول لمس شد":"Target 1 touched","اطلاعیه":"Notification","حدضرر":"Stop loss","فقط شبیه‌سازی؛ بدون اتصال بروکر":"Simulation only; no broker connection","تحلیل ترکیبی":"Combined market view","کانال رگرسیونی":"Regression channel","کانال صعودی":"Ascending channel","کانال نزولی":"Descending channel","کانال خنثی":"Flat channel","فیبوناچی":"Fibonacci levels","سطوح فیبوناچی":"Fibonacci retracements","مقاومت":"Resistance","حمایت":"Support","نزدیک ناحیه":"Near zone","اطمینان":"Confidence","کیفیت داده":"Data quality"});

Object.assign(EN_TRANSLATIONS,{"آموزش":"Education","ارزیابی عملکرد سیگنال‌ها":"Signal performance","سیگنال ثبت‌شده":"Recorded signals","سیگنال‌های ارزیابی‌شده":"Evaluated signals","موفقیت تا هدف دوم":"Target 2 win rate","حد ضرر / سربه‌سر":"Stop loss / breakeven","در انتظار نتیجه":"Awaiting outcome","فقط سیگنال‌های خرید و فروش محاسباتی ثبت می‌شوند. ارزیابی با کندل‌های بعدی انجام می‌شود؛ اگر حدضرر و هدف در یک کندل لمس شوند، برای جلوگیری از خوش‌بینی حدضرر مقدم فرض می‌شود. نتایج محلی همین مرورگر هستند و نرخ برد، تضمین عملکرد آینده نیست.":"Only actionable buy/sell signals are recorded. Outcomes are evaluated against subsequent candles; if stop and target are both touched in one candle, stop is assumed first. Results are stored in this browser and do not guarantee future performance.","در انتظار ورود":"Pending entry","ورود فعال شد":"Entry triggered","هدف اول؛ سربه‌سر":"Target 1; breakeven stop","هدف دوم · موفق":"Target 2 · Win","حد ضرر · ناموفق":"Stop loss · Loss","سربه‌سر پس از هدف اول":"Breakeven after partial target","منقضی":"Expired","هنوز سیگنال قابل ارزیابی ثبت نشده است.":"No evaluable signals recorded yet."});

Object.assign(EN_TRANSLATIONS,{
 "فعلاً صبر":"Wait for confirmation",
 "حساب کاربری":"Account",
 "شرایط خرید مشروط در حال شکل‌گیری است؛ ورود فقط پس از فعال‌شدن شرط و بررسی ریسک.":"A conditional buy setup is forming. Enter only after the trigger activates and risk is checked.",
 "شرایط فروش مشروط در حال شکل‌گیری است؛ ورود فقط پس از فعال‌شدن شرط و بررسی ریسک.":"A conditional sell setup is forming. Enter only after the trigger activates and risk is checked.",
 "فعلاً سیگنال ورود کامل نیست؛ از معامله عجولانه خودداری کن.":"The entry signal is incomplete. Avoid rushing into a trade.",
 "نماد موردنظر را انتخاب کن تا نمودار و تحلیل همان بازار نمایش داده شود.":"Choose an instrument to view its chart and analysis.",
 "نمادی پیدا نشد.":"No instruments found.",
 "محاسبه شاخص‌ها از روی کندل‌های بازار؛ بدون API هوش مصنوعی و بدون سیگنال تضمینی":"Indicators are calculated from market candles; no AI API or guaranteed signals.",
 "نمودار زنده بازار":"Live market chart",
 "کندل":"Candle",
 "از ۵":"of 5",
 "دریافت صفحه:":"Loading page:",
 "پایش مستقل تمام نمادهای فعال؛ ورود، حد ضرر، اهداف، اندازه موقعیت و سود و زیان آزمایشی.":"Monitor active instruments, entries, stop-losses, targets, position size and simulated P/L.",
 "حساب آزمایشی":"Demo account",
 "پایش رویدادمحور قیمت از فید بازار":"Event-driven price monitoring from market feeds",
 "ریسک اولیه":"Initial risk",
 "قیمت نمادهای دارای موقعیت فعال از جریان داده بازار دریافت می‌شود؛ در صورت قطع فید، وضعیت اتصال ممکن است تغییر کند. اگر تب یا مرورگر بسته باشد پایش و اعلان تضمین‌شده نیست؛ هیچ سفارش واقعی به بروکر ارسال نمی‌شود.":"Prices for active positions come from market feeds. Connection status can change if a feed disconnects. Monitoring and notifications are not guaranteed when the tab or browser is closed. No live broker orders are sent.",
 "تمام برنامه‌ها، نتایج حد ضرر و اهداف و معاملات بسته‌شده آزمایشی.":"All plans, stop/target outcomes and closed simulated trades.",
 "نتیجه":"Result",
 "ارزش اسمی تقریبی موقعیت":"Approximate position notional",
 "محاسبه واحدی بر اساس فاصله قیمت ورود تا حد ضرر است؛ برای فارکس و CFD، ارزش پیپ، ارز پایه حساب، اندازه قرارداد، لوریج و مشخصات بروکر باید جداگانه لحاظ شود.":"This is a unit-based calculation using entry-to-stop distance. For Forex and CFDs, pip value, account base currency, contract size, leverage and broker specifications must be accounted for separately.",
 "حدود ایمنی حساب آزمایشی":"Demo account safety limits",
 "ریسک برنامه‌های فعال":"Risk in active plans",
 "سقف تعداد موقعیت":"Maximum open positions",
 "سقف تعداد موقعیت و ریسک اولیه در ثبت برنامه آزمایشی کنترل می‌شود. سقف ضرر روزانه در این نسخه هشدار/تنظیم حفاظتی است و هنوز قفل سمت سرور یا بروکر ندارد.":"Position count and initial risk are checked when a demo plan is created. The daily-loss limit is currently a warning/protective setting, not a server-side or broker-enforced lock.",
 "اسکنر هوشمند بازار":"Smart market scanner",
 "بررسی چندبازاری با روند، ADX، ساختار قیمت و تأیید تایم‌فریم بالاتر؛ اسکن مرحله‌ای برای رعایت سقف منبع داده.":"Multi-market screening using trend, ADX, price structure and higher-timeframe confirmation. Scanning is batched to respect provider limits.",
 "سناریوی صعودی":"Bullish scenario",
 "سناریوی نزولی":"Bearish scenario",
 "ریسک نوسان":"Volatility risk",
 "ابطال سناریو":"Scenario invalidation",
 "چه چیزی را زیر نظر بگیریم":"What to watch",
 "فرصت‌های تأییدشده":"Qualified opportunities",
 "در انتظار / حذف‌شده":"Pending / rejected",
 "نمادهای بررسی‌شده":"Instruments scanned",
 "فرصت قابل بررسی":"Reviewable opportunity",
 "کیفیت همگرایی":"Confluence quality",
 "تأیید تایم‌فریم بالاتر":"Higher-timeframe confirmation",
 "پیشنهاد":"Suggestion",
 "تازگی داده":"Data freshness",
 "تازه":"Fresh",
 "قدیمی":"Stale",
 "برای شروع، اسکن بازارها را بزن.":"Run the market scanner to get started.",
 "با فعال‌سازی معامله‌گر هوشمند، اسکنر به‌صورت مرحله‌ای تمام نمادهای دارای فید معتبر فارکس و رمزارز را بررسی می‌کند و در هر نوبت بهترین فرصت واجد شرایط را تا سقف ۶ موقعیت فعال در سبد آزمایشی ثبت می‌کند. نمادهای فاقد تاریخچه یا داده تازه وارد معامله نمی‌شوند؛ سرعت تکمیل اسکن به محدودیت منبع داده بستگی دارد.":"Scanning is manual to avoid unnecessary provider requests. Instruments without a working feed or sufficient history are excluded.",
 "بک‌تست استراتژی روی داده تاریخی":"Strategy backtest on historical data",
 "ارزیابی قواعد ورود و خروج روی کندل‌های دریافت‌شده، با کارمزد تقریبی مبتنی بر ATR و فرض اجرای محافظه‌کارانه.":"Evaluate entry and exit rules on retrieved candles, using an ATR-based estimated cost and conservative execution assumptions.",
 "دریافت تاریخچه بازار…":"Loading market history…",
 "در حال دریافت داده…":"Loading data…",
 "موجودی نهایی":"Final balance",
 "معاملات اخیر":"Recent trades",
 "این بک‌تست از همان قواعد تحلیل چندتایم‌فریمی نسخه فعلی استفاده می‌کند و روی تاریخچه محدود فید فعلی اجرا می‌شود؛ اسپرد و لغزش با تقریب ATR مدل شده‌اند و سوآپ، کمیسیون دقیق بروکر و اجرای لحظه‌ای در آن نیست. فرض شده اگر حد ضرر و هدف در یک کندل لمس شوند، حد ضرر زودتر اجرا شده است. نتایج تضمین‌کننده عملکرد آینده نیستند.":"This backtest uses the current multi-timeframe rules and limited provider history. Spread and slippage are approximated with ATR; swaps, exact broker commissions and live execution are not modeled. If stop and target are both touched in one candle, the stop is assumed to execute first. Results do not guarantee future performance.",
 "اعلان‌های معاملاتی":"Trading notifications",
 "اعلان هنگام فعال‌شدن برنامه ورود، رسیدن به هدف اول، حد ضرر یا بسته‌شدن موقعیت آزمایشی.":"Notify when an entry plan triggers, target 1 or stop-loss is reached, or a simulated position closes.",
 "وضعیت اعلان مرورگر":"Browser notification status",
 "غیرفعال":"Disabled",
 "در اندروید، اعلان وب به اجازه مرورگر نیاز دارد. صفحه باید باز یا در پس‌زمینه فعال بماند؛ برای اعلان قابل‌اعتماد هنگام بسته‌بودن کامل سایت، سرویس Push و Worker سمت سرور لازم است که هنوز پیکربندی نشده است.":"On Android, web notifications require browser permission. The page must remain open or active in the background. Reliable notifications after the site is fully closed require a server-side Push service and Worker, which are not configured yet.",
 "برای همگام‌سازی سوابق در فضای ابری، با حساب خود وارد شو یا حساب جدید بساز.":"Sign in or create an account to sync your history to the cloud."
});

export default function App(){
 const [language,setLanguage]=useState(()=>localStorage.getItem('fip-language-v3')||'fa');
 const tx=(value)=>{if(language==='fa')return value;const s=String(value);const m=s.match(/^(\\s*)([\\s\\S]*?)(\\s*)$/);return (m?.[1]||'')+(EN_TRANSLATIONS[m?.[2]||s]||(m?.[2]||s))+(m?.[3]||'');};
 const [mobileNavOpen,setMobileNavOpen]=useState(false);
 const [installPrompt,setInstallPrompt]=useState(null),[appInstalled,setAppInstalled]=useState(false);
 useEffect(()=>{const standalone=window.matchMedia?.('(display-mode: standalone)').matches||window.navigator.standalone===true;setAppInstalled(Boolean(standalone));const capture=e=>{e.preventDefault();setInstallPrompt(e);};const installed=()=>{setAppInstalled(true);setInstallPrompt(null);};window.addEventListener('beforeinstallprompt',capture);window.addEventListener('appinstalled',installed);return()=>{window.removeEventListener('beforeinstallprompt',capture);window.removeEventListener('appinstalled',installed);};},[]);
 async function installApp(){if(!installPrompt){setNotice(tx('برای نصب، منوی سه‌نقطه Chrome را باز کن و «Install app» یا «Add to Home screen» را بزن.','Open Chrome menu and choose Install app or Add to Home screen.'));return;}await installPrompt.prompt();const choice=await installPrompt.userChoice;setInstallPrompt(null);if(choice?.outcome==='accepted')setAppInstalled(true);}
 const [tab,setTab]=useState('داشبورد'),[symbol,setSymbol]=useState('OANDA:XAUUSD'),[query,setQuery]=useState(''),[category,setCategory]=useState('همه'),[tf,setTf]=useState('60');
 const [analysisMarketSearch,setAnalysisMarketSearch]=useState('');
 const [analysisMarketOpen,setAnalysisMarketOpen]=useState(false);
  const chooseAnalysisMarket=(code)=>{setSymbol(code);setAnalysisMarketOpen(false);setAnalysisMarketSearch('');};

 const suppressTabHistory=useRef(false);
 useEffect(()=>{
  const state={fipTab:'داشبورد'};
  window.history.replaceState(state,'',window.location.href);
  window.history.pushState(state,'',window.location.href);
  const onPopState=(event)=>{
   const next=event.state?.fipTab;
   if(typeof next==='string'&&nav.some(([label])=>label===next)){
    if(next===tabRef.current){window.history.pushState({fipTab:next},'',window.location.href);return;}
    suppressTabHistory.current=true;
    setTab(next);
   }else{
    window.history.pushState({fipTab:tabRef.current},'',window.location.href);
   }
  };
  window.addEventListener('popstate',onPopState);
  return()=>window.removeEventListener('popstate',onPopState);
 },[]);
 const tabRef=useRef(tab);
 useEffect(()=>{
  if(tabRef.current!==tab){
   tabRef.current=tab;
   window.scrollTo(0,0);
   if(suppressTabHistory.current){suppressTabHistory.current=false;return;}
   window.history.pushState({fipTab:tab},'',window.location.href);
  }
 },[tab]);
 const goBack=()=>{if(tab!=='داشبورد')window.history.back();else setNotice(tx('در صفحه اصلی برنامه هستی.','You are already on the home screen.'));};

 const [analysis,setAnalysis]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[updated,setUpdated]=useState(null),[backtestCandles,setBacktestCandles]=useState([]),[backtestHigherCandles,setBacktestHigherCandles]=useState([]),[backtestResult,setBacktestResult]=useState(null),[backtestLoading,setBacktestLoading]=useState(false),[scannerResults,setScannerResults]=useState([]),[scannerLoading,setScannerLoading]=useState(false),[scannerError,setScannerError]=useState(''),[alertsEnabled,setAlertsEnabled]=useState(()=>localStorage.getItem('fip-alerts-enabled')==='true'),[riskLimits,setRiskLimits]=useState(()=>{try{const saved=JSON.parse(localStorage.getItem('fip-risk-limits')||'null');return saved&&typeof saved==='object'?{maxDailyLoss:3,maxOpenRisk:3,maxPositions:6,...saved,maxPositions:Number(saved.maxPositions)===5?6:Number(saved.maxPositions)||6}:{maxDailyLoss:3,maxOpenRisk:3,maxPositions:6}}catch{return {maxDailyLoss:3,maxOpenRisk:3,maxPositions:6}}});
 const [scannerAiReport,setScannerAiReport]=useState(null),[scannerAiLoading,setScannerAiLoading]=useState(false),[scannerAiError,setScannerAiError]=useState('');
 const [scannerOffset,setScannerOffset]=useState(0);
 const [scannerDiagnostics,setScannerDiagnostics]=useState([]);
 const [scannerAutoEnabled,setScannerAutoEnabled]=useState(()=>localStorage.getItem('fip-smart-paper-enabled')==='true');
 const [backtestDataLoading,setBacktestDataLoading]=useState(false);
 const [liveQuote,setLiveQuote]=useState(null),[liveStatus,setLiveStatus]=useState('connecting');
 const [boardQuotes,setBoardQuotes]=useState({});
 const [paperLivePrices,setPaperLivePrices]=useState({});
 const [boardStatuses,setBoardStatuses]=useState({});
 const [marketServiceHealth,setMarketServiceHealth]=useState({loading:true,ok:false,configured:false,aiConfigured:false,provider:'—',error:''});
 const [fundamentalRisk,setFundamentalRisk]=useState({loading:true,blocked:true,reason:'در حال بررسی رویدادهای اقتصادی…'});
 const [fundamentalContext,setFundamentalContext]=useState({events:[],news:[]});
 const analysisRequest=useRef(0);
 const [trades,setTrades]=useState(()=>{try{return JSON.parse(localStorage.getItem('fip-paper-trades')||'[]')}catch{return[]}});
 const [signalHistory,setSignalHistory]=useState(()=>{try{return JSON.parse(localStorage.getItem('fip-signal-history')||'[]')}catch{return[]}});
 const [watchlist,setWatchlist]=useState(()=>{try{return JSON.parse(localStorage.getItem('fip-watchlist')||'["OANDA:XAUUSD","BINANCE:BTCUSDT","FX:EURUSD"]')}catch{return[]}});
 const [risk,setRisk]=useState({balance:'10000',percent:'1',entry:'',stop:''});
 const [orderAmount,setOrderAmount]=useState('1000');
 const [login,setLogin]=useState(false),[authMode,setAuthMode]=useState('signup'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[displayName,setDisplayName]=useState(''),[termsAccepted,setTermsAccepted]=useState(false),[notice,setNotice]=useState('');
 const [authUser,setAuthUser]=useState(null),[syncReady,setSyncReady]=useState(false),[authLoading,setAuthLoading]=useState(true);
 const [mt5Snapshot,setMt5Snapshot]=useState(null),[mt5BridgeStatus,setMt5BridgeStatus]=useState('loading'),[mt5BridgeError,setMt5BridgeError]=useState('');
 const [featureGrants,setFeatureGrants]=useState([]),[featureAccessLoading,setFeatureAccessLoading]=useState(true);
 const [remoteCrypto,setRemoteCrypto]=useState([]);
 const [cryptoCatalogLoaded,setCryptoCatalogLoaded]=useState(false);
 const [cryptoCatalogLoading,setCryptoCatalogLoading]=useState(false);
 const cryptoCatalogRequest=useRef(false);
 const allMarkets=useMemo(()=>[...markets,...remoteCrypto],[remoteCrypto]);
 const scannerMarkets=useMemo(()=>allMarkets.filter(m=>!m.symbol.startsWith('INDEX:')),[allMarkets]);
 const excludedScannerMarkets=useMemo(()=>allMarkets.filter(m=>m.symbol.startsWith('INDEX:')),[allMarkets]);
 const marketFeedSymbols=useMemo(()=>new Set(['OANDA:XAUUSD','OANDA:XAGUSD','FX:EURUSD','FX:GBPUSD','FX:USDJPY','FX:USDCHF','FX:AUDUSD','FX:USDCAD','FX:NZDUSD','BINANCE:BTCUSDT','BINANCE:ETHUSDT',...watchlist,symbol]),[watchlist,symbol]);
 const marketFeedMarkets=useMemo(()=>allMarkets.filter(m=>marketFeedSymbols.has(m.symbol)).slice(0,32),[allMarkets,marketFeedSymbols]);
 const analysisMarketResults=useMemo(()=>allMarkets.filter(m=>[m.label,m.name,m.symbol].join(' ').toLowerCase().includes(analysisMarketSearch.trim().toLowerCase())).slice(0,30),[allMarkets,analysisMarketSearch]);
 const selected=allMarkets.find(m=>m.symbol===symbol)||markets[0];
 useEffect(()=>{setScannerOffset(0);setScannerResults([]);setScannerAiReport(null);},[tf]);
 useEffect(()=>{
  if(tab!=='بک‌تست')return;
  let cancelled=false;
  const higherTf=({'5':'15','15':'60','60':'240','240':'D','D':'W','W':'2W'})[tf]||null;
  setBacktestDataLoading(true);setBacktestResult(null);setBacktestCandles([]);setBacktestHigherCandles([]);
  fetchCandles(symbol,tf,tf==='W'?1000:500).then(base=>{
   if(cancelled)return;
   const nowSeconds=Math.floor(Date.now()/1000);
   const closed=(Array.isArray(base)?base:[]).filter(row=>Number(row.time)+(TIMEFRAME_SECONDS[tf]||0)<=nowSeconds);
   const higher=higherTf?aggregateCandlesToHigher(closed,tf,higherTf):[];
   setBacktestCandles(closed);setBacktestHigherCandles(higher);
   if(closed.length<120)setNotice(tx('داده تاریخی بسته‌شده کافی برای این نماد و تایم‌فریم دریافت نشد.','Not enough closed historical data was returned for this symbol and timeframe.'));
   else if(higher.length<60)setNotice(tx('تاریخچه تایم‌فریم بالاتر کافی نیست؛ برای جلوگیری از نتیجه گمراه‌کننده بک‌تست اجرا نمی‌شود.','Higher-timeframe history is insufficient; backtest is blocked to avoid misleading results.'));
  }).catch(error=>{if(!cancelled)setNotice(error?.message||tx('دریافت داده بک‌تست ناموفق بود.','Failed to load backtest history.'));})
  .finally(()=>{if(!cancelled)setBacktestDataLoading(false);});
  return()=>{cancelled=true;};
 },[tab,symbol,tf]);
 useEffect(()=>{
  const searchText=(query||analysisMarketSearch).trim();
  const term=searchText.toUpperCase().replace(/[^A-Z0-9]/g,'');
  const shouldLoadAll=category==='رمزارز';
  const shouldLoadForAnalysis=analysisMarketOpen&&term.length>=2;
  if((!shouldLoadAll&&!shouldLoadForAnalysis)||cryptoCatalogLoaded||cryptoCatalogRequest.current)return;
  cryptoCatalogRequest.current=true;
  setCryptoCatalogLoading(true);
  const catalogUrls=['https://data-api.binance.vision/api/v3/exchangeInfo?permissions=SPOT','https://api.binance.com/api/v3/exchangeInfo?permissions=SPOT'];
  (async()=>{
   let payload=null,lastError=null;
   for(const url of catalogUrls){
    try{const response=await fetch(url,{headers:{Accept:'application/json'},cache:'force-cache'});if(!response.ok)throw new Error('HTTP '+response.status);payload=await response.json();if(Array.isArray(payload?.symbols))break;payload=null;}
    catch(error){lastError=error;}
   }
   if(!Array.isArray(payload?.symbols))throw lastError||new Error('Crypto catalog unavailable');
   const existing=new Set(markets.map(item=>item.symbol));
   const list=payload.symbols
    .filter(item=>item.status==='TRADING'&&item.quoteAsset==='USDT'&&item.isSpotTradingAllowed!==false&&!existing.has('BINANCE:'+item.symbol))
    .map(item=>({symbol:'BINANCE:'+item.symbol,label:item.baseAsset+'/USDT',name:item.baseAsset,category:'رمزارز',kind:'crypto'}));
   setRemoteCrypto(list);
   setCryptoCatalogLoaded(true);
  })()
   .catch(error=>{console.warn('Crypto catalog load failed',error);setNotice(language==='fa'?'فهرست کامل رمزارزها فعلاً دریافت نشد؛ دوباره تلاش کن.':'The full crypto catalog is temporarily unavailable; try again.');})
   .finally(()=>{cryptoCatalogRequest.current=false;setCryptoCatalogLoading(false);});
 },[query,category,analysisMarketSearch,analysisMarketOpen,cryptoCatalogLoaded,language]);
 Object.assign(EN_TRANSLATIONS,{
 "ارزش کل سبد":"Total portfolio value","موجودی مبنا + سود و زیان":"Starting balance + P&L",
 "سود و زیان شناور":"Unrealized P&L","به‌روزرسانی با قیمت زنده":"Updated from live prices",
 "سود و زیان تحقق‌یافته":"Realized P&L","معاملات بسته‌شده":"Closed trades",
 "سود و زیان تحقق‌یافته امروز":"Today's realized P&L","بر اساس زمان بسته‌شدن":"Based on close time",
 "سفارش‌های شرطی":"Conditional orders"
});
 const isFa=language==='fa';
 const marketName=m=>language==='fa'?m.name:(EN_TRANSLATIONS[m.name]||m.name);
 const tabText=tx(tab);
 const visible=useMemo(()=>allMarkets.filter(m=>(category==='همه'||m.category===category)&&[m.label,m.name,m.symbol].join(' ').toLowerCase().includes(query.toLowerCase())),[allMarkets,query,category]);
 const portfolioStats=useMemo(()=>{
  const realizedTrades=trades.filter(t=>t.statusCode==='closed'&&t.pnl!=null&&Number.isFinite(Number(t.pnl)));
  const realized=realizedTrades.reduce((sum,t)=>sum+Number(t.pnl),0);
  const today=new Date().toDateString();
  const realizedToday=realizedTrades.filter(t=>t.closedAt&&new Date(t.closedAt).toDateString()===today).reduce((sum,t)=>sum+Number(t.pnl),0);
  const floating=trades.filter(t=>t.statusCode==='open').reduce((sum,t)=>{
   const mark=Number(paperLivePrices[t.symbol]??t.lastPrice);
   const factor=Number(t.quoteToUsdAtEntry);
   const units=Number(t.units);
   if(!(mark>0)||!(Number(t.entry)>0)||!(units>0)||t.quoteToUsdAtEntry==null||!(factor>0))return sum;
   return sum+(t.sideCode==='buy'?mark-Number(t.entry):Number(t.entry)-mark)*units*factor;
  },0);
  return {realized,realizedToday,floating,equity:(Number(risk.balance)||10000)+realized+floating,
   pending:trades.filter(t=>t.statusCode==='pending').length,open:trades.filter(t=>t.statusCode==='open').length};
 },[trades,paperLivePrices,risk.balance]);
 const riskAmount=Number(risk.balance)*Number(risk.percent)/100;
 const positionSize=Number(risk.entry)>0&&Number(risk.stop)>0&&Number(risk.entry)!==Number(risk.stop)?riskAmount/Math.abs(Number(risk.entry)-Number(risk.stop)):null;
 useEffect(()=>{localStorage.setItem('fip-language-v3',language);document.documentElement.lang=language;document.documentElement.dir=isFa?'rtl':'ltr';},[language,isFa]);
 useEffect(()=>{if(authUser&&syncReady)localStorage.setItem('fip-paper-trades:'+authUser.id,JSON.stringify(trades));},[trades,authUser?.id,syncReady]);
 useEffect(()=>{if(authUser&&syncReady)localStorage.setItem('fip-signal-history:'+authUser.id,JSON.stringify(signalHistory));},[signalHistory,authUser?.id,syncReady]);
 useEffect(()=>{
  if(!supabase)return;
  let active=true;
  supabase.auth.getSession().then(({data})=>{if(active){setAuthUser(data.session?.user||null);setAuthLoading(false);}}).catch(()=>{if(active)setAuthLoading(false);});
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{setAuthUser(session?.user||null);setAuthLoading(false);setSyncReady(false);});
  return()=>{active=false;subscription.unsubscribe();};
 },[]);
 useEffect(()=>{
  if(!supabase||authUser?.id!=='a53c24d3-1759-4de6-816d-8eef6e04b141'){
   setMt5Snapshot(null);setMt5BridgeStatus('unavailable');return;
  }
  let cancelled=false,busy=false;
  const refreshMt5=async()=>{
   if(cancelled||busy)return;busy=true;
   try{
    const {data:result,error}=await supabase.functions.invoke('mt5-readonly-bridge',{method:'GET'});
    if(error)throw error;
    if(!result?.ok||!result.snapshot)throw new Error(result?.error||'دریافت اطلاعات حساب ناموفق بود.');
    if(!cancelled){setMt5Snapshot(result.snapshot);setMt5BridgeStatus('connected');setMt5BridgeError('');}
   }catch(error){if(!cancelled){setMt5BridgeStatus('error');setMt5BridgeError(error?.message||'خطای دریافت اطلاعات حساب');}}
   finally{busy=false;}
  };
  refreshMt5();
  const timer=setInterval(refreshMt5,10000);
  return()=>{cancelled=true;clearInterval(timer);};
 },[authUser?.id]);
 useEffect(()=>{
  let active=true;
  if(!authUser){setFeatureGrants([]);setFeatureAccessLoading(false);return;}
  setFeatureAccessLoading(true);
  if(authUser.email?.trim().toLowerCase()===OWNER_EMAIL){setFeatureGrants(ALL_FEATURES);setFeatureAccessLoading(false);return;}
  supabase.from('user_feature_access').select('feature_code').eq('user_id',authUser.id).eq('enabled',true)
   .then(({data,error})=>{if(!active)return;setFeatureGrants(error?[]:(data||[]).map(row=>row.feature_code));setFeatureAccessLoading(false);});
  return()=>{active=false;};
 },[authUser?.id,authUser?.email]);
 useEffect(()=>{
  if(!supabase||!authUser){setSyncReady(false);return;}
  let cancelled=false,initialLoaded=false,refreshing=false;
  const legacyOwner=authUser.email?.trim().toLowerCase()==='mohammadrezadaemiii@gmail.com';
  const readLocal=(key,legacyKey)=>{try{const scoped=localStorage.getItem(key+authUser.id);if(scoped!==null)return JSON.parse(scoped);return legacyOwner?JSON.parse(localStorage.getItem(legacyKey)||'[]'):[]}catch{return[]}};
  const mergeByKey=(remote,local,keyOf,limit)=>{
   const map=new Map();
   for(const item of local||[])map.set(String(keyOf(item)),item);
   // Server state wins when the background scanner updates a trade.
   for(const item of remote||[])map.set(String(keyOf(item)),item);
   return [...map.values()].sort((a,b)=>new Date(b.time||b.opened_at||0)-new Date(a.time||a.opened_at||0)).slice(0,limit);
  };
  const refresh=async()=>{
   if(cancelled||refreshing)return;
   refreshing=true;
   try{
    const [signalsResult,tradesResult]=await Promise.all([
     supabase.from('signal_journal').select('signal_key,payload').eq('user_id',authUser.id).order('created_at',{ascending:false}).limit(500),
     supabase.from('paper_trades').select('trade_key,status,pnl,opened_at,closed_at,payload').eq('user_id',authUser.id).order('opened_at',{ascending:false}).limit(1000)
    ]);
    if(cancelled)return;
    if(signalsResult.error||tradesResult.error)throw signalsResult.error||tradesResult.error;
    const localSignals=readLocal('fip-signal-history:','fip-signal-history');
    const localTrades=readLocal('fip-paper-trades:','fip-paper-trades');
    const remoteSignals=(signalsResult.data||[]).map(row=>({...row.payload,key:row.signal_key}));
    const remoteTrades=(tradesResult.data||[]).map(row=>({
     ...row.payload,id:row.trade_key,
     statusCode:row.status||row.payload?.statusCode,
     pnl:row.pnl==null?row.payload?.pnl:Number(row.pnl),
     closedAt:row.closed_at||row.payload?.closedAt||null,
     time:row.opened_at||row.payload?.time
    }));
    setSignalHistory(current=>mergeByKey(remoteSignals,localSignals.length?localSignals:current,item=>item.key,500));
    setTrades(current=>mergeByKey(remoteTrades,localTrades.length?localTrades:current,item=>item.id,1000));
    if(!initialLoaded){initialLoaded=true;setSyncReady(true);setNotice('اتصال ابری برقرار شد؛ سبد معاملات با سرور همگام شد.');}
   }catch(error){
    if(!cancelled&&!initialLoaded)setNotice('خطا در دریافت سوابق ابری: '+(error?.message||'Unknown error'));
   }finally{refreshing=false;}
  };
  refresh();
  const timer=setInterval(refresh,15000);
  const channel=supabase.channel('paper-trades-sync-'+authUser.id)
   .on('postgres_changes',{event:'*',schema:'public',table:'paper_trades',filter:'user_id=eq.'+authUser.id},refresh)
   .subscribe();
  return()=>{cancelled=true;clearInterval(timer);supabase.removeChannel(channel);};
 },[authUser?.id]);
 useEffect(()=>{
  if(!supabase||!authUser||!syncReady||!signalHistory.length)return;
  const rows=signalHistory.map(s=>({user_id:authUser.id,signal_key:String(s.key),symbol:s.symbol,timeframe:s.timeframe,side:s.sideCode,status:s.status,outcome:s.outcome||null,candle_time:Number.isFinite(Number(s.candleTime))?Number(s.candleTime):null,payload:s,updated_at:new Date().toISOString()}));
  supabase.from('signal_journal').upsert(rows,{onConflict:'user_id,signal_key'}).then(({error})=>{if(error)setNotice('ذخیره سیگنال در فضای ابری ناموفق بود: '+error.message);});
 },[signalHistory,syncReady,authUser?.id]);
 useEffect(()=>{
  if(!supabase||!authUser||!syncReady||!trades.length)return;
  const rows=trades.map(t=>({user_id:authUser.id,trade_key:String(t.id),symbol:t.symbol,timeframe:t.timeframe||null,side:t.sideCode||null,status:t.statusCode||'unknown',opened_at:t.time||null,closed_at:t.closedAt||null,pnl:Number.isFinite(Number(t.pnl))?Number(t.pnl):null,payload:t,updated_at:new Date().toISOString()}));
  supabase.from('paper_trades').upsert(rows,{onConflict:'user_id,trade_key'}).then(({error})=>{if(error)setNotice('ذخیره معامله در فضای ابری ناموفق بود: '+error.message);});
 },[trades,syncReady,authUser?.id]);
 useEffect(()=>{
  let stopped=false;
  const feeds=[];
  const active=signalHistory.filter(s=>['pending','open','partial'].includes(s.status));
  const groups=[...new Map(active.map(s=>[s.symbol+'|'+s.timeframe,{symbol:s.symbol,timeframe:s.timeframe}])).values()];
  for(const group of groups){
   const market=allMarkets.find(m=>m.label===group.symbol);
   if(!market)continue;
   let history=[];
   let ready=false;
   const queued=[];
   const applyCandle=candle=>{
    const time=Math.floor(Date.parse(candle.openTime)/1000);
    const row={time,open:Number(candle.open),high:Number(candle.high),low:Number(candle.low),close:Number(candle.close),volume:Number(candle.volume||candle.tickVolume||0)};
    if(!Number.isFinite(time)||![row.open,row.high,row.low,row.close].every(Number.isFinite))return;
    if(!ready){queued.push(row);return;}
    history=[...history.filter(item=>item.time!==time),row].sort((x,y)=>x.time-y.time).slice(-500);
    setSignalHistory(current=>evaluateSignals(current,group.symbol,group.timeframe,history));
   };
   const feedTf=group.timeframe==='W'?'D':group.timeframe;
   feeds.push(connectCandleFeed(market.symbol,feedTf,async candle=>{
    if(stopped)return;
    if(group.timeframe==='W'){
     try{const rows=await fetchCandles(market.symbol,'W',500);if(!stopped)setSignalHistory(current=>evaluateSignals(current,group.symbol,group.timeframe,rows));}catch{}
    }else applyCandle(candle);
   }));
   fetchCandles(market.symbol,group.timeframe,500).then(rows=>{
    if(stopped)return;
    history=rows;
    ready=true;
    for(const row of queued.sort((x,y)=>x.time-y.time))applyCandle({...row,openTime:new Date(row.time*1000).toISOString()});
    setSignalHistory(current=>evaluateSignals(current,group.symbol,group.timeframe,history));
   }).catch(()=>{});
  }
  return()=>{stopped=true;feeds.forEach(feed=>feed?.close());};
 },[signalHistory.filter(s=>['pending','open','partial'].includes(s.status)).map(s=>s.key).join('|'),allMarkets]);
 useEffect(()=>{localStorage.setItem('fip-watchlist',JSON.stringify(watchlist));},[watchlist]);
 useEffect(()=>{localStorage.setItem('fip-alerts-enabled',String(alertsEnabled));},[alertsEnabled]);
 useEffect(()=>{localStorage.setItem('fip-risk-limits',JSON.stringify(riskLimits));},[riskLimits]);
 const notifyUser=(title,body)=>{if(alertsEnabled&&typeof window!=='undefined'&&'Notification'in window&&Notification.permission==='granted'){try{new Notification(title,{body,tag:'fip-'+Date.now()});}catch{}}};
 useEffect(()=>{
  let stopped=false;
  const feeds=[];
  const active=trades.filter(t=>['pending','open'].includes(t.statusCode));
  const targets=[...new Map(active.map(t=>{
   const market=allMarkets.find(m=>m.label===t.symbol);
   const code=market?.symbol||(t.symbol?.endsWith('/USDT')?'BINANCE:'+t.symbol.replace('/',''):null);
   return [t.symbol,{code,label:t.symbol}];
  }).filter(([,target])=>target.code)).values()];
  for(const target of targets){
   feeds.push(connectLiveFeed(target.code,quote=>{
    if(stopped||!(Number(quote?.price)>0))return;
    const now=Date.now(),price=Number(quote.price),label=target.label;
    setPaperLivePrices(current=>current[label]===price?current:{...current,[label]:price});
    setTrades(current=>{
     let changed=false;
     const next=current.map(t=>{
     if(t.symbol!==label||!['pending','open'].includes(t.statusCode))return t;
     let patch=null;
     if(t.statusCode==='pending'&&t.expiresAt&&now>new Date(t.expiresAt).getTime())patch={statusCode:'expired',status:'منقضی',lastPrice:price};
     else if(t.statusCode==='pending'&&((t.sideCode==='buy'&&price>=t.entry)||(t.sideCode==='sell'&&price<=t.entry)))patch={statusCode:'open',status:'در حال اجرا',activatedAt:new Date(now).toISOString(),lastPrice:price};
     else if(t.statusCode==='open'&&((t.sideCode==='buy'&&price<=t.stop)||(t.sideCode==='sell'&&price>=t.stop))){
      const pnlQuote=(t.sideCode==='buy'?price-t.entry:t.entry-price)*(t.units||1);
      const pnl=t.quoteToUsdAtEntry!=null&&Number.isFinite(Number(t.quoteToUsdAtEntry))?pnlQuote*Number(t.quoteToUsdAtEntry):null;
      patch={statusCode:'closed',status:'حد ضرر فعال شد',exitPrice:price,pnl,closedAt:new Date(now).toISOString(),lastPrice:price};
     }
     else if(t.statusCode==='open'&&((t.sideCode==='buy'&&price>=t.target2)||(t.sideCode==='sell'&&price<=t.target2))){
      const pnlQuote=(t.sideCode==='buy'?price-t.entry:t.entry-price)*(t.units||1);
      const pnl=t.quoteToUsdAtEntry!=null&&Number.isFinite(Number(t.quoteToUsdAtEntry))?pnlQuote*Number(t.quoteToUsdAtEntry):null;
      patch={statusCode:'closed',status:'هدف دوم محقق شد',exitPrice:price,pnl,closedAt:new Date(now).toISOString(),lastPrice:price};
     }
     else if(t.statusCode==='open'&&!t.target1Reached&&((t.sideCode==='buy'&&price>=t.target1)||(t.sideCode==='sell'&&price<=t.target1)))patch={target1Reached:true,status:'هدف اول لمس شد',stop:t.entry,lastPrice:price};
     if(patch){
      if(patch.statusCode==='open'&&t.statusCode==='pending')notifyUser('Forex Intelligence · Entry activated',t.symbol+' '+t.side+' · '+price);
      if(patch.statusCode==='closed')notifyUser('Forex Intelligence · Position closed',t.symbol+' · '+patch.status+' · '+price);
      if(patch.target1Reached)notifyUser('Forex Intelligence · Target 1',t.symbol+' · '+price);
      changed=true;
      return {...t,...patch};
     }
     return t;
     });
     return changed?next:current;
    });
   },()=>{}));
  }
  const expiries=active.filter(t=>t.statusCode==='pending'&&t.expiresAt).map(t=>new Date(t.expiresAt).getTime()).filter(x=>Number.isFinite(x)&&x>Date.now());
  const nextExpiry=expiries.length?Math.min(...expiries):null;
  const expiryTimer=nextExpiry?setTimeout(()=>{if(!stopped){const now=Date.now();setTrades(current=>current.map(t=>t.statusCode==='pending'&&t.expiresAt&&now>=new Date(t.expiresAt).getTime()?{...t,statusCode:'expired',status:'منقضی'}:t));}},Math.max(0,nextExpiry-Date.now())):null;
  return()=>{stopped=true;feeds.forEach(feed=>feed?.close());if(expiryTimer)clearTimeout(expiryTimer);};
 },[trades.map(t=>t.id+':'+t.statusCode+':'+(t.expiresAt||'')).join('|'),alertsEnabled,allMarkets]);

 useEffect(()=>{setLiveQuote(null);const socket=connectLiveFeed(symbol,setLiveQuote,setLiveStatus);return()=>socket?.close();},[symbol]);
 useEffect(()=>{const feed=connectMarketBoard(marketFeedMarkets,(code,quote)=>setBoardQuotes(current=>({...current,[code]:quote})),(code,status)=>setBoardStatuses(current=>current[code]===status?current:{...current,[code]:status}));return()=>feed?.close();},[marketFeedMarkets]);
 useEffect(()=>{
  let active=true;
  const check=async()=>{
   try{
    const response=await fetch(`${MARKET_AI_API}/health`,{headers:{Accept:'application/json'},cache:'no-store'});
    const data=await response.json();
    if(!response.ok||!data?.ok)throw new Error(data?.error||'Market data service unavailable');
    if(active)setMarketServiceHealth({...data,configured:Boolean(data.primaryConfigured||data.fallbackProvider),loading:false,error:'',checkedAt:Date.now()});
   }catch(error){
    if(active)setMarketServiceHealth(current=>({...current,loading:false,ok:false,error:String(error?.message||'Health check failed'),checkedAt:Date.now()}));
   }
  };
  check();
  const timer=setInterval(check,60000);
  return()=>{active=false;clearInterval(timer);};
 },[]);
 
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
   if(higherRows?.length>=60){try{higherAnalysis=analyzeCandles(higherRows,{language});}catch{higherAnalysis=null;}}
   const result=analyzeCandles(rows,{higherTimeframeDirection:higherAnalysis?.directionCode||null,language});
   result.higherTimeframe=higherTf;result.higherTimeframeCount=higherRows?.length||0;
   const tfMinutes=({'5':5,'15':15,'60':60,'240':240,'D':1440,'W':10080})[tf]||60;
   const candleAgeMs=Date.now()-Number(result.updatedAt||0);
   result.dataQuality={...(result.dataQuality||{}),ageMinutes:Number.isFinite(candleAgeMs)?Math.max(0,candleAgeMs/60000):null,stale:!Number.isFinite(candleAgeMs)||candleAgeMs>tfMinutes*3*60000};
   if(result.dataQuality.stale){
    result.tradePlan={side:language==='en'?'Wait':'فعلاً صبر',sideCode:'wait',entry:null,stop:null,target1:null,target2:null,riskReward:null,validityBars:0,trigger:language==='en'?'Refresh when fresh closed candles are available.':'پس از دریافت کندل‌های بسته‌شده و تازه دوباره تحلیل کن.',reason:language==='en'?'Market candle data is stale for the selected timeframe; no actionable entry is issued.':'کندل‌های بازار برای تایم‌فریم انتخابی قدیمی‌اند؛ برای جلوگیری از سیگنال اشتباه، ورود صادر نمی‌شود.'};
   }
   if(requestId!==analysisRequest.current)return;
   setAnalysis(result);setSignalHistory(current=>{const evaluated=evaluateSignals(current,selected.label,tf,rows);return recordSignal(evaluated,result.tradePlan?.sideCode==='buy'||result.tradePlan?.sideCode==='sell'?{symbol:selected.label,timeframe:tf,candleTime:rows.at(-1).time,sideCode:result.tradePlan.sideCode,side:result.tradePlan.side,entry:result.tradePlan.entry,stop:result.tradePlan.stop,target1:result.tradePlan.target1,target2:result.tradePlan.target2,score:result.score,direction:result.direction,adx:result.adx,fundamentalBlocked:Boolean(fundamentalRisk?.blocked)}:null);});setBacktestCandles(rows);setBacktestHigherCandles(higherRows||[]);setBacktestResult(null);setUpdated(new Date());
  }catch(e){if(requestId===analysisRequest.current)setError(e.message||'خطای نامشخص در تحلیل.');}
  finally{if(requestId===analysisRequest.current)setLoading(false);}
 }
 useEffect(()=>{runAnalysis();},[symbol,tf,language]);
 useEffect(()=>{if(authUser?.email?.trim().toLowerCase()===OWNER_EMAIL){setScannerAutoEnabled(true);setRiskLimits(current=>({...current,maxPositions:50}));}},[authUser?.id,authUser?.email]);
 useEffect(()=>{localStorage.setItem('fip-smart-paper-enabled',String(scannerAutoEnabled));if(!scannerAutoEnabled)return;const timer=setInterval(()=>{if(!document.hidden&&!scannerLoading)runScanner();},65000);return()=>clearInterval(timer);},[scannerAutoEnabled,scannerLoading,scannerOffset,tf,language]);
 async function signIn(e){e.preventDefault();if(!supabase){setNotice('اتصال امن ورود در دسترس نیست.');return;}try{const {data,error}=await supabase.auth.signInWithPassword({email:email.trim().toLowerCase(),password});if(error)throw error;const user=data?.user||data?.session?.user;if(!user)throw new Error('ورود انجام شد اما نشست کاربری از سرویس دریافت نشد؛ دوباره تلاش کن.');setAuthUser(user);setLogin(false);setPassword('');setNotice('ورود موفق بود.');}catch(error){setNotice(error?.message||'ورود ناموفق بود.');}}
 async function signUp(){if(!supabase){setNotice('اتصال امن ورود در دسترس نیست.');return;}if(!email.trim()||password.length<8){setNotice('ایمیل معتبر و رمز حداقل ۸ کاراکتری وارد کن.');return;}if(!displayName.trim()){setNotice('نام نمایشی را وارد کن.');return;}if(!termsAccepted){setNotice('برای ساخت حساب، ابتدا باید قوانین و شرایط استفاده را مطالعه و تأیید کنی.');return;}try{const {data,error}=await supabase.auth.signUp({email:email.trim().toLowerCase(),password,options:{data:{name:displayName.trim(),terms_accepted:true,terms_version:'2026-12-19',terms_accepted_at:new Date().toISOString()},emailRedirectTo:window.location.origin+window.location.pathname}});if(error)throw error;setPassword('');setNotice(data?.session?'حساب ساخته شد و وارد شدی.':'حساب ساخته شد؛ ایمیل تأیید را بررسی کن و سپس وارد شو.');}catch(error){setNotice(error?.message||'ثبت‌نام ناموفق بود؛ دوباره تلاش کن.');}}
 async function signOut(){await supabase.auth.signOut();setAuthUser(null);setPassword('');setNotice('');}
 function addTrade(plan){if(!analysis){setNotice(tx('برای ثبت معامله مجازی، ابتدا داده قیمت معتبر دریافت کنید.','Fetch valid price data before recording a paper trade.'));return;}if(!plan||plan.sideCode==='wait'||!Number.isFinite(plan.entry)||!Number.isFinite(plan.stop)||!Number.isFinite(plan.target2)){setNotice(tx('هنوز شرایط ورود معتبر نیست؛ معامله ثبت نشد.','Entry conditions are not valid yet. Trade not recorded.'));return;}const open=trades.filter(t=>['pending','open'].includes(t.statusCode));if(open.some(t=>t.symbol===selected.label)){setNotice(tx('برای این نماد از قبل برنامه فعال داری؛ ابتدا آن را بررسی یا ببند.','An active plan already exists for this instrument. Review or close it first.'));return;}if(open.length>=Number(riskLimits.maxPositions||5)){setNotice(tx('سقف تعداد موقعیت‌های هم‌زمان پر شده است.','Maximum concurrent positions reached.'));return;}const accountBalance=Number(risk.balance)||10000;const notionalUsd=Number(orderAmount);if(!Number.isFinite(notionalUsd)||notionalUsd<=0){setNotice(tx('مبلغ سفارش را به دلار وارد کن.','Enter a valid order amount in USD.'));return;}if(notionalUsd>accountBalance){setNotice(tx('مبلغ سفارش نمی‌تواند از موجودی حساب آزمایشی بیشتر باشد؛ تا زمان تعریف لوریج، اندازه موقعیت به موجودی محدود است.','Order amount cannot exceed paper-account equity until leverage is configured.'));return;}if(selected.kind==='index'){setNotice(tx('برای شاخص‌ها تا زمان تعریف اندازه قرارداد و ارزش هر پوینت بروکر، محاسبه دلاری قابل اتکا نیست؛ این نماد فعلاً فقط برای تحلیل است.','Index sizing is disabled until broker contract size and point value are configured.'));return;}const pnlCurrency=quoteCurrencyFor(selected);const quoteToUsd=usdPerQuoteUnit(pnlCurrency,boardQuotes);if(!Number.isFinite(quoteToUsd)||quoteToUsd<=0){setNotice(tx('برای تبدیل سود و زیان این نماد به دلار، نرخ تبدیل زنده هنوز دریافت نشده است. چند لحظه صبر کن یا جفت‌ارز تبدیل را به واچ‌لیست اضافه کن.','A live FX conversion rate is not available yet. Wait for the conversion pair feed before sizing this trade.'));return;}const riskCash=notionalUsd*Math.abs(plan.entry-plan.stop)/plan.entry;const expectedProfit=notionalUsd*Math.abs(plan.target2-plan.entry)/plan.entry;const openRisk=open.reduce((sum,t)=>sum+(Number(t.riskCash)||0),0);const maxOpenRiskCash=accountBalance*(Math.max(.1,Number(riskLimits.maxOpenRisk)||3)/100);const today=new Date().toISOString().slice(0,10);const dailyRealized=trades.filter(t=>t.statusCode==='closed'&&t.closedAt?.slice(0,10)===today&&Number.isFinite(Number(t.quoteToUsdAtEntry))).reduce((sum,t)=>sum+(Number(t.pnl)||0),0);const dailyLossLimit=accountBalance*(Math.max(.1,Number(riskLimits.maxDailyLoss)||3)/100);if(openRisk+riskCash>maxOpenRiskCash){setNotice(tx('این معامله سقف ریسک باز سبد را رد می‌کند؛ حجم یا درصد ریسک را کاهش بده.','This trade exceeds the portfolio open-risk limit. Reduce size or risk.'));return;}if(dailyRealized<=-dailyLossLimit){setNotice(tx('سقف ضرر روزانه فعال شده؛ ثبت برنامه جدید متوقف شد.','Daily loss limit reached. New paper plans are blocked.'));return;}const units=notionalUsd/(plan.entry*quoteToUsd);const tfMinutes=({'5':5,'15':15,'60':60,'240':240,'D':1440,'W':10080})[tf]||60;const now=Date.now();setTrades(t=>[{id:Date.now(),symbol:selected.label,side:plan.side,sideCode:plan.sideCode,price:plan.entry,entry:plan.entry,stop:plan.stop,target1:plan.target1,target2:plan.target2,units,notionalUsd,riskCash,expectedProfit,pnlCurrency,quoteToUsdAtEntry:quoteToUsd,time:new Date(now).toISOString(),expiresAt:new Date(now+tfMinutes*3*60000).toISOString(),timeframe:tf,status:'در انتظار ورود',statusCode:'pending'},...t]);setNotice(tx('برنامه آزمایشی با اندازه موقعیت محاسبه‌شده ثبت شد. هیچ سفارش واقعی ارسال نشده است.','Paper plan saved with calculated position sizing. No live order was sent.'));}

 function getAutoTradeReasons(candidate){
  const reasons=[];
  const barSeconds=({'5':300,'15':900,'60':3600,'240':14400,'D':86400,'W':604800})[tf]||3600;
  const plan=candidate?.tradePlan||{};
  const market=allMarkets.find(m=>m.symbol===candidate?.symbol);
  const add=(condition,message)=>{if(condition)reasons.push(message);};
  add(!candidate?.actionable,'تحلیل هنوز سیگنال ورود معتبر نداده است.');
  add(!candidate?.dataFresh,'داده بازار قدیمی یا غیرتازه است.');
  add(!Number.isFinite(Number(candidate?.updatedAt))||Date.now()-Number(candidate?.updatedAt)>barSeconds*2500,'زمان آخرین کندل معتبر نیست یا از حد تازگی گذشته است.');
  add(Number(candidate?.qualityScore)<75,'امتیاز کیفیت کمتر از حد لازم (۷۵) است.');
  add(!['buy','sell'].includes(plan.sideCode),'جهت خرید/فروش مشخص نیست.');
  add(![plan.entry,plan.stop,plan.target1,plan.target2].every(v=>Number.isFinite(Number(v))&&v!==null),'یکی از قیمت‌های ورود، حد ضرر یا اهداف معتبر نیست.');
  add(!market,'نماد در فهرست بازارهای فعال پیدا نشد.');
  add(market?.kind==='index','معامله‌گر آزمایشی فعلاً شاخص‌ها را معامله نمی‌کند.');
  const entry=Number(plan.entry),stop=Number(plan.stop),target=Number(plan.target2);
  const stopDistance=Math.abs(entry-stop),rewardDistance=Math.abs(target-entry);
  add(!(stopDistance>0)||!(rewardDistance/stopDistance>=1.5),'نسبت سود به زیان هدف دوم کمتر از ۱٫۵ است.');
  add(plan.sideCode==='buy'&&!(stop<entry&&target>entry),'سطوح حد ضرر/هدف با معامله خرید سازگار نیستند.');
  add(plan.sideCode==='sell'&&!(stop>entry&&target<entry),'سطوح حد ضرر/هدف با معامله فروش سازگار نیستند.');
  add(plan.sideCode==='buy'&&candidate?.higherTimeframeDirection!=='bullish'||plan.sideCode==='sell'&&candidate?.higherTimeframeDirection!=='bearish','روند تایم‌فریم بالاتر هم‌جهت نیست.');
  add(plan.sideCode==='buy'&&candidate?.structure?.code!=='bullish'||plan.sideCode==='sell'&&candidate?.structure?.code!=='bearish','ساختار قیمت با جهت معامله هم‌جهت نیست.');
  const active=trades.filter(t=>['pending','open'].includes(t.statusCode));
  add(active.some(t=>t.symbol===candidate?.label),'برای این نماد از قبل موقعیت باز یا در انتظار وجود دارد.');
  add(active.length>=Number(riskLimits.maxPositions||5),'سقف تعداد موقعیت‌های هم‌زمان پر شده است.');
  const balance=Number(risk.balance)||10000,notional=Number(orderAmount);
  add(!Number.isFinite(notional)||notional<=0||notional>balance,'مبلغ سفارش با موجودی حساب سازگار نیست.');
  const quoteToUsd=market?usdPerQuoteUnit(quoteCurrencyFor(market),boardQuotes):null;
  add(!Number.isFinite(quoteToUsd)||quoteToUsd<=0,'نرخ تبدیل ارز مظنه به دلار در دسترس نیست.');
  const riskCash=notional*stopDistance/entry;
  const openRisk=active.reduce((sum,t)=>sum+(Number(t.riskCash)||0),0);
  const maxRisk=balance*(Math.max(.1,Number(riskLimits.maxOpenRisk)||3)/100);
  add(Number.isFinite(riskCash)&&openRisk+riskCash>maxRisk,'با ثبت این معامله، سقف ریسک باز حساب رد می‌شود.');
  const today=new Date().toISOString().slice(0,10);
  const dailyLoss=trades.filter(t=>t.statusCode==='closed'&&t.closedAt?.slice(0,10)===today).reduce((sum,t)=>sum+(Number(t.pnl)||0),0);
  add(dailyLoss<=-balance*(Math.max(.1,Number(riskLimits.maxDailyLoss)||3)/100),'سقف ضرر روزانه فعال شده است.');
  return reasons.length?reasons:['تمام فیلترهای اصلی عبور شده‌اند؛ در صورت عدم ثبت، محدودیت لحظه‌ای حساب را بررسی کن.'];
 }
 function addAutoTradeCandidate(candidate){
  const barSeconds=({'5':300,'15':900,'60':3600,'240':14400,'D':86400,'W':604800})[tf]||3600;
  if(!candidate||!candidate.actionable||!candidate.dataFresh||candidate.qualityScore<75||!Number.isFinite(Number(candidate.updatedAt))||Date.now()-Number(candidate.updatedAt)>barSeconds*2500)return false;
  const plan=candidate.tradePlan||{};
  if(!['buy','sell'].includes(plan.sideCode)||![plan.entry,plan.stop,plan.target1,plan.target2].every(Number.isFinite))return false;
  const market=allMarkets.find(m=>m.symbol===candidate.symbol);if(!market||market.kind==='index')return false;
  const stopDistance=Math.abs(plan.entry-plan.stop),rewardDistance=Math.abs(plan.target2-plan.entry);
  if(!(stopDistance>0)||rewardDistance/stopDistance<1.5)return false;
  if((plan.sideCode==='buy'&&!(plan.stop<plan.entry&&plan.target2>plan.entry))||(plan.sideCode==='sell'&&!(plan.stop>plan.entry&&plan.target2<plan.entry)))return false;
  if((plan.sideCode==='buy'&&candidate.higherTimeframeDirection!=='bullish')||(plan.sideCode==='sell'&&candidate.higherTimeframeDirection!=='bearish'))return false;
  if((plan.sideCode==='buy'&&candidate.structure?.code!=='bullish')||(plan.sideCode==='sell'&&candidate.structure?.code!=='bearish'))return false;
  const active=trades.filter(t=>['pending','open'].includes(t.statusCode));
  const activeLimit=authUser?.email?.trim().toLowerCase()===OWNER_EMAIL?50:Number(riskLimits.maxPositions||6);
  if(active.some(t=>t.symbol===candidate.label)||active.length>=activeLimit)return false;
  const accountBalance=Number(risk.balance)||10000,notionalUsd=Number(orderAmount);
  if(!Number.isFinite(notionalUsd)||notionalUsd<=0||notionalUsd>accountBalance)return false;
  const pnlCurrency=quoteCurrencyFor(market),quoteToUsd=usdPerQuoteUnit(pnlCurrency,boardQuotes);
  if(!Number.isFinite(quoteToUsd)||quoteToUsd<=0)return false;
  const riskCash=notionalUsd*stopDistance/plan.entry,openRisk=active.reduce((sum,t)=>sum+(Number(t.riskCash)||0),0);
  const maxOpenRiskCash=accountBalance*(Math.max(.1,Number(riskLimits.maxOpenRisk)||3)/100);
  if(openRisk+riskCash>maxOpenRiskCash)return false;
  const today=new Date().toISOString().slice(0,10);
  const dailyRealized=trades.filter(t=>t.statusCode==='closed'&&t.closedAt?.slice(0,10)===today&&Number.isFinite(Number(t.quoteToUsdAtEntry))).reduce((sum,t)=>sum+(Number(t.pnl)||0),0);
  if(dailyRealized<=-accountBalance*(Math.max(.1,Number(riskLimits.maxDailyLoss)||3)/100))return false;
  const units=notionalUsd/(plan.entry*quoteToUsd),tfMinutes=({'5':5,'15':15,'60':60,'240':240,'D':1440,'W':10080})[tf]||60,now=Date.now();
  setTrades(current=>{if(current.some(t=>t.symbol===candidate.label&&['pending','open'].includes(t.statusCode)))return current;const currentOpen=current.filter(t=>['pending','open'].includes(t.statusCode));if(currentOpen.length>=activeLimit)return current;return [{id:now,symbol:candidate.label,side:plan.side,sideCode:plan.sideCode,price:plan.entry,entry:plan.entry,stop:plan.stop,target1:plan.target1,target2:plan.target2,units,notionalUsd,riskCash,expectedProfit:notionalUsd*rewardDistance/plan.entry,pnlCurrency,quoteToUsdAtEntry:quoteToUsd,time:new Date(now).toISOString(),expiresAt:new Date(now+tfMinutes*3*60000).toISOString(),timeframe:tf,status:'در انتظار ورود',statusCode:'pending',source:'smart-scanner',qualityScore:candidate.qualityScore},...current];});
  setNotice('معامله آزمایشی هوشمند برای '+candidate.label+' ثبت شد؛ هیچ سفارش واقعی ارسال نشده است.');return true;
 }
 async function runScanner(){
  if(!scannerMarkets.length)return;
  const lastScanAt=Number(localStorage.getItem('fip-scanner-last-run')||0);
  const waitMs=60000-(Date.now()-lastScanAt);
  if(waitMs>0){setScannerError(tx('برای رعایت سقف منبع داده، تا '+Math.ceil(waitMs/1000)+' ثانیه دیگر اسکن بعدی مجاز می‌شود.','To respect the market-data quota, the next scan is available in '+Math.ceil(waitMs/1000)+' seconds.'));return;}
  localStorage.setItem('fip-scanner-last-run',String(Date.now()));
  const start=scannerOffset>=scannerMarkets.length?0:scannerOffset;
  const batch=scannerMarkets.slice(start,start+6);
  setScannerLoading(true);setScannerError('');setScannerAiReport(null);setScannerAiError('');
  if(start===0)setScannerResults([]);
  const results=[];let failed=0;
  const secondsPerBar=TIMEFRAME_SECONDS[tf]||3600;
  const higherTf=({'5':'15','15':'60','60':'240','240':'D','D':'W','W':'2W'})[tf]||null;
  try{
   // One provider history request per symbol. Higher-timeframe candles are
   // aggregated locally so the scanner stays below the upstream minute quota.
   for(let i=0;i<batch.length;i+=3){
    const group=batch.slice(i,i+3);
    const settled=await Promise.allSettled(group.map(async m=>{
     const fetchedRows=await fetchCandles(m.symbol,tf,tf==='W'?1000:500);
     const nowSeconds=Math.floor(Date.now()/1000);
     const rows=(Array.isArray(fetchedRows)?fetchedRows:[]).filter(row=>Number(row.time)+secondsPerBar<=nowSeconds);
     if(rows.length<100)throw new Error('Insufficient closed candle history');
     const higher=higherTf?aggregateCandlesToHigher(rows,tf,higherTf):[];
     const higherAnalysis=higher.length>=60?analyzeCandles(higher,{language}):null;
     const a=analyzeCandles(rows,{higherTimeframeDirection:higherAnalysis?.directionCode||null,language});
     const lastBarTime=Number(a.updatedAt)||0;
     const ageSeconds=lastBarTime?Math.max(0,Math.floor((Date.now()-lastBarTime)/1000)):Infinity;
     const dataFresh=Number.isFinite(ageSeconds)&&ageSeconds<=secondsPerBar*2.5;
     const plan=a.tradePlan||{};
     const side=plan.sideCode==='buy'?'buy':plan.sideCode==='sell'?'sell':'wait';
     const alignedStructure=(side==='buy'&&a.structure?.code==='bullish')||(side==='sell'&&a.structure?.code==='bearish');
     const higherDirection=higherAnalysis?.directionCode||null;
     const alignedHigher=(side==='buy'&&higherDirection==='bullish')||(side==='sell'&&higherDirection==='bearish');
     const trendPoints=Math.min(15,Math.max(0,((Number(a.adx)||0)-15)*0.75));
     const momentumPoints=Math.min(20,Math.abs(Number(a.score)||0)*4);
     const structurePoints=alignedStructure?15:0;
     const higherPoints=alignedHigher?20:0;
     const planPoints=side!=='wait'?20:0;
     const freshnessPoints=dataFresh?10:0;
     const qualityScore=Math.round(Math.min(100,trendPoints+momentumPoints+structurePoints+higherPoints+planPoints+freshnessPoints));
     const blocked=!dataFresh||side==='wait'||!Number.isFinite(a.last)||!Number.isFinite(a.atr)||a.atr<=0||!higherAnalysis||!alignedHigher||!alignedStructure;
     const safePlan=blocked?{...plan,side:tx('فعلاً صبر','Wait'),sideCode:'wait',entry:null,stop:null,target1:null,target2:null,reason:!dataFresh?tx('داده کندل قدیمی است؛ تا دریافت داده تازه ورود نکن.','Candle data is stale; wait for fresh data.'):!higherAnalysis?tx('تأیید تایم‌فریم بالاتر با داده کامل در دسترس نیست.','A complete higher-timeframe confirmation is unavailable.'):!alignedHigher?tx('روند تایم‌فریم بالاتر با جهت معامله هم‌سو نیست.','Higher-timeframe trend does not confirm the trade direction.'):!alignedStructure?tx('ساختار قیمت با جهت معامله هم‌سو نیست.','Price structure does not confirm the trade direction.'):plan.reason}:plan;
     return {symbol:m.symbol,label:m.label,name:marketName(m),category:m.category,direction:a.direction,directionCode:a.directionCode,score:a.score,adx:a.adx,last:a.last,atr:a.atr,channel:a.channel,structure:a.structure,tradePlan:safePlan,updatedAt:a.updatedAt,higherTimeframeDirection:higherDirection,dataFresh,ageSeconds,qualityScore,actionable:!blocked,qualityLabel:qualityScore>=80?'قوی':qualityScore>=60?'قابل بررسی':'ضعیف'};
    }));
    for(const item of settled){if(item.status==='fulfilled')results.push(item.value);else failed++;}
   }
   const combined=new Map((start===0?[]:scannerResults).map(item=>[item.symbol,item]));
   for(const item of results)combined.set(item.symbol,item);
   const ranked=[...combined.values()].sort((a,b)=>(Number(b.actionable)-Number(a.actionable))||b.qualityScore-a.qualityScore||Math.abs(b.score)-Math.abs(a.score));
   setScannerResults(ranked);
   setScannerDiagnostics(ranked.map(item=>({label:item.label,qualityScore:item.qualityScore,reasons:getAutoTradeReasons(item)})).filter(item=>item.reasons.length&&!(item.reasons.length===1&&item.reasons[0].startsWith('تمام فیلترهای'))));
   if(scannerAutoEnabled){const activeCount=trades.filter(t=>['pending','open'].includes(t.statusCode)).length;const activeLimit=authUser?.email?.trim().toLowerCase()===OWNER_EMAIL?50:Number(riskLimits.maxPositions||6);const slots=Math.max(0,activeLimit-activeCount);const candidates=ranked.filter(item=>item.actionable&&item.qualityScore>=75&&item.dataFresh&&['buy','sell'].includes(item.tradePlan?.sideCode)&&!trades.some(t=>t.symbol===item.label&&['pending','open'].includes(t.statusCode))).sort((a,b)=>b.qualityScore-a.qualityScore||Number(b.tradePlan?.riskReward||0)-Number(a.tradePlan?.riskReward||0)||Math.abs(b.score)-Math.abs(a.score));if(slots>0&&candidates.length){const candidate=candidates[0];if(!addAutoTradeCandidate(candidate))setNotice('فرصت برتر پیدا شد، اما سقف ریسک/موجودی/موقعیت فعال یا نرخ تبدیل اجازه ثبت نداد.');}else if(slots===0)setNotice('سبد آزمایشی مدیر به سقف ۵۰ معامله فعال رسیده است؛ معامله‌گر تا بسته‌شدن یکی از موقعیت‌ها صبر می‌کند.');else setNotice('در این مرحله فرصت واجد شرایط و تازه پیدا نشد؛ اسکن بعدی دوباره بازار را بررسی می‌کند.');}
   const nextOffset=start+batch.length>=scannerMarkets.length?0:start+batch.length;
   setScannerOffset(nextOffset);
   if(!ranked.length)setScannerError(tx('هیچ نمادی با داده تاریخی معتبر قابل اسکن نبود.','No instruments returned valid market history.'));
   else if(failed)setScannerError(tx(`${failed} نماد به‌دلیل نبود تاریخچه کافی یا محدودیت موقت منبع داده از این مرحله حذف شد. شاخص‌ها (${excludedScannerMarkets.length} نماد) تا زمان اتصال فید کندل مستقل، در اسکن محاسباتی بررسی نمی‌شوند.`,`${failed} instruments were skipped because history was insufficient or the provider was temporarily limited. ${excludedScannerMarkets.length} indices are excluded until an independent candle feed is connected.`));
   else if(nextOffset===0)setScannerError(tx(`اسکن همه ${scannerMarkets.length} نماد دارای فید تحلیلی کامل شد. ${excludedScannerMarkets.length} شاخص به‌دلیل نبود فید کندل مستقل در این اسکن لحاظ نشد. برای تازه‌سازی دوباره اسکن را آغاز کن.`,`All ${scannerMarkets.length} instruments with supported analytical feeds were scanned. ${excludedScannerMarkets.length} indices were not included because no independent candle feed is connected.`));
   else setScannerError(tx('برای رعایت سقف منبع داده، اسکن مرحله‌ای است؛ نوبت بعدی را اجرا کن تا نمادهای باقی‌مانده بررسی شوند.','To respect the market-data provider quota, scanning is staged. Run the next batch to check remaining markets.'));
  }catch(e){setScannerError(e.message||'Scanner error');}
  finally{setScannerLoading(false);}
 }
 async function reviewScannerWithAI(){
  if(!canAccessFeature('ai_analysis')){setScannerAiError(tx('مجوز تحلیل تکمیلی هوش مصنوعی برای این حساب فعال نیست.','AI review is not enabled for this account.'));return;}
  if(!scannerResults.length||scannerAiLoading)return;
  if(!supabase||!authUser){setScannerAiError(tx('برای بررسی هوش مصنوعی ابتدا وارد حساب شو.','Sign in to request an AI review.'));return;}
  setScannerAiLoading(true);setScannerAiError('');setScannerAiReport(null);
  try{
   const candidates=scannerResults.filter(r=>r.actionable).slice(0,5);
   if(!candidates.length)throw new Error(tx('فرصت تأییدشده‌ای برای بررسی AI وجود ندارد؛ فعلاً صبر کن.','There are no confirmed candidates for AI review; wait for better setups.'));
   const payload={
    task:'Review and compare the following deterministic market scanner candidates. Do not invent missing information or probabilities. Identify conflicts, stale/weak evidence and whether each setup should be watched or avoided. Do not change the supplied entry, stop or targets. Return the required structured market report.',
    timeframe:tf,
    candidates:candidates.map(r=>({symbol:r.symbol,label:r.label,category:r.category,direction:r.direction,directionCode:r.directionCode,qualityScore:r.qualityScore,adx:r.adx,confluenceScore:r.score,last:r.last,atr:r.atr,higherTimeframeDirection:r.higherTimeframeDirection,structure:r.structure,channel:r.channel,tradePlan:r.tradePlan,dataFresh:r.dataFresh,ageSeconds:r.ageSeconds})),
    dataPolicy:'Only supplied market calculations. No external quote, news or event data was supplied. State that fundamental context is unavailable rather than guessing.'
   };
   const request=token=>fetch(MARKET_AI_API+'/ai-analysis',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(payload),cache:'no-store'});
   let {data}=await supabase.auth.getSession();let session=data?.session;
   if(!session?.access_token)throw new Error(tx('نشست ورود معتبر نیست؛ دوباره وارد حساب شو.','Your session is invalid. Sign in again.'));
   let response=await request(session.access_token),body=await response.json().catch(()=>null);
   if(response.status===401){
    const refreshed=await supabase.auth.refreshSession();session=refreshed.data?.session;
    if(session?.access_token){response=await request(session.access_token);body=await response.json().catch(()=>null);}
   }
   if(!response.ok)throw new Error(body?.error||('AI review failed: '+response.status));
   if(!body?.report?.executive_summary)throw new Error(tx('پاسخ هوش مصنوعی ناقص بود.','AI returned an incomplete review.'));
   setScannerAiReport(body.report);
  }catch(error){setScannerAiError(error?.message||tx('بررسی هوش مصنوعی ناموفق بود.','AI review failed.'));}
  finally{setScannerAiLoading(false);}
 }
 function executeBacktest(){if(backtestCandles.length<120||backtestHigherCandles.length<60){setNotice(tx('برای بک‌تست منطبق با استراتژی، حداقل ۱۲۰ کندل و ۶۰ کندل تایم‌فریم بالاتر لازم است.','At least 120 candles and 60 higher-timeframe candles are required for a strategy-aligned backtest.'));return;}setBacktestLoading(true);try{const higherTimeframeSeconds=({'5':900,'15':3600,'60':14400,'240':86400,'D':604800,'W':1209600})[tf]||null;const candleSeconds=TIMEFRAME_SECONDS[tf]||3600;const result=runBacktest(backtestCandles,{initialBalance:Number(risk.balance)||10000,riskPercent:Math.min(5,Math.max(.1,Number(risk.percent)||1)),maxHoldBars:30,higherTimeframeCandles:backtestHigherCandles,higherTimeframeSeconds,candleSeconds,language});setBacktestResult(result);}catch(e){setNotice(e.message||'Backtest failed');}finally{setBacktestLoading(false);}}
 async function enableAlerts(){if(typeof window==='undefined'||!('Notification'in window)){setNotice(tx('مرورگر این دستگاه اعلان وب را پشتیبانی نمی‌کند.','This browser does not support web notifications.'));return;}const permission=await Notification.requestPermission();if(permission==='granted'){setAlertsEnabled(true);notifyUser('Forex Intelligence Pro','اعلان‌های معاملاتی فعال شدند.');setNotice(tx('اعلان‌های مرورگر فعال شدند؛ برای دریافت هشدار، صفحه باید باز یا در پس‌زمینه فعال بماند.','Browser alerts enabled. Keep the page open or active in the background.'));}else setNotice(tx('اجازه اعلان داده نشد. از تنظیمات مرورگر آن را فعال کن.','Notification permission was not granted. Enable it in browser settings.'));}
 const SignalIcon=analysis?.score>=2?TrendingUp:analysis?.score<=-2?TrendingDown:Minus;
 const isOwner=authUser?.email?.trim().toLowerCase()===OWNER_EMAIL;
 const canAccessFeature=feature=>isOwner||featureGrants.includes(feature);
 const canAccessTab=label=>isOwner||FREE_TABS.has(label)||Boolean(TAB_FEATURES[label]&&canAccessFeature(TAB_FEATURES[label]));
 if(authUser&&!featureAccessLoading&&!canAccessTab(tab))return <div className="modal-backdrop" style={{zIndex:99999}}><section className="modal" style={{textAlign:'center'}}><div className="brandmark" style={{margin:'0 auto 16px'}}>F</div><LockKeyhole size={34} style={{margin:'0 auto 10px',color:'#e4bd67'}}/><h2>این قابلیت فعلاً قفل است</h2><p>این بخش در سطح دسترسی فعلی حساب شما فعال نیست. برای فعال‌سازی باید مدیر سایت به حساب شما مجوز بدهد.</p><div className="auth-actions"><button className="primary" type="button" onClick={()=>setTab('اشتراک')}>مشاهده وضعیت حساب</button><button className="secondary" type="button" onClick={()=>setTab('داشبورد')}>بازگشت به داشبورد</button></div><small className="muted" style={{display:'block',marginTop:14}}>دسترسی‌ها برای هر حساب جداگانه مدیریت می‌شوند.</small></section></div>;
 if(authLoading)return <div className="modal-backdrop"><section className="modal" style={{textAlign:'center'}}><h2>FOREX INTELLIGENCE</h2><p>در حال بررسی دسترسی امن مالک…</p></section></div>;
 if(!authUser)return <><PublicLanding language={language} onLanguageChange={setLanguage} onAuth={mode=>{setAuthMode(mode);setLogin(true);setNotice('');}}/>{login&&<div className="modal-backdrop" onClick={()=>setLogin(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={authMode==='signin'?signIn:e=>{e.preventDefault();signUp();}}><button type="button" className="close" onClick={()=>setLogin(false)}><X/></button><div className="brandmark" style={{margin:'0 auto 16px'}}>F</div><h2 style={{textAlign:'center'}}>{authMode==='signin'?'ورود به حساب کاربری':'ساخت حساب رایگان'}</h2><p style={{textAlign:'center'}}>{authMode==='signin'?'برای ورود، اطلاعات حساب خود را وارد کن.':'با ساخت حساب رایگان، داشبورد و ابزارهای پایه برایت فعال می‌شوند.'}</p>{authMode==='signup'&&<label>نام نمایشی<input type="text" autoComplete="name" maxLength="80" required value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="نام نمایشی برای حساب"/></label>}<label>ایمیل<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="ایمیل"/></label><label>رمز عبور<input type="password" autoComplete={authMode==='signin'?'current-password':'new-password'} minLength="8" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="حداقل ۸ کاراکتر"/></label>{authMode==='signup'&&<><section style={{marginTop:14,padding:12,border:"1px solid var(--border, #334155)",borderRadius:12,maxHeight:190,overflowY:"auto",fontSize:12,lineHeight:1.9}}><b>خلاصه قوانین و شرایط استفاده</b><p>این پلتفرم صرفاً ابزار آموزشی و تحلیلی است و توصیه شخصی سرمایه‌گذاری یا تضمین سود ارائه نمی‌کند. بازارهای مالی پرریسک‌اند و تصمیم‌های معاملاتی بر عهده کاربر است. داده‌ها و تحلیل‌ها ممکن است ناقص، دارای تأخیر یا خطا باشند. معاملات آزمایشی سفارش واقعی به بروکر ارسال نمی‌کنند. کاربر مسئول امنیت حساب و استفاده قانونی از خدمات است. اطلاعات حساب طبق سیاست‌های سرویس‌های زیرساختی پردازش می‌شود؛ پیش از راه‌اندازی عمومی باید سیاست حریم خصوصی کامل و مستقل منتشر شود.</p><p>با ساخت حساب، نسخه قوانین ۲۰۲۶-۱۲-۱۹ را می‌پذیری.</p></section><label style={{display:"flex",alignItems:"flex-start",gap:9,marginTop:10,fontSize:13,lineHeight:1.8}}><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)} style={{width:18,height:18,marginTop:3,flex:"0 0 auto"}}/><span>قوانین و شرایط استفاده را مطالعه کردم و می‌پذیرم. <b>پذیرش الزامی است.</b></span></label></>}<button className="primary" type="submit" style={{width:'100%',marginTop:14}}>{authMode==='signin'?'ورود امن':'ساخت حساب رایگان'}</button><button className="secondary" type="button" style={{width:'100%',marginTop:8}} onClick={()=>{setAuthMode(authMode==='signin'?'signup':'signin');setNotice('');}}>{authMode==='signin'?'حساب نداری؟ ثبت‌نام رایگان':'قبلاً حساب ساخته‌ای؟ ورود'}</button>{notice&&<p className="analysis-error" style={{marginTop:14}}>{notice}</p>}<small className="muted" style={{display:'block',marginTop:14,textAlign:'center'}}>با حساب رایگان، داشبورد و امکانات پایه در دسترس قرار می‌گیرند.</small></form></div>}</>;
 return <div className={`app ${language==='en'?'ltr':'rtl'} ${mobileNavOpen?'mobile-nav-open':''}`} dir={isFa?'rtl':'ltr'}>
 <aside className="sidebar">
  <div className="brand"><div className="brandmark">F</div><div><b>FOREX INTELLIGENCE</b><small>MARKET DESK</small></div></div>
  <div className="workspace">MARKET INTELLIGENCE <span className="live-dot"/> DATA</div>
  <nav>{nav.filter(([label])=>label!=='مدیریت کاربران'||isOwner).map(([label,Icon])=><button key={label} className={tab===label?'active':''} onClick={()=>{setTab(label);setMobileNavOpen(false);}}><Icon size={18}/>{tx(label)}{!canAccessTab(label)&&<LockKeyhole size={13} style={{marginInlineStart:'auto',opacity:.7}}/>}</button>)}</nav>
  <div className="side-bottom"><div className="risk-card"><ShieldCheck size={19}/><b>{tx("تحلیل مبتنی بر داده")}</b><small>{tx("بدون تضمین سود یا قطعیت سیگنال")}</small></div><button onClick={()=>setLogin(true)}><LockKeyhole size={17}/>{tx(" ورود / عضویت")}</button><button onClick={()=>setNotice(tx('تنظیمات اتصال داده در README پروژه مستند شده است.','Data connection settings are documented in the project README.'))}><Settings size={17}/>{tx(" تنظیمات اتصال")}</button></div>
 </aside>
 <main className="main">
  <header><button className="icon-btn app-back-button" onClick={goBack} aria-label="بازگشت"><ArrowLeft size={16}/><span>{tx('بازگشت','Back')}</span></button><button className="mobile-menu" onClick={()=>setMobileNavOpen(v=>!v)}>{mobileNavOpen?<X/>:<Menu/>}</button><div><span className="eyebrow">MARKET INTELLIGENCE / ALGORITHMIC TERMINAL</span><h1>{tabText}</h1></div><div className="header-actions">{authUser&&syncReady?<span className="demo-pill">● CLOUD SYNC</span>:<span className="demo-pill">● PAPER MODE · LOCAL</span>}<button className="language-toggle" onClick={()=>setLanguage(language==='fa'?'en':'fa')}>{language==='fa'?'EN · English':'فا · فارسی'}</button>{!appInstalled&&<button className="icon-btn" onClick={installApp}><Download size={15}/>{tx('نصب برنامه','Install app')}</button>}{authUser?<><button className="icon-btn" title={authUser.email||'حساب کاربری'} onClick={()=>setTab('اشتراک')}><LockKeyhole size={16}/>{authUser.email||tx('حساب کاربری')}</button><button className="icon-btn" onClick={signOut}>{tx('خروج','Sign out')}</button></>:<button className="icon-btn" onClick={()=>setLogin(true)}><LockKeyhole size={16}/>{tx('ورود به حساب','Sign in')}</button>}<button className="icon-btn" onClick={()=>setNotice(tx('اطلاعیه جدیدی وجود ندارد.'))}><Bell size={16}/></button><div className="avatar">FI</div></div></header>
  {tab==='داشبورد'&&<div className="workspace-page dashboard-page">
   <section className="welcome compact-welcome dashboard-hero"><div className="dashboard-hero-copy"><span className="eyebrow">FOREX INTELLIGENCE · MARKET DESK</span><h2>{tx('مرکز فرماندهی بازارهای جهانی','Your global market command center')}</h2><p>{tx('قیمت‌های دریافتی، نمودارهای منتخب و نمایی روشن از وضعیت معاملات آزمایشی؛ بدون شلوغی و در یک نگاه.','Market quotes, key charts and a clear view of your paper positions — focused, organized and all in one place.')}</p><div className="dashboard-hero-tags"><span>FOREX</span><span>GOLD</span><span>CRYPTO</span><span>MARKET DATA</span></div><div className="dashboard-hero-actions"><button type="button" className="dashboard-hero-primary" onClick={()=>setTab('بازارها')}>{tx('کاوش بازارها','Explore markets')} <ArrowUpRight size={15}/></button><button type="button" className="dashboard-hero-secondary" onClick={()=>setTab('تحلیل هوشمند')}>{tx('تحلیل نماد منتخب','Analyze selected asset')}</button></div></div><div className="dashboard-hero-visual" aria-hidden="true"><div className="hero-orbit hero-orbit-one"/><div className="hero-orbit hero-orbit-two"/><div className="hero-visual-core"><LineChart size={34}/></div><span className="hero-visual-label">MARKET<br/>INTELLIGENCE</span></div></section>
    <div className="account-tier-strip"><div><span className="eyebrow">{tx('وضعیت دسترسی حساب','ACCOUNT ACCESS')}</span><b>{isOwner?tx('مدیریت کامل مالک','OWNER ACCESS'):featureGrants.length?tx('دسترسی‌های افزوده فعال','EXTRA FEATURES ENABLED'):tx('حساب رایگان · پلن پایه','FREE ACCOUNT · BASIC PLAN')}</b><small>{isOwner?tx('همه قابلیت‌ها برای مدیریت و بررسی فعال است.','All features are enabled for administration and review.'):featureGrants.length?tx('برخی قابلیت‌ها با مجوز مدیر برای این حساب فعال شده‌اند.','Some features have been enabled for this account by an administrator.'):tx('امکانات پایه فعال است؛ ابزارهای ویژه فقط با مجوز مدیر باز می‌شوند.','Basic tools are active. Restricted tools require administrator access.')}</small></div><button type="button" className="secondary small-button" onClick={()=>setTab('اشتراک')}>{tx('مشاهده پلن و امکانات','View plan & features')} <ArrowUpRight size={14}/></button></div>
   <div className="summary-grid dashboard-summary-grid">
    <article className="summary-card"><small>{tx('آخرین قیمت')} · {selected.label}</small><b>{liveQuote?.price?fmt(liveQuote.price):fmt(analysis?.last)}</b><span className={liveStatus==='live'?'up':'muted'}>{liveStatus==='live'?tx('زنده'):liveStatus==='polling'?tx('بروزرسانی دوره‌ای'):tx('آخرین داده دریافت‌شده')}</span></article>
    <article className="summary-card"><small>{tx('روند بازار')}</small><b className={analysis?.directionCode==='bullish'?'up':analysis?.directionCode==='bearish'?'down':''}>{analysis?.direction||tx('در انتظار تحلیل')}</b><span>{tx('تایم‌فریم')} · {tf}</span></article>
    <article className="summary-card"><small>{tx('معاملات باز')}</small><b>{trades.filter(t=>['open','pending'].includes(t.statusCode)).length}</b><span>{tx('در انتظار ورود')} / {tx('در حال اجرا')}</span></article>
    <article className="summary-card"><small>{tx('کل برنامه‌ها')}</small><b>{trades.length}</b><span>{tx('فقط شبیه‌سازی؛ بدون سفارش واقعی')}</span></article>
   </div>
   {isOwner&&<section className="panel risk-workspace" style={{marginBottom:20}}>
    <div className="panel-head"><div><span className="eyebrow">ALPARI · MT5 READ ONLY</span><h3>{tx('اتصال حساب معاملاتی آلپاری','Alpari trading account')}</h3></div><span className={mt5BridgeStatus==='connected'?'up':'muted'}>{mt5BridgeStatus==='connected'?tx('متصل','CONNECTED'):mt5BridgeStatus==='loading'?tx('در حال اتصال…','CONNECTING…'):tx('قطع / خطا','OFFLINE')}</span></div>
    {mt5Snapshot?<>
     <div className="summary-grid" style={{marginTop:14}}>
      <article className="summary-card"><small>{tx('موجودی حساب','Balance')}</small><b>{fmt(Number(mt5Snapshot.balance))} {mt5Snapshot.currency}</b></article>
      <article className="summary-card"><small>{tx('اکوییتی','Equity')}</small><b>{fmt(Number(mt5Snapshot.equity))} {mt5Snapshot.currency}</b></article>
      <article className="summary-card"><small>{tx('سود و زیان شناور','Floating P/L')}</small><b className={Number(mt5Snapshot.equity)-Number(mt5Snapshot.balance)>=0?'up':'down'}>{fmt(Number(mt5Snapshot.equity)-Number(mt5Snapshot.balance))} {mt5Snapshot.currency}</b></article>
      <article className="summary-card"><small>{tx('معاملات باز بروکر','Broker open positions')}</small><b>{Number(mt5Snapshot.positions_count)||0}</b></article>
     </div>
     <div className="position-title" style={{marginTop:14,flexWrap:'wrap'}}><span>{tx('حساب','Account')}: {mt5Snapshot.account_login}</span><span>{tx('سرور','Server')}: {mt5Snapshot.server}</span><span>{tx('آخرین دریافت','Last update')}: {new Date(mt5Snapshot.received_at||mt5Snapshot.snapshot_at).toLocaleString(language==='fa'?'fa-IR':'en-US')}</span><span>{mt5Snapshot.terminal_connected?tx('ترمینال آنلاین','Terminal online'):tx('ترمینال آفلاین','Terminal offline')}</span></div>
     {Array.isArray(mt5Snapshot.positions)&&mt5Snapshot.positions.length>0?<div className="scanner-list" style={{marginTop:12}}>{mt5Snapshot.positions.map((p,i)=><div className="trade-row" key={p.ticket||i}><b>{p.symbol}</b><span>{p.type}</span><span>{tx('حجم','Volume')}: {fmt(Number(p.volume))}</span><span>{tx('ورود','Entry')}: {fmt(Number(p.price_open))}</span><span className={Number(p.profit)+Number(p.swap)>=0?'up':'down'}>{tx('سود/زیان','P/L')}: {fmt(Number(p.profit)+Number(p.swap))} {mt5Snapshot.currency}</span><span>{tx('حد ضرر','SL')}: {Number(p.sl)?fmt(Number(p.sl)):'—'} · {tx('حد سود','TP')}: {Number(p.tp)?fmt(Number(p.tp)):'—'}</span></div>)}</div>:<p className="muted" style={{marginTop:12}}>{tx('در حال حاضر معامله بازی در حساب بروکر وجود ندارد.','There are currently no open broker positions.')}</p>}
    </>:<p className="muted">{mt5BridgeError||tx('در انتظار دریافت اولین تصویر حساب…','Waiting for the first account snapshot…')}</p>}
    <small className="muted" style={{display:'block',marginTop:12}}>{tx('این اتصال فقط اطلاعات را می‌خواند؛ ارسال سفارش، خرید، فروش یا بستن معامله از سایت غیرفعال است.','Read-only connection. Order placement, buying, selling and closing trades from this website are disabled.')}</small>
   </section>}
   <section className="dashboard-market-pulse">
    <div className="section-head"><div><span className="eyebrow">MARKET WATCH</span><h3>{tx('بازارهای زیر نظر','Markets to watch')}</h3><p>{tx('آخرین مظنه نمادهای کلیدی را ببین و با انتخاب هرکدام وارد صفحه بازار شو.','Track key market quotes and open any instrument in the markets workspace.')}</p></div><span className="live-indicator"><i/> {tx('پایش بازار','MARKET WATCH')}</span></div>
    <div className="dashboard-market-grid">
     {['OANDA:XAUUSD','FX:EURUSD','BINANCE:BTCUSDT','BINANCE:ETHUSDT'].map(code=>{const m=allMarkets.find(item=>item.symbol===code);if(!m)return null;const q=boardQuotes[code];const fresh=Boolean(q?.price&&q?.receivedAt&&!q?.stale&&Number(q?.quoteAgeSeconds||0)<=30&&Date.now()-q.receivedAt<30000);return <button type="button" className="dashboard-market-card" key={code} onClick={()=>{setSymbol(code);setTab('بازارها');}}><span className="dashboard-market-top"><b>{m.label}</b><small>{marketName(m)}</small></span><strong>{q?.price?fmt(Number(q.price)):'—'}</strong><span className={'dashboard-market-status '+(fresh?'fresh':'stale')}><i/>{fresh?tx('قیمت زنده','LIVE'):q?.price?tx('آخرین قیمت دریافت‌شده','LAST QUOTE'):boardStatuses[code]==='error'?tx('خطای دریافت داده','FEED ERROR'):tx('در انتظار دریافت قیمت','WAITING FOR QUOTE')}</span><span className="dashboard-market-spread">{q?.bid&&q?.ask?'BID '+fmt(Number(q.bid))+' · ASK '+fmt(Number(q.ask)):tx('برای مشاهده نمودار انتخاب کن','Select to open chart')}</span></button>;})}
    </div>
   </section>
   <section className="dashboard-live-markets">
    <div className="section-head"><div><span className="eyebrow">KEY INSTRUMENTS</span><h3>{tx('چهار نمودار منتخب بازار','Four key market charts')}</h3><p>{tx('طلا، یورو/دلار، بیت‌کوین و اتریوم؛ برای بررسی سریع روند قیمت.','Gold, EUR/USD, Bitcoin and Ethereum for a quick trend overview.')}</p></div><span className="data-note">TRADINGVIEW · 1H</span></div>
    <div className="dashboard-chart-grid">
     {[{symbol:'OANDA:XAUUSD',label:tx('طلای جهانی','Gold'),tone:'gold'},{symbol:'FX:EURUSD',label:'EUR/USD',tone:'fx'},{symbol:'BINANCE:BTCUSDT',label:'Bitcoin',tone:'btc'},{symbol:'BINANCE:ETHUSDT',label:'Ethereum',tone:'eth'}].map(item=><article className="panel dashboard-chart-card" key={item.symbol}><div className="dashboard-chart-heading"><span className={'dashboard-chart-mark '+item.tone}>{item.tone==='gold'?'Au':item.tone==='fx'?'€':item.tone==='btc'?'₿':'Ξ'}</span><div><b>{item.label}</b><small>{item.symbol}</small></div><span className="chart-period">1H</span></div><TradingViewWidget symbol={item.symbol} type="mini" height={205} interval="60" locale={language==='fa'?'fa':'en'}/></article>)}
    </div>
   </section>
    {trades.some(t=>['open','pending'].includes(t.statusCode))&&<section className="dashboard-open-trades panel"><div className="panel-head"><div><span className="eyebrow">LIVE POSITIONS</span><h3>{tx('چهار معامله باز / در انتظار ورود','Open & pending trades')}</h3></div><span className="data-note">{trades.filter(t=>['open','pending'].includes(t.statusCode)).length} {tx('مورد فعال','active')}</span></div><div className="dashboard-trade-grid">{trades.filter(t=>['open','pending'].includes(t.statusCode)).slice(0,4).map(t=>{const m=allMarkets.find(item=>item.label===t.symbol);const q=m?boardQuotes[m.symbol]:null;const current=Number(t.lastPrice||q?.price);return <button type="button" className="dashboard-trade-card" key={t.id} onClick={()=>{if(m)setSymbol(m.symbol);setTab('سبد معاملاتی');}}><span><b>{t.symbol}</b><small className={t.sideCode==='buy'?'up':'down'}>{t.side|| (t.sideCode==='buy'?'BUY':'SELL')}</small></span><strong>{Number.isFinite(current)&&current>0?fmt(current):'—'}</strong><small>{t.statusCode==='open'?tx('در حال اجرا','OPEN'):tx('در انتظار ورود','PENDING')} · {tx('ورود','Entry')} {fmt(Number(t.entry))}</small><small>{tx('حد ضرر','Stop')} {fmt(Number(t.stop))} · {tx('هدف اول','Target 1')} {fmt(Number(t.target1))}</small></button>;})}</div></section>}
   <div className="dashboard-columns">
    {canAccessFeature('analysis')&&<section className="panel alert-panel"><div className="panel-head"><div><span className="eyebrow">SIGNAL MONITOR</span><h3>{tx('هشدار هوشمند')}</h3></div><AlertTriangle color="#e5c16e"/></div>
     {analysis?<><div className={`signal-banner ${analysis.directionCode}`}><b>{selected.label} · {analysis.direction}</b><span>{tx('امتیاز همگرایی')} {analysis.score>0?'+':''}{analysis.score}</span></div><p>{fundamentalRisk?.blocked?tx('فیلتر ریسک بنیادی فعال است؛ تا روشن‌شدن وضعیت خبر، ورود نکن.'):analysis.tradePlan?.sideCode==='buy'?tx('شرایط خرید مشروط در حال شکل‌گیری است؛ ورود فقط پس از فعال‌شدن شرط و بررسی ریسک.'):analysis.tradePlan?.sideCode==='sell'?tx('شرایط فروش مشروط در حال شکل‌گیری است؛ ورود فقط پس از فعال‌شدن شرط و بررسی ریسک.'):tx('فعلاً سیگنال ورود کامل نیست؛ از معامله عجولانه خودداری کن.')}</p><div className="mini-levels"><span>{tx('ورود')} <b>{fmt(analysis.tradePlan?.entry)}</b></span><span>{tx('حد ضرر')} <b>{fmt(analysis.tradePlan?.stop)}</b></span><span>{tx('هدف اول')} <b>{fmt(analysis.tradePlan?.target1)}</b></span></div></>:<p className="muted">{tx('در انتظار دریافت داده معتبر بازار…')}</p>}
     <div className="panel-actions"><button className="primary" onClick={()=>setTab('تحلیل هوشمند')}>{tx('مشاهده تحلیل')}</button><button className="secondary" onClick={()=>setTab('بازارها')}>{tx('ورود به بازارها')}</button></div>
    </section>}
    <section className="panel watch-panel"><div className="panel-head"><div><span className="eyebrow">WATCHLIST</span><h3>{tx('واچ‌لیست من')}</h3></div><Star color="#e3c36a"/></div>{watchlist.slice(0,5).map(code=>{const m=allMarkets.find(x=>x.symbol===code);return m?<button className="watch-row" key={code} onClick={()=>{setSymbol(code);setTab('بازارها')}}><b>{m.label}</b><span>{marketName(m)}</span><ArrowUpRight size={15}/></button>:null;})}</section>
   </div>
   <div className="market-disclaimer">{tx('این داشبورد فقط خلاصه اطلاعات است. سیگنال‌ها قانون‌محور و غیرقطعی‌اند؛ معاملات این نسخه آزمایشی هستند و سفارش واقعی ارسال نمی‌شود.','This dashboard is a snapshot only. Signals are rule-based and uncertain; this version is paper-only and sends no live orders.')}</div>
  </div>}
  {tab==='بازارها'&&<div className="workspace-page">
   <div className="section-head"><div><h3>{tx("جست‌وجو و انتخاب بازار")}</h3><p>{tx("نماد دلخواه را جست‌وجو یا از فهرست انتخاب کن.")}</p></div><span className="data-note">{allMarkets.length} {tx('نماد فهرست‌شده')}</span></div>
   <section className="panel market-browser"><div className="search-wrap"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={language==='fa'?'جست‌وجو: BTC، طلا، EUR/USD، بیت‌کوین...':'Search: BTC, Gold, EUR/USD, Bitcoin...'}/></div><div className="category-tabs">{['همه','فارکس','فلزات','رمزارز','شاخص‌ها'].map(c=><button className={category===c?'selected':''} key={c} onClick={()=>setCategory(c)}>{tx(c)}</button>)}</div><div className="asset-list">{visible.map(m=><div key={m.symbol} className={'asset-item '+(symbol===m.symbol?'selected':'')}><button className="asset-pick" onClick={()=>setSymbol(m.symbol)}><span className="asset-symbol">{m.label}</span><span className="asset-name">{marketName(m)}</span><span className="asset-category">{tx(m.category)}</span></button><button className="watch-toggle" aria-label="افزودن به واچ‌لیست" onClick={()=>setWatchlist(w=>w.includes(m.symbol)?w.filter(x=>x!==m.symbol):[...w,m.symbol])}><Star size={15} fill={watchlist.includes(m.symbol)?'currentColor':'none'}/></button></div>)}</div>{cryptoCatalogLoading&&<p className="muted">{tx('در حال دریافت فهرست رمزارزها…','Loading crypto listings…')}</p>}{!visible.length&&!cryptoCatalogLoading&&<div className="empty">{tx("نمادی با این مشخصات پیدا نشد.")}</div>}</section>
   <MarketBoard markets={allMarkets} quotes={boardQuotes} statuses={boardStatuses} selected={symbol} onSelect={code=>setSymbol(code)} language={language}/>
   <div className="section-head chart-section-head"><div><h3>{tx('نمودار پیشرفته','Advanced Chart')} · {selected.label}</h3><p>{marketName(selected)} — {tx('منبع نمودار TradingView')}</p></div><span className="data-note live-price-note">{liveQuote&&(liveStatus==='live'||liveStatus==='closed'||liveStatus==='stale')?<>● {liveStatus==='live'?tx('زنده'):liveStatus==='closed'?tx('بازار بسته · آخرین قیمت'):tx('قیمت قدیمی · با احتیاط')} · {fmt(liveQuote.price)} · {new Date(liveQuote.time*1000).toLocaleTimeString(language==='fa'?'fa-IR':'en-US')}</>:liveStatus==='unavailable'?tx('فید زنده این نماد فعال نیست'):liveStatus==='error'?tx('خطا در اتصال زنده'):tx('در انتظار اتصال به فید زنده…')}</span></div>
   <section className="panel main-chart-panel"><div className="chart-caption"><b>{selected.label}</b><span>{tx(selected.category)}</span><span className="tv-credit">Powered by TradingView</span></div><TradingViewWidget key={symbol} symbol={symbol} type="advanced" height={520} interval={tf==='D'?'D':tf==='W'?'W':tf} locale={language==='fa'?'fa':'en'}/></section>
  </div>}
  {tab==='تحلیل هوشمند'&&<div className="workspace-page">
   <section className="panel analysis-market-picker">
    <div className="analysis-picker-heading"><div><span className="eyebrow">INSTRUMENT SELECTOR</span><h3>{tx('جست‌وجو و انتخاب بازار')}</h3><p>{tx('نماد موردنظر را انتخاب کن تا نمودار و تحلیل همان بازار نمایش داده شود.')}</p></div><span className="selected-market-chip">{selected.label}</span></div>
    <div className="analysis-picker-input"><Search size={18}/><input value={analysisMarketSearch} onFocus={()=>setAnalysisMarketOpen(true)} onChange={e=>{setAnalysisMarketSearch(e.target.value);setAnalysisMarketOpen(true);}} onKeyDown={e=>{if(e.key==='Escape')setAnalysisMarketOpen(false);if(e.key==='Enter'&&analysisMarketResults[0])chooseAnalysisMarket(analysisMarketResults[0].symbol);}} placeholder={language==='fa'?'جست‌وجوی نماد، ارز یا نام بازار…':'Search symbol, currency or market…'}/><button type="button" onClick={()=>setAnalysisMarketOpen(v=>!v)}>{analysisMarketOpen?tx('بستن','Close'):tx('انتخاب بازار','Choose market')}</button></div>
    {analysisMarketOpen&&<div className="analysis-market-results">{analysisMarketResults.map(m=><button type="button" key={m.symbol} className={m.symbol===symbol?'selected':''} onClick={()=>chooseAnalysisMarket(m.symbol)}><b>{m.label}</b><span>{marketName(m)}</span><small>{tx(m.category)}</small></button>)}{!analysisMarketResults.length&&<p className="muted">{tx('نمادی پیدا نشد.')}</p>}</div>}
   </section>

   <div className="section-head"><div><h3>{tx("تحلیل تکنیکال هوشمند")} · {selected.label}</h3><p>{tx("محاسبه شاخص‌ها از روی کندل‌های بازار؛ بدون API هوش مصنوعی و بدون سیگنال تضمینی")}</p></div><button className="refresh-btn" onClick={runAnalysis} disabled={loading}><RefreshCw size={15}/>{tx(" بروزرسانی تحلیل")}</button></div>
   <div className="section-head"><div><h3>{tx('نمودار زنده بازار')} · {selected.label}</h3><p>{marketName(selected)} · TradingView</p></div><span className="data-note live-price-note">{liveQuote&&(liveStatus==='live'||liveStatus==='closed'||liveStatus==='stale')?<>● {liveStatus==='live'?tx('زنده'):liveStatus==='closed'?tx('بازار بسته · آخرین قیمت'):tx('قیمت قدیمی · با احتیاط')} · {fmt(liveQuote.price)}</>:tx('در انتظار اتصال به فید زنده…')}</span></div>
   <section className="panel main-chart-panel analysis-chart-panel"><div className="chart-caption"><b>{selected.label}</b><span>{tx(selected.category)}</span><span className="tv-credit">TradingView</span></div><TradingViewWidget key={'analysis-'+symbol} symbol={symbol} type="advanced" height={430} interval={tf==='D'?'D':tf==='W'?'W':tf} locale={language==='fa'?'fa':'en'}/></section>
   <section className="panel analysis-panel"><div className="analysis-toolbar"><div className="timeframe-tabs">{timeframes.map(([v,label])=><button key={v} className={tf===v?'selected':''} onClick={()=>setTf(v)}>{language==='fa'?label:({'5':'5 min','15':'15 min','60':'1 hour','240':'4 hours','D':'1 day','W':'1 week'})[v]}</button>)}</div><span className="data-note">{tx(selected.kind==='crypto'?'منبع کندل: Binance Spot':'منبع کندل: Twelve Data')}</span></div>
    {loading?<div className="analysis-message"><RefreshCw className="spin"/>{tx(" در حال دریافت کندل و محاسبه شاخص‌ها…")}</div>:error?<div className="analysis-error"><b>{tx("تحلیل محاسباتی فعلاً در دسترس نیست")}</b><p>{error}</p></div>:analysis&&<><div className="signal-summary"><div className="signal-icon"><SignalIcon size={25}/></div><div><small>{tx('جمع‌بندی قواعد تکنیکال')} · {analysis.count} {tx('کندل')}</small><h3>{analysis.direction}</h3></div><div className="score">{tx("امتیاز همگرایی ")}<b>{analysis.score>0?'+':''}{analysis.score}</b>{tx(" از ۵")}</div></div><div className="indicator-grid">{[['قیمت آخرین کندل',fmt(analysis.last)],['RSI (14)',fmt(analysis.rsi)],['EMA 20',fmt(analysis.ema20)],['EMA 50',fmt(analysis.ema50)],[`EMA ${analysis.emaLongPeriod||200}`,fmt(analysis.ema200)],['MACD',fmt(analysis.macd)],['ATR (14)',fmt(analysis.atr)],['قدرت روند ADX',fmt(analysis.adx)],['حمایت تقریبی',fmt(analysis.support)],['مقاومت تقریبی',fmt(analysis.resistance)]].map(([k,v])=><div className="indicator" key={k}><small>{tx(k)}</small><b>{v}</b></div>)}</div><div className="analysis-reasons"><b>{tx("دلایل محاسباتی")}</b>{analysis.reasons.map((r,i)=><p key={i}>• {r}</p>)}</div><div className="data-timestamp"><Clock3 size={14}/> {tx('زمان آخرین کندل:')} {new Date(analysis.updatedAt).toLocaleString(language==='fa'?'fa-IR':'en-US')} · {tx('دریافت صفحه:')} {updated?.toLocaleTimeString(language==='fa'?'fa-IR':'en-US')}</div></>}
   </section>
   <AIAnalysisPanel selected={selected} tf={tf} analysis={analysis} fundamentalRisk={fundamentalRisk} fundamentalContext={fundamentalContext} language={language} authUser={authUser} authLoading={authLoading} onExecute={addTrade}/>
   <FundamentalPanel selected={selected} onRiskChange={setFundamentalRisk} onContextChange={setFundamentalContext} language={language}/>
   <IntegratedAnalysis selected={selected} symbol={selected.label} analysis={analysis} fundamentalRisk={fundamentalRisk} fundamentalContext={fundamentalContext} language={language}/>
   <details open className="legacy-analysis-toggle">
    <summary><span><b>{tx('تحلیل تکمیلی و گزارش محاسباتی','Supplementary quantitative analysis')}</b><small>{tx('این گزارش، تحلیل محاسباتی مستقل و مکمل تحلیل هوشمند است و شاخص‌ها و قواعد تکنیکال را جداگانه نمایش می‌دهد.','This independent quantitative report complements the AI review and presents technical indicators and rule-based findings separately.')}</small></span><span className="legacy-analysis-chevron">⌄</span></summary>
    <div className="legacy-analysis-content">
     <AlgorithmicReport selected={selected} tf={tf} analysis={analysis} fundamentalRisk={fundamentalRisk} accountBalance={risk.balance} riskPercent={risk.percent} orderAmount={orderAmount} onOrderAmountChange={setOrderAmount} onExecute={addTrade} quoteToUsd={usdPerQuoteUnit(quoteCurrencyFor(selected),boardQuotes)} quoteCurrency={quoteCurrencyFor(selected)} language={language}/>
    </div>
   </details>
  <details className="calculator-disclosure">
   <summary><span><b>{tx('ماشین‌حساب حجم و ریسک معامله','Position size & risk calculator')}</b><small>{tx('برای محاسبه حجم، حد ضرر و سود احتمالی باز کن.','Open to calculate position size, stop loss and potential P&L.')}</small></span><span className="calculator-disclosure-chevron">⌄</span></summary>
   <div className="calculator-disclosure-content"><PositionRiskCalculator selected={selected} analysis={analysis} liveQuote={liveQuote} quoteToUsd={usdPerQuoteUnit(quoteCurrencyFor(selected),boardQuotes)} language={language}/></div>
  </details>
  </div>}
  {tab==='سبد معاملاتی'&&<div className="workspace-page">
   <section className="welcome compact-welcome"><div><span className="eyebrow">PAPER PORTFOLIO / MULTI-ASSET MONITOR</span><h2>{tx('سبد معاملاتی')}</h2><p>{tx('پایش مستقل تمام نمادهای فعال؛ ورود، حد ضرر، اهداف، اندازه موقعیت و سود و زیان آزمایشی.')}</p></div><div className="welcome-icon"><BriefcaseBusiness size={34}/></div></section>
   <div className="summary-grid portfolio-summary">
    <article className="summary-card"><small>{tx('ارزش کل سبد')}</small><b>{fmt(portfolioStats.equity)} $</b><span>{tx('موجودی مبنا + سود و زیان')}</span></article>
    <article className={`summary-card ${portfolioStats.floating>=0?'pnl-positive':'pnl-negative'}`}><small>{tx('سود و زیان شناور')}</small><b>{portfolioStats.floating>=0?'+':''}{fmt(portfolioStats.floating)} $</b><span>{tx('به‌روزرسانی با قیمت زنده')}</span></article>
    <article className={`summary-card ${portfolioStats.realized>=0?'pnl-positive':'pnl-negative'}`}><small>{tx('سود و زیان تحقق‌یافته')}</small><b>{portfolioStats.realized>=0?'+':''}{fmt(portfolioStats.realized)} $</b><span>{tx('معاملات بسته‌شده')}</span></article>
    <article className={`summary-card ${portfolioStats.realizedToday>=0?'pnl-positive':'pnl-negative'}`}><small>{tx('سود و زیان تحقق‌یافته امروز')}</small><b>{portfolioStats.realizedToday>=0?'+':''}{fmt(portfolioStats.realizedToday)} $</b><span>{tx('بر اساس زمان بسته‌شدن')}</span></article>
    <article className="summary-card"><small>{tx('در انتظار ورود')}</small><b>{portfolioStats.pending}</b><span>{tx('سفارش‌های شرطی')}</span></article>
    <article className="summary-card"><small>{tx('موقعیت باز')}</small><b>{portfolioStats.open}</b><span>{tx('در حال اجرا')}</span></article>
   </div>
   <div className="panel portfolio-panel"><div className="panel-head"><div><span className="eyebrow">POSITIONS & CONDITIONAL ORDERS</span><h3>{tx('موقعیت‌ها و سفارش‌های شرطی')}</h3></div><span className="data-note">{tx('پایش رویدادمحور قیمت از فید بازار')}</span></div>
      {trades.length ? <div className="portfolio-list">
       {trades.map(t => {
        const mark=Number(paperLivePrices[t.symbol]??t.lastPrice);
        const pnl=t.statusCode==='open'&&Number.isFinite(mark)&&mark>0&&t.quoteToUsdAtEntry!=null&&Number.isFinite(Number(t.quoteToUsdAtEntry))
          ? (t.sideCode==='buy'?mark-t.entry:t.entry-mark)*(t.units||1)*Number(t.quoteToUsdAtEntry)
          : t.statusCode==='closed'&&t.pnl!=null&&Number.isFinite(Number(t.pnl)) ? Number(t.pnl) : null;
        return <article className="portfolio-position" key={t.id}>
         <div className="position-title">
          <b>{t.symbol}</b><span className={t.sideCode==='sell'?'down':'up'}>{t.side}</span>
          <span className={t.statusCode==='open'?'positive':t.statusCode==='pending'?'pending':'muted'}>{t.statusCode==='open'?tx('در حال اجرا'):t.statusCode==='pending'?tx('در انتظار ورود'):t.statusCode==='expired'?tx('منقضی'):tx(t.status||'بسته‌شده')}</span>
          <span className={pnl==null?'muted':pnl>=0?'positive':'down'}>{tx('سود و زیان شناور')}: {pnl==null?'—':fmt(pnl)+' $'}</span>
         </div>
         <div className="position-levels">
          <span>{tx('ورود')}<b>{fmt(t.entry??t.price)}</b></span><span>{tx('حد ضرر')}<b>{fmt(t.stop)}</b></span><span>{tx('هدف اول')}<b>{fmt(t.target1)}</b></span><span>{tx('هدف دوم')}<b>{fmt(t.target2)}</b></span><span>{tx('آخرین قیمت')}<b>{Number.isFinite(mark)?fmt(mark):'—'}</b></span><span>{tx('ریسک اولیه')}<b>{fmt(t.riskCash||0)} $</b></span>
         </div>
         <div className="position-footer">
          <small>{tx('ثبت')}: {new Date(t.time).toLocaleString(language==='fa'?'fa-IR':'en-US')} · {t.timeframe||'60'}m {t.target1Reached?' · '+tx('هدف اول لمس شد'):''}</small>
          {['open','pending'].includes(t.statusCode)&&<button className="secondary small-button" onClick={()=>setTrades(old=>old.map(x=>{if(x.id!==t.id)return x;const exit=Number(paperLivePrices[x.symbol]??x.lastPrice)||null;const quoteResult=exit?(x.sideCode==='buy'?exit-x.entry:x.entry-exit)*(x.units||1):0;const result=Number.isFinite(Number(x.quoteToUsdAtEntry))?quoteResult*Number(x.quoteToUsdAtEntry):null;return {...x,statusCode:'closed',status:'بسته‌شده دستی',exitPrice:exit,pnl:result,closedAt:new Date().toISOString()};}))}>{tx('بستن آزمایشی')}</button>}
         </div>
        </article>;
       })}
      </div> : <div className="empty">{tx('سبد خالی است')} — {tx('برای ساخت برنامه، به بخش تحلیل هوشمند برو.')}</div>}
   </div>
   <p className="muted">{tx('قیمت نمادهای دارای موقعیت فعال از جریان داده بازار دریافت می‌شود؛ در صورت قطع فید، وضعیت اتصال ممکن است تغییر کند. اگر تب یا مرورگر بسته باشد پایش و اعلان تضمین‌شده نیست؛ هیچ سفارش واقعی به بروکر ارسال نمی‌شود.')}</p>
  </div>}
  {tab==='تاریخچه معاملات'&&<div className="workspace-page"><div className="section-head"><div><h3>{tx('تاریخچه معاملات')}</h3><p>{tx('تمام برنامه‌ها، نتایج حد ضرر و اهداف و معاملات بسته‌شده آزمایشی.')}</p></div><span className="data-note">{trades.length} {tx('کل برنامه‌ها')}</span></div><section className="panel signal-performance"><div className="panel-head"><div><span className="eyebrow">SIGNAL OUTCOME TRACKER</span><h3>{tx('ارزیابی عملکرد سیگنال‌ها')}</h3></div><span className="data-note">{signalHistory.length} {tx('سیگنال ثبت‌شده')}</span></div><div className="summary-grid"><article className="summary-card"><small>{tx('سیگنال‌های ارزیابی‌شده')}</small><b>{signalHistory.filter(s=>s.status==='resolved').length}</b></article><article className="summary-card"><small>{tx('موفقیت تا هدف دوم')}</small><b>{(()=>{const done=signalHistory.filter(s=>s.status==='resolved'&&['win','loss'].includes(s.outcome));return done.length?((done.filter(s=>s.outcome==='win').length/done.length)*100).toFixed(1)+'%':'—';})()}</b></article><article className="summary-card"><small>{tx('حد ضرر / سربه‌سر')}</small><b>{signalHistory.filter(s=>s.status==='resolved'&&['loss','breakeven_after_partial'].includes(s.outcome)).length}</b></article><article className="summary-card"><small>{tx('در انتظار نتیجه')}</small><b>{signalHistory.filter(s=>['pending','open','partial'].includes(s.status)).length}</b></article></div><p className="muted">{tx('فقط سیگنال‌های خرید و فروش محاسباتی ثبت می‌شوند. ارزیابی با کندل‌های بعدی انجام می‌شود؛ اگر حدضرر و هدف در یک کندل لمس شوند، برای جلوگیری از خوش‌بینی حدضرر مقدم فرض می‌شود. نتایج محلی همین مرورگر هستند و نرخ برد، تضمین عملکرد آینده نیست.')}</p><div className="trade-row trade-header"><span>{tx('نماد / جهت')}</span><span>{tx('ورود')}</span><span>{tx('حد ضرر')}</span><span>{tx('هدف دوم')}</span><span>{tx('نتیجه')}</span><span>{tx('تایم‌فریم')}</span></div>{signalHistory.length?signalHistory.slice(0,30).map(s=><div className="trade-row" key={s.key}><b>{s.symbol} · {s.side}</b><span>{fmt(s.entry)}</span><span>{fmt(s.stop)}</span><span>{fmt(s.target2)}</span><span>{s.status==='pending'?tx('در انتظار ورود'):s.status==='open'?tx('ورود فعال شد'):s.status==='partial'?tx('هدف اول؛ سربه‌سر'):s.outcome==='win'?tx('هدف دوم · موفق'):s.outcome==='loss'?tx('حد ضرر · ناموفق'):s.outcome==='breakeven_after_partial'?tx('سربه‌سر پس از هدف اول'):tx('منقضی')}</span><span>{s.timeframe}</span></div>):<div className="empty">{tx('هنوز سیگنال قابل ارزیابی ثبت نشده است.')}</div>}</section><section className="panel trades"><div className="trade-row trade-header"><span>{tx('نماد / جهت')}</span><span>{tx('ورود')}</span><span>{tx('حد ضرر')}</span><span>{tx('هدف اول')}</span><span>{tx('هدف دوم')}</span><span>{tx('وضعیت')}</span></div>{trades.length?trades.map(t=><div className="trade-row" key={t.id}><b>{t.symbol} · {t.side}</b><span>{fmt(t.entry??t.price)}</span><span>{fmt(t.stop)}</span><span>{fmt(t.target1)}</span><span>{fmt(t.target2)}</span><span className={t.statusCode==='closed'?'positive':''}>{t.statusCode==='pending'?tx('در انتظار ورود'):t.statusCode==='open'?tx('در حال اجرا'):t.statusCode==='expired'?tx('منقضی'):tx(t.status||'بسته‌شده')}</span></div>):<div className="empty">{tx('هنوز معامله مجازی ثبت نشده است.')}</div>}</section></div>}
  {tab==='تقویم اقتصادی'&&<div className="workspace-page"><FundamentalPanel selected={selected} onRiskChange={setFundamentalRisk} onContextChange={setFundamentalContext} language={language}/></div>}
  {tab==='مدیریت ریسک'&&<div className="workspace-page"><section className="panel risk-workspace"><div className="panel-head"><div><span className="eyebrow">RISK MANAGEMENT / POSITION SIZING</span><h3>{tx("ماشین‌حساب حجم معامله")}</h3></div><ShieldCheck color="#50d6ae"/></div><div className="risk-inputs"><label>{tx("موجودی حساب ($)")}<input type="number" min="1" value={risk.balance} onChange={e=>setRisk({...risk,balance:e.target.value})}/></label><label>{tx("ریسک (%)")}<input type="number" min="0.1" max="5" step="0.1" value={risk.percent} onChange={e=>setRisk({...risk,percent:e.target.value})}/></label><label>{tx("قیمت ورود")}<input type="number" value={risk.entry} onChange={e=>setRisk({...risk,entry:e.target.value})} placeholder="Entry"/></label><label>{tx("حد ضرر")}<input type="number" value={risk.stop} onChange={e=>setRisk({...risk,stop:e.target.value})} placeholder="Stop"/></label></div><div className="risk-result"><span>{tx("مبلغ ریسک مجاز")}</span><b>{fmt(riskAmount)} $</b></div><div className="risk-result"><span>{tx("حجم تقریبی بر حسب واحد دارایی")}</span><b>{positionSize?fmt(positionSize):'—'}</b></div><div className="risk-result"><span>{tx("ارزش اسمی تقریبی موقعیت")}</span><b>{positionSize&&Number(risk.entry)>0?fmt(positionSize*Number(risk.entry)):'—'} $</b></div><small className="muted">{tx("محاسبه واحدی بر اساس فاصله قیمت ورود تا حد ضرر است؛ برای فارکس و CFD، ارزش پیپ، ارز پایه حساب، اندازه قرارداد، لوریج و مشخصات بروکر باید جداگانه لحاظ شود.")}</small></section>
   <section className="panel risk-workspace"><div className="panel-head"><div><span className="eyebrow">PORTFOLIO GUARDRAILS</span><h3>{tx('حدود ایمنی حساب آزمایشی')}</h3></div><ShieldCheck/></div><div className="risk-inputs"><label>{tx('سقف ضرر روزانه (%)')}<input type="number" min="0.5" max="20" step=".5" value={riskLimits.maxDailyLoss} onChange={e=>setRiskLimits({...riskLimits,maxDailyLoss:Number(e.target.value)})}/></label><label>{tx('سقف ریسک باز (%)')}<input type="number" min=".5" max="20" step=".5" value={riskLimits.maxOpenRisk} onChange={e=>setRiskLimits({...riskLimits,maxOpenRisk:Number(e.target.value)})}/></label><label>{tx('حداکثر موقعیت هم‌زمان')}<input type="number" min="1" max="20" value={riskLimits.maxPositions} onChange={e=>setRiskLimits({...riskLimits,maxPositions:Number(e.target.value)})}/></label></div><div className="risk-result"><span>{tx('ریسک برنامه‌های فعال')}</span><b>{fmt(trades.filter(t=>['pending','open'].includes(t.statusCode)).reduce((sum,t)=>sum+(Number(t.riskCash)||0),0))} $</b></div><div className="risk-result"><span>{tx('سقف تعداد موقعیت')}</span><b>{riskLimits.maxPositions}</b></div><small className="muted">{tx('سقف تعداد موقعیت و ریسک اولیه در ثبت برنامه آزمایشی کنترل می‌شود. سقف ضرر روزانه در این نسخه هشدار/تنظیم حفاظتی است و هنوز قفل سمت سرور یا بروکر ندارد.')}</small></section></div>}
  {tab==='اسکنر هوشمند'&&<div className="workspace-page"><div className="section-head"><div><h3>{tx('اسکنر هوشمند بازار')}</h3><p>{tx('بررسی چندبازاری با روند، ADX، ساختار قیمت و تأیید تایم‌فریم بالاتر؛ اسکن مرحله‌ای برای رعایت سقف منبع داده.')}</p></div><button className={scannerAutoEnabled?"paper-execute":"secondary small-button"} onClick={()=>{if(scannerAutoEnabled){setScannerAutoEnabled(false);setNotice("معامله‌گر هوشمند متوقف شد.");}else{setScannerAutoEnabled(true);runScanner();}}} disabled={scannerLoading}>{scannerAutoEnabled?"توقف معامله‌گر هوشمند":"فعال‌سازی معامله‌گر هوشمند"}</button><button className="refresh-btn" onClick={runScanner} disabled={scannerLoading}>{scannerLoading?<RefreshCw className="spin" size={15}/>:<Radar size={15}/>} {scannerLoading?tx('در حال اسکن بازارها…'):scannerOffset>0?tx('اسکن ۶ نماد بعدی','Scan next 6 markets'):tx('شروع اسکن بازارها')}</button></div><div className="panel portfolio-panel"><div className="panel-head"><h3>{tx('نتیجه اسکن')} · {scannerResults.length}</h3><span className="data-note">{tx('تایم‌فریم')} · {tf}</span>{scannerResults.length>0&&<button className="secondary small-button" onClick={reviewScannerWithAI} disabled={scannerAiLoading||scannerLoading}>{scannerAiLoading?tx('در حال بررسی AI…','AI reviewing…'):tx('بررسی هوشمند فرصت‌های برتر','AI review top setups')}</button>}</div>{scannerAiError&&<p className="analysis-error">{scannerAiError}</p>}{scannerAiReport&&<section className="risk-workspace" style={{marginBottom:16}}><div className="panel-head"><h3>{tx('جمع‌بندی هوش مصنوعی اسکنر','AI scanner synthesis')}</h3><span className="data-note">{tx('بررسی کمکی؛ نه سیگنال مستقل','Advisory review; not a standalone signal')}</span></div><p>{scannerAiReport.executive_summary}</p><div className="position-levels"><span>{tx('سناریوی صعودی')}<b>{scannerAiReport.bull_case}</b></span><span>{tx('سناریوی نزولی')}<b>{scannerAiReport.bear_case}</b></span><span>{tx('ریسک نوسان')}<b>{scannerAiReport.volatility_risk}</b></span><span>{tx('ابطال سناریو')}<b>{scannerAiReport.invalidation}</b></span><span>{tx('چه چیزی را زیر نظر بگیریم')}<b>{scannerAiReport.what_to_watch}</b></span></div><small className="muted">{tx('هوش مصنوعی فقط داده‌های محاسباتی ارسال‌شده را تفسیر می‌کند؛ خبر زنده و داده بنیادی در این درخواست ارائه نشده و مدل اجازه تغییر سطوح قیمت را ندارد.','AI interprets only supplied calculations; no live news or fundamental feed is included, and the model cannot alter price levels.')}</small></section>}{scannerError&&<p className="analysis-error">{scannerError}</p>}{scannerLoading&&<p className="analysis-message"><RefreshCw className="spin"/> {tx('در حال اسکن بازارها…')}</p>}{scannerDiagnostics.length>0&&<section className="risk-workspace" style={{marginBottom:14}}><div className="panel-head"><h3>{tx('گزارش علت رد معاملات هوشمند','Smart trader rejection report')}</h3><span className="data-note">{scannerDiagnostics.length} {tx('نماد دارای مانع','symbols with blockers')}</span></div><div className="scanner-list">{scannerDiagnostics.map(item=><article className="portfolio-position" key={item.label}><div><b>{item.label}</b><small className="muted"> · {tx('امتیاز کیفیت','Quality score')}: {item.qualityScore}</small></div><ul>{item.reasons.map((reason,index)=><li key={index}>{reason}</li>)}</ul></article>)}</div><small className="muted">{tx('این گزارش فقط علت عبور نکردن از فیلترهای معامله‌گر آزمایشی را نشان می‌دهد؛ به‌معنای پیش‌بینی قطعی بازار نیست.','This report explains paper-trader filters only; it is not a market prediction.')}</small></section>}{scannerResults.length>0&&<><div className="summary-grid" style={{marginBottom:14}}>{[[tx('فرصت‌های تأییدشده'),scannerResults.filter(r=>r.actionable).length],[tx('در انتظار / حذف‌شده'),scannerResults.filter(r=>!r.actionable).length],[tx('نمادهای بررسی‌شده'),scannerResults.length]].map(([label,value])=><article className="summary-card" key={label}><small>{label}</small><b>{value}</b></article>)}</div><div className="scanner-list">{scannerResults.map(r=><article className="portfolio-position" key={r.symbol}><div className="position-title"><b>{r.label}</b><span className={r.actionable?'positive':'muted'}>{r.actionable?tx('فرصت قابل بررسی'):tx('فعلاً صبر')}</span><span>{tx('کیفیت همگرایی')} {r.qualityScore}/100</span><span>ADX {fmt(r.adx)}</span></div><div className="position-levels"><span>{tx('آخرین قیمت')}<b>{fmt(r.last)}</b></span><span>{tx('روند')}<b>{r.direction}</b></span><span>{tx('تأیید تایم‌فریم بالاتر')}<b>{r.higherTimeframeDirection||'—'}</b></span><span>{tx('ساختار قیمت')}<b>{tx(r.structure.label)}</b></span><span>{tx('پیشنهاد')}<b>{r.tradePlan.side}</b></span><span>{tx('ورود')}<b>{fmt(r.tradePlan.entry)}</b></span><span>{tx('حد ضرر')}<b>{fmt(r.tradePlan.stop)}</b></span><span>{tx('هدف دوم')}<b>{fmt(r.tradePlan.target2)}</b></span><span>{tx('ریسک تقریبی با سفارش ۱۰۰۰ دلاری')}<b>{r.actionable&&Number(r.tradePlan.entry)>0?fmt(1000*Math.abs(Number(r.tradePlan.entry)-Number(r.tradePlan.stop))/Number(r.tradePlan.entry))+' $':'—'}</b></span></div></article>)}</div></>}{!scannerLoading&&!scannerResults.length&&!scannerError&&<div className="empty">{tx('برای شروع، اسکن بازارها را بزن.')}</div>}</div><small className="muted">{tx('اسکن به‌صورت دستی اجرا می‌شود تا درخواست‌های غیرضروری به منبع داده ارسال نشود. نمادهایی که فید یا تاریخچه کافی ندارند از نتایج حذف می‌شوند.')}</small></div>}
  {tab==='بک‌تست'&&<div className="workspace-page"><div className="section-head"><div><h3>{tx('بک‌تست استراتژی روی داده تاریخی')} · {selected.label}</h3><p>{tx('ارزیابی قواعد ورود و خروج روی کندل‌های دریافت‌شده، با کارمزد تقریبی مبتنی بر ATR و فرض اجرای محافظه‌کارانه.')}</p></div><button className="refresh-btn" onClick={executeBacktest} disabled={backtestLoading||backtestDataLoading||backtestCandles.length<120||backtestHigherCandles.length<60}>{backtestLoading||backtestDataLoading?<RefreshCw className="spin" size={15}/>:<FlaskConical size={15}/>} {backtestDataLoading?tx('دریافت تاریخچه بازار…'):tx('اجرای بک‌تست')}</button></div><section className="panel risk-workspace"><div className="position-title"><b>{tx('دوره داده')}</b><span>{backtestDataLoading?tx('در حال دریافت داده…'):backtestCandles.length+' candles'} · {backtestCandles[0]?.time?new Date(backtestCandles[0].time*1000).toLocaleDateString():'—'} → {backtestCandles.at(-1)?.time?new Date(backtestCandles.at(-1).time*1000).toLocaleDateString():'—'}</span><span>{tx('تایم‌فریم')} {tf}</span></div><div className="risk-result"><span>{tx('سرمایه اولیه')}</span><b>{fmt(Number(risk.balance)||10000)} $</b></div><div className="risk-result"><span>{tx('ریسک هر معامله')}</span><b>{risk.percent}%</b></div>{backtestResult&&<><div className="summary-grid" style={{marginTop:16}}>{[[tx('بازده کل'),fmt(backtestResult.returnPct)+'%'],[tx('سود خالص'),fmt(backtestResult.netProfit)+' $'],[tx('نرخ برد'),fmt(backtestResult.winRate)+'%'],[tx('تعداد معاملات'),backtestResult.trades],[tx('حداکثر افت سرمایه'),fmt(backtestResult.maxDrawdown)+'%'],[tx('ضریب سود'),backtestResult.profitFactor==null?'∞':fmt(backtestResult.profitFactor)],[tx('میانگین هر معامله'),fmt(backtestResult.expectancy)+' $'],[tx('موجودی نهایی'),fmt(backtestResult.finalBalance)+' $']].map(([label,value])=><article className="summary-card" key={label}><small>{label}</small><b>{value}</b></article>)}</div><h3 style={{marginTop:20}}>{tx('معاملات اخیر')}</h3><div className="scanner-list">{backtestResult.history.slice(-12).reverse().map((t,i)=><div className="trade-row" key={i}><b>{t.side}</b><span>{fmt(t.entry)}</span><span>{fmt(t.exit)}</span><span>{fmt(t.pnl)} $</span><span>{t.reason}</span></div>)}</div></>}</section><small className="muted">{tx('این بک‌تست از همان قواعد تحلیل چندتایم‌فریمی نسخه فعلی استفاده می‌کند و روی تاریخچه محدود فید فعلی اجرا می‌شود؛ اسپرد و لغزش با تقریب ATR مدل شده‌اند و سوآپ، کمیسیون دقیق بروکر و اجرای لحظه‌ای در آن نیست. فرض شده اگر حد ضرر و هدف در یک کندل لمس شوند، حد ضرر زودتر اجرا شده است. نتایج تضمین‌کننده عملکرد آینده نیستند.')}</small></div>}
  {tab==='هشدارها'&&<div className="workspace-page"><section className="panel risk-workspace"><div className="panel-head"><div><span className="eyebrow">ALERT CENTER</span><h3>{tx('اعلان‌های معاملاتی')}</h3></div><BellRing/></div><p>{tx('اعلان هنگام فعال‌شدن برنامه ورود، رسیدن به هدف اول، حد ضرر یا بسته‌شدن موقعیت آزمایشی.')}</p><div className="risk-result"><span>{tx('وضعیت اعلان مرورگر')}</span><b>{alertsEnabled&&typeof window!=='undefined'&&'Notification'in window&&Notification.permission==='granted'?tx('اعلان‌ها فعال هستند'):tx('غیرفعال')}</b></div><button className="paper-execute" onClick={enableAlerts}>{tx('فعال‌سازی اعلان موبایل')}</button><small className="muted">{tx('در اندروید، اعلان وب به اجازه مرورگر نیاز دارد. صفحه باید باز یا در پس‌زمینه فعال بماند؛ برای اعلان قابل‌اعتماد هنگام بسته‌بودن کامل سایت، سرویس Push و Worker سمت سرور لازم است که هنوز پیکربندی نشده است.')}</small></section></div>}
  <div className="market-disclaimer">{tx('این ابزار پیش‌بینی قطعی یا توصیه خریدوفروش نیست. امتیاز همگرایی، احتمال موفقیت معامله نیست. داده‌های محاسباتی از Worker بازار دریافت می‌شوند؛ نمودار و اخبار/تقویم از ویجت‌های TradingView نمایش داده می‌شوند. دسترس‌پذیری و تأخیر تابع ارائه‌دهنده است.','This tool is not a guaranteed prediction or investment recommendation. Confluence score is not a probability of success. Market data, chart, news and calendar availability and latency depend on their providers.')}</div>
  {tab==='راهنما و آموزش'&&<EducationCenter language={language}/>}
  {tab==='اشتراک'&&<SubscriptionCenter user={authUser} language={language}/>}
  {tab==='مدیریت کاربران'&&isOwner&&<AccessAdmin language={language}/>}
  {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}　×</div>}<footer>FOREX INTELLIGENCE <span>{tx("نسخه تحلیلی · معاملات واقعی غیرفعال")}</span></footer>
 </main>
 {login&&<div className="modal-backdrop" onClick={()=>setLogin(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={authMode==='signin'?signIn:e=>{e.preventDefault();signUp();}}><button type="button" className="close" onClick={()=>setLogin(false)}><X/></button><h2>{authMode==='signin'?tx("ورود به حساب کاربری","Sign in") : tx("ساخت حساب رایگان","Create free account")}</h2><p>{authMode==='signin'?tx("برای ورود، اطلاعات حساب خود را وارد کن.","Enter your account details to sign in.") : tx("برای ساخت حساب رایگان، اطلاعات زیر را تکمیل کن.","Complete the details below to create your free account.")}</p>{authMode==='signup'&&<label>{tx("نام نمایشی","Display name")}<input type="text" autoComplete="name" maxLength="80" required value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>}<label>{tx("ایمیل","Email")}<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{tx("رمز عبور","Password")}<input type="password" autoComplete={authMode==='signin'?'current-password':'new-password'} minLength="8" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{authMode==='signup'&&<><section style={{marginTop:14,padding:12,border:"1px solid var(--border, #334155)",borderRadius:12,maxHeight:190,overflowY:"auto",fontSize:12,lineHeight:1.9}}><b>{tx("خلاصه قوانین و شرایط استفاده","Terms of use summary")}</b><p>{tx("این پلتفرم صرفاً ابزار آموزشی و تحلیلی است و توصیه شخصی سرمایه‌گذاری یا تضمین سود ارائه نمی‌کند. بازارهای مالی پرریسک‌اند و تصمیم‌های معاملاتی بر عهده کاربر است. داده‌ها و تحلیل‌ها ممکن است ناقص، دارای تأخیر یا خطا باشند. معاملات آزمایشی سفارش واقعی به بروکر ارسال نمی‌کنند. کاربر مسئول امنیت حساب و استفاده قانونی از خدمات است. اطلاعات حساب طبق سیاست‌های سرویس‌های زیرساختی پردازش می‌شود؛ پیش از راه‌اندازی عمومی باید سیاست حریم خصوصی کامل و مستقل منتشر شود.","This platform provides educational and analytical tools, not personalized investment advice or guaranteed returns. Financial markets are risky and trading decisions remain the user's responsibility. Data and analysis may be incomplete, delayed or inaccurate. Paper trading does not send real broker orders. Users are responsible for account security and lawful use. Account data is processed by infrastructure providers; a complete standalone privacy policy should be published before public launch.")}</p><p>{tx("با ساخت حساب، نسخه قوانین ۲۰۲۶-۱۲-۱۹ را می‌پذیری.","Creating an account means accepting terms version 2026-12-19.")}</p></section><label style={{display:"flex",alignItems:"flex-start",gap:9,marginTop:10,fontSize:13,lineHeight:1.8}}><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)} style={{width:18,height:18,marginTop:3,flex:"0 0 auto"}}/><span>{tx("قوانین و شرایط استفاده را مطالعه کردم و می‌پذیرم. پذیرش الزامی است.","I have read and accept the terms of use. Required.")}</span></label></>}<div className="auth-actions"><button className="primary" type="submit">{authMode==='signin'?tx("ورود امن","Secure sign in"):tx("ساخت حساب رایگان","Create free account")}</button><button className="secondary" type="button" onClick={()=>{setAuthMode(authMode==='signin'?'signup':'signin');setNotice('');}}>{authMode==='signin'?tx("حساب نداری؟ ثبت‌نام رایگان","Need an account? Sign up"):tx("قبلاً حساب ساخته‌ای؟ ورود","Already registered? Sign in")}</button></div>{notice&&<p className="analysis-error" style={{marginTop:14}}>{notice}</p>}</form></div>}
 </div>;
}
:'—'}</b></span><span>{tx('سود تقریبی تا هدف دوم')}<b>{r.actionable&&Number(r.tradePlan.entry)>0?fmt(1000*Math.abs(Number(r.tradePlan.target2)-Number(r.tradePlan.entry))/Number(r.tradePlan.entry))+' </article>)}</div></>}{!scannerLoading&&!scannerResults.length&&!scannerError&&<div className="empty">{tx('برای شروع، اسکن بازارها را بزن.')}</div>}</div><small className="muted">{tx('اسکن به‌صورت دستی اجرا می‌شود تا درخواست‌های غیرضروری به منبع داده ارسال نشود. نمادهایی که فید یا تاریخچه کافی ندارند از نتایج حذف می‌شوند.')}</small></div>}
  {tab==='بک‌تست'&&<div className="workspace-page"><div className="section-head"><div><h3>{tx('بک‌تست استراتژی روی داده تاریخی')} · {selected.label}</h3><p>{tx('ارزیابی قواعد ورود و خروج روی کندل‌های دریافت‌شده، با کارمزد تقریبی مبتنی بر ATR و فرض اجرای محافظه‌کارانه.')}</p></div><button className="refresh-btn" onClick={executeBacktest} disabled={backtestLoading||backtestDataLoading||backtestCandles.length<120||backtestHigherCandles.length<60}>{backtestLoading||backtestDataLoading?<RefreshCw className="spin" size={15}/>:<FlaskConical size={15}/>} {backtestDataLoading?tx('دریافت تاریخچه بازار…'):tx('اجرای بک‌تست')}</button></div><section className="panel risk-workspace"><div className="position-title"><b>{tx('دوره داده')}</b><span>{backtestDataLoading?tx('در حال دریافت داده…'):backtestCandles.length+' candles'} · {backtestCandles[0]?.time?new Date(backtestCandles[0].time*1000).toLocaleDateString():'—'} → {backtestCandles.at(-1)?.time?new Date(backtestCandles.at(-1).time*1000).toLocaleDateString():'—'}</span><span>{tx('تایم‌فریم')} {tf}</span></div><div className="risk-result"><span>{tx('سرمایه اولیه')}</span><b>{fmt(Number(risk.balance)||10000)} $</b></div><div className="risk-result"><span>{tx('ریسک هر معامله')}</span><b>{risk.percent}%</b></div>{backtestResult&&<><div className="summary-grid" style={{marginTop:16}}>{[[tx('بازده کل'),fmt(backtestResult.returnPct)+'%'],[tx('سود خالص'),fmt(backtestResult.netProfit)+' $'],[tx('نرخ برد'),fmt(backtestResult.winRate)+'%'],[tx('تعداد معاملات'),backtestResult.trades],[tx('حداکثر افت سرمایه'),fmt(backtestResult.maxDrawdown)+'%'],[tx('ضریب سود'),backtestResult.profitFactor==null?'∞':fmt(backtestResult.profitFactor)],[tx('میانگین هر معامله'),fmt(backtestResult.expectancy)+' $'],[tx('موجودی نهایی'),fmt(backtestResult.finalBalance)+' $']].map(([label,value])=><article className="summary-card" key={label}><small>{label}</small><b>{value}</b></article>)}</div><h3 style={{marginTop:20}}>{tx('معاملات اخیر')}</h3><div className="scanner-list">{backtestResult.history.slice(-12).reverse().map((t,i)=><div className="trade-row" key={i}><b>{t.side}</b><span>{fmt(t.entry)}</span><span>{fmt(t.exit)}</span><span>{fmt(t.pnl)} $</span><span>{t.reason}</span></div>)}</div></>}</section><small className="muted">{tx('این بک‌تست از همان قواعد تحلیل چندتایم‌فریمی نسخه فعلی استفاده می‌کند و روی تاریخچه محدود فید فعلی اجرا می‌شود؛ اسپرد و لغزش با تقریب ATR مدل شده‌اند و سوآپ، کمیسیون دقیق بروکر و اجرای لحظه‌ای در آن نیست. فرض شده اگر حد ضرر و هدف در یک کندل لمس شوند، حد ضرر زودتر اجرا شده است. نتایج تضمین‌کننده عملکرد آینده نیستند.')}</small></div>}
  {tab==='هشدارها'&&<div className="workspace-page"><section className="panel risk-workspace"><div className="panel-head"><div><span className="eyebrow">ALERT CENTER</span><h3>{tx('اعلان‌های معاملاتی')}</h3></div><BellRing/></div><p>{tx('اعلان هنگام فعال‌شدن برنامه ورود، رسیدن به هدف اول، حد ضرر یا بسته‌شدن موقعیت آزمایشی.')}</p><div className="risk-result"><span>{tx('وضعیت اعلان مرورگر')}</span><b>{alertsEnabled&&typeof window!=='undefined'&&'Notification'in window&&Notification.permission==='granted'?tx('اعلان‌ها فعال هستند'):tx('غیرفعال')}</b></div><button className="paper-execute" onClick={enableAlerts}>{tx('فعال‌سازی اعلان موبایل')}</button><small className="muted">{tx('در اندروید، اعلان وب به اجازه مرورگر نیاز دارد. صفحه باید باز یا در پس‌زمینه فعال بماند؛ برای اعلان قابل‌اعتماد هنگام بسته‌بودن کامل سایت، سرویس Push و Worker سمت سرور لازم است که هنوز پیکربندی نشده است.')}</small></section></div>}
  <div className="market-disclaimer">{tx('این ابزار پیش‌بینی قطعی یا توصیه خریدوفروش نیست. امتیاز همگرایی، احتمال موفقیت معامله نیست. داده‌های محاسباتی از Worker بازار دریافت می‌شوند؛ نمودار و اخبار/تقویم از ویجت‌های TradingView نمایش داده می‌شوند. دسترس‌پذیری و تأخیر تابع ارائه‌دهنده است.','This tool is not a guaranteed prediction or investment recommendation. Confluence score is not a probability of success. Market data, chart, news and calendar availability and latency depend on their providers.')}</div>
  {tab==='راهنما و آموزش'&&<EducationCenter language={language}/>}
  {tab==='اشتراک'&&<SubscriptionCenter user={authUser} language={language}/>}
  {tab==='مدیریت کاربران'&&isOwner&&<AccessAdmin language={language}/>}
  {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}　×</div>}<footer>FOREX INTELLIGENCE <span>{tx("نسخه تحلیلی · معاملات واقعی غیرفعال")}</span></footer>
 </main>
 {login&&<div className="modal-backdrop" onClick={()=>setLogin(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={authMode==='signin'?signIn:e=>{e.preventDefault();signUp();}}><button type="button" className="close" onClick={()=>setLogin(false)}><X/></button><h2>{authMode==='signin'?tx("ورود به حساب کاربری","Sign in") : tx("ساخت حساب رایگان","Create free account")}</h2><p>{authMode==='signin'?tx("برای ورود، اطلاعات حساب خود را وارد کن.","Enter your account details to sign in.") : tx("برای ساخت حساب رایگان، اطلاعات زیر را تکمیل کن.","Complete the details below to create your free account.")}</p>{authMode==='signup'&&<label>{tx("نام نمایشی","Display name")}<input type="text" autoComplete="name" maxLength="80" required value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>}<label>{tx("ایمیل","Email")}<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{tx("رمز عبور","Password")}<input type="password" autoComplete={authMode==='signin'?'current-password':'new-password'} minLength="8" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{authMode==='signup'&&<><section style={{marginTop:14,padding:12,border:"1px solid var(--border, #334155)",borderRadius:12,maxHeight:190,overflowY:"auto",fontSize:12,lineHeight:1.9}}><b>{tx("خلاصه قوانین و شرایط استفاده","Terms of use summary")}</b><p>{tx("این پلتفرم صرفاً ابزار آموزشی و تحلیلی است و توصیه شخصی سرمایه‌گذاری یا تضمین سود ارائه نمی‌کند. بازارهای مالی پرریسک‌اند و تصمیم‌های معاملاتی بر عهده کاربر است. داده‌ها و تحلیل‌ها ممکن است ناقص، دارای تأخیر یا خطا باشند. معاملات آزمایشی سفارش واقعی به بروکر ارسال نمی‌کنند. کاربر مسئول امنیت حساب و استفاده قانونی از خدمات است. اطلاعات حساب طبق سیاست‌های سرویس‌های زیرساختی پردازش می‌شود؛ پیش از راه‌اندازی عمومی باید سیاست حریم خصوصی کامل و مستقل منتشر شود.","This platform provides educational and analytical tools, not personalized investment advice or guaranteed returns. Financial markets are risky and trading decisions remain the user's responsibility. Data and analysis may be incomplete, delayed or inaccurate. Paper trading does not send real broker orders. Users are responsible for account security and lawful use. Account data is processed by infrastructure providers; a complete standalone privacy policy should be published before public launch.")}</p><p>{tx("با ساخت حساب، نسخه قوانین ۲۰۲۶-۱۲-۱۹ را می‌پذیری.","Creating an account means accepting terms version 2026-12-19.")}</p></section><label style={{display:"flex",alignItems:"flex-start",gap:9,marginTop:10,fontSize:13,lineHeight:1.8}}><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)} style={{width:18,height:18,marginTop:3,flex:"0 0 auto"}}/><span>{tx("قوانین و شرایط استفاده را مطالعه کردم و می‌پذیرم. پذیرش الزامی است.","I have read and accept the terms of use. Required.")}</span></label></>}<div className="auth-actions"><button className="primary" type="submit">{authMode==='signin'?tx("ورود امن","Secure sign in"):tx("ساخت حساب رایگان","Create free account")}</button><button className="secondary" type="button" onClick={()=>{setAuthMode(authMode==='signin'?'signup':'signin');setNotice('');}}>{authMode==='signin'?tx("حساب نداری؟ ثبت‌نام رایگان","Need an account? Sign up"):tx("قبلاً حساب ساخته‌ای؟ ورود","Already registered? Sign in")}</button></div>{notice&&<p className="analysis-error" style={{marginTop:14}}>{notice}</p>}</form></div>}
 </div>;
}
:'—'}</b></span><span>{tx('تازگی داده')}<b>{r.dataFresh?tx('تازه'):tx('قدیمی')+' · '+Math.round(r.ageSeconds/60)+'m'}</b></span></div><div className="position-footer"><small>{r.category} · {new Date(r.updatedAt).toLocaleString(language==='fa'?'fa-IR':'en-US')} · {tx('برآورد بدون کارمزد و لغزش؛ بر مبنای سفارش ۱۰۰۰ دلاری')}</small><button className="secondary small-button" onClick={()=>{setSymbol(r.symbol);setTab('تحلیل هوشمند');}}>{tx('پرسش و بررسی با تحلیل‌گر AI','Ask AI about this market')}</button></div></article>)}</div></>}{!scannerLoading&&!scannerResults.length&&!scannerError&&<div className="empty">{tx('برای شروع، اسکن بازارها را بزن.')}</div>}</div><small className="muted">{tx('اسکن به‌صورت دستی اجرا می‌شود تا درخواست‌های غیرضروری به منبع داده ارسال نشود. نمادهایی که فید یا تاریخچه کافی ندارند از نتایج حذف می‌شوند.')}</small></div>}
  {tab==='بک‌تست'&&<div className="workspace-page"><div className="section-head"><div><h3>{tx('بک‌تست استراتژی روی داده تاریخی')} · {selected.label}</h3><p>{tx('ارزیابی قواعد ورود و خروج روی کندل‌های دریافت‌شده، با کارمزد تقریبی مبتنی بر ATR و فرض اجرای محافظه‌کارانه.')}</p></div><button className="refresh-btn" onClick={executeBacktest} disabled={backtestLoading||backtestDataLoading||backtestCandles.length<120||backtestHigherCandles.length<60}>{backtestLoading||backtestDataLoading?<RefreshCw className="spin" size={15}/>:<FlaskConical size={15}/>} {backtestDataLoading?tx('دریافت تاریخچه بازار…'):tx('اجرای بک‌تست')}</button></div><section className="panel risk-workspace"><div className="position-title"><b>{tx('دوره داده')}</b><span>{backtestDataLoading?tx('در حال دریافت داده…'):backtestCandles.length+' candles'} · {backtestCandles[0]?.time?new Date(backtestCandles[0].time*1000).toLocaleDateString():'—'} → {backtestCandles.at(-1)?.time?new Date(backtestCandles.at(-1).time*1000).toLocaleDateString():'—'}</span><span>{tx('تایم‌فریم')} {tf}</span></div><div className="risk-result"><span>{tx('سرمایه اولیه')}</span><b>{fmt(Number(risk.balance)||10000)} $</b></div><div className="risk-result"><span>{tx('ریسک هر معامله')}</span><b>{risk.percent}%</b></div>{backtestResult&&<><div className="summary-grid" style={{marginTop:16}}>{[[tx('بازده کل'),fmt(backtestResult.returnPct)+'%'],[tx('سود خالص'),fmt(backtestResult.netProfit)+' $'],[tx('نرخ برد'),fmt(backtestResult.winRate)+'%'],[tx('تعداد معاملات'),backtestResult.trades],[tx('حداکثر افت سرمایه'),fmt(backtestResult.maxDrawdown)+'%'],[tx('ضریب سود'),backtestResult.profitFactor==null?'∞':fmt(backtestResult.profitFactor)],[tx('میانگین هر معامله'),fmt(backtestResult.expectancy)+' $'],[tx('موجودی نهایی'),fmt(backtestResult.finalBalance)+' $']].map(([label,value])=><article className="summary-card" key={label}><small>{label}</small><b>{value}</b></article>)}</div><h3 style={{marginTop:20}}>{tx('معاملات اخیر')}</h3><div className="scanner-list">{backtestResult.history.slice(-12).reverse().map((t,i)=><div className="trade-row" key={i}><b>{t.side}</b><span>{fmt(t.entry)}</span><span>{fmt(t.exit)}</span><span>{fmt(t.pnl)} $</span><span>{t.reason}</span></div>)}</div></>}</section><small className="muted">{tx('این بک‌تست از همان قواعد تحلیل چندتایم‌فریمی نسخه فعلی استفاده می‌کند و روی تاریخچه محدود فید فعلی اجرا می‌شود؛ اسپرد و لغزش با تقریب ATR مدل شده‌اند و سوآپ، کمیسیون دقیق بروکر و اجرای لحظه‌ای در آن نیست. فرض شده اگر حد ضرر و هدف در یک کندل لمس شوند، حد ضرر زودتر اجرا شده است. نتایج تضمین‌کننده عملکرد آینده نیستند.')}</small></div>}
  {tab==='هشدارها'&&<div className="workspace-page"><section className="panel risk-workspace"><div className="panel-head"><div><span className="eyebrow">ALERT CENTER</span><h3>{tx('اعلان‌های معاملاتی')}</h3></div><BellRing/></div><p>{tx('اعلان هنگام فعال‌شدن برنامه ورود، رسیدن به هدف اول، حد ضرر یا بسته‌شدن موقعیت آزمایشی.')}</p><div className="risk-result"><span>{tx('وضعیت اعلان مرورگر')}</span><b>{alertsEnabled&&typeof window!=='undefined'&&'Notification'in window&&Notification.permission==='granted'?tx('اعلان‌ها فعال هستند'):tx('غیرفعال')}</b></div><button className="paper-execute" onClick={enableAlerts}>{tx('فعال‌سازی اعلان موبایل')}</button><small className="muted">{tx('در اندروید، اعلان وب به اجازه مرورگر نیاز دارد. صفحه باید باز یا در پس‌زمینه فعال بماند؛ برای اعلان قابل‌اعتماد هنگام بسته‌بودن کامل سایت، سرویس Push و Worker سمت سرور لازم است که هنوز پیکربندی نشده است.')}</small></section></div>}
  <div className="market-disclaimer">{tx('این ابزار پیش‌بینی قطعی یا توصیه خریدوفروش نیست. امتیاز همگرایی، احتمال موفقیت معامله نیست. داده‌های محاسباتی از Worker بازار دریافت می‌شوند؛ نمودار و اخبار/تقویم از ویجت‌های TradingView نمایش داده می‌شوند. دسترس‌پذیری و تأخیر تابع ارائه‌دهنده است.','This tool is not a guaranteed prediction or investment recommendation. Confluence score is not a probability of success. Market data, chart, news and calendar availability and latency depend on their providers.')}</div>
  {tab==='راهنما و آموزش'&&<EducationCenter language={language}/>}
  {tab==='اشتراک'&&<SubscriptionCenter user={authUser} language={language}/>}
  {tab==='مدیریت کاربران'&&isOwner&&<AccessAdmin language={language}/>}
  {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}　×</div>}<footer>FOREX INTELLIGENCE <span>{tx("نسخه تحلیلی · معاملات واقعی غیرفعال")}</span></footer>
 </main>
 {login&&<div className="modal-backdrop" onClick={()=>setLogin(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={authMode==='signin'?signIn:e=>{e.preventDefault();signUp();}}><button type="button" className="close" onClick={()=>setLogin(false)}><X/></button><h2>{authMode==='signin'?tx("ورود به حساب کاربری","Sign in") : tx("ساخت حساب رایگان","Create free account")}</h2><p>{authMode==='signin'?tx("برای ورود، اطلاعات حساب خود را وارد کن.","Enter your account details to sign in.") : tx("برای ساخت حساب رایگان، اطلاعات زیر را تکمیل کن.","Complete the details below to create your free account.")}</p>{authMode==='signup'&&<label>{tx("نام نمایشی","Display name")}<input type="text" autoComplete="name" maxLength="80" required value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>}<label>{tx("ایمیل","Email")}<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{tx("رمز عبور","Password")}<input type="password" autoComplete={authMode==='signin'?'current-password':'new-password'} minLength="8" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{authMode==='signup'&&<><section style={{marginTop:14,padding:12,border:"1px solid var(--border, #334155)",borderRadius:12,maxHeight:190,overflowY:"auto",fontSize:12,lineHeight:1.9}}><b>{tx("خلاصه قوانین و شرایط استفاده","Terms of use summary")}</b><p>{tx("این پلتفرم صرفاً ابزار آموزشی و تحلیلی است و توصیه شخصی سرمایه‌گذاری یا تضمین سود ارائه نمی‌کند. بازارهای مالی پرریسک‌اند و تصمیم‌های معاملاتی بر عهده کاربر است. داده‌ها و تحلیل‌ها ممکن است ناقص، دارای تأخیر یا خطا باشند. معاملات آزمایشی سفارش واقعی به بروکر ارسال نمی‌کنند. کاربر مسئول امنیت حساب و استفاده قانونی از خدمات است. اطلاعات حساب طبق سیاست‌های سرویس‌های زیرساختی پردازش می‌شود؛ پیش از راه‌اندازی عمومی باید سیاست حریم خصوصی کامل و مستقل منتشر شود.","This platform provides educational and analytical tools, not personalized investment advice or guaranteed returns. Financial markets are risky and trading decisions remain the user's responsibility. Data and analysis may be incomplete, delayed or inaccurate. Paper trading does not send real broker orders. Users are responsible for account security and lawful use. Account data is processed by infrastructure providers; a complete standalone privacy policy should be published before public launch.")}</p><p>{tx("با ساخت حساب، نسخه قوانین ۲۰۲۶-۱۲-۱۹ را می‌پذیری.","Creating an account means accepting terms version 2026-12-19.")}</p></section><label style={{display:"flex",alignItems:"flex-start",gap:9,marginTop:10,fontSize:13,lineHeight:1.8}}><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)} style={{width:18,height:18,marginTop:3,flex:"0 0 auto"}}/><span>{tx("قوانین و شرایط استفاده را مطالعه کردم و می‌پذیرم. پذیرش الزامی است.","I have read and accept the terms of use. Required.")}</span></label></>}<div className="auth-actions"><button className="primary" type="submit">{authMode==='signin'?tx("ورود امن","Secure sign in"):tx("ساخت حساب رایگان","Create free account")}</button><button className="secondary" type="button" onClick={()=>{setAuthMode(authMode==='signin'?'signup':'signin');setNotice('');}}>{authMode==='signin'?tx("حساب نداری؟ ثبت‌نام رایگان","Need an account? Sign up"):tx("قبلاً حساب ساخته‌ای؟ ورود","Already registered? Sign in")}</button></div>{notice&&<p className="analysis-error" style={{marginTop:14}}>{notice}</p>}</form></div>}
 </div>;
}
:'—'}</b></span></div></article>)}</div></>}{!scannerLoading&&!scannerResults.length&&!scannerError&&<div className="empty">{tx('برای شروع، اسکن بازارها را بزن.')}</div>}</div><small className="muted">{tx('اسکن به‌صورت دستی اجرا می‌شود تا درخواست‌های غیرضروری به منبع داده ارسال نشود. نمادهایی که فید یا تاریخچه کافی ندارند از نتایج حذف می‌شوند.')}</small></div>}
  {tab==='بک‌تست'&&<div className="workspace-page"><div className="section-head"><div><h3>{tx('بک‌تست استراتژی روی داده تاریخی')} · {selected.label}</h3><p>{tx('ارزیابی قواعد ورود و خروج روی کندل‌های دریافت‌شده، با کارمزد تقریبی مبتنی بر ATR و فرض اجرای محافظه‌کارانه.')}</p></div><button className="refresh-btn" onClick={executeBacktest} disabled={backtestLoading||backtestDataLoading||backtestCandles.length<120||backtestHigherCandles.length<60}>{backtestLoading||backtestDataLoading?<RefreshCw className="spin" size={15}/>:<FlaskConical size={15}/>} {backtestDataLoading?tx('دریافت تاریخچه بازار…'):tx('اجرای بک‌تست')}</button></div><section className="panel risk-workspace"><div className="position-title"><b>{tx('دوره داده')}</b><span>{backtestDataLoading?tx('در حال دریافت داده…'):backtestCandles.length+' candles'} · {backtestCandles[0]?.time?new Date(backtestCandles[0].time*1000).toLocaleDateString():'—'} → {backtestCandles.at(-1)?.time?new Date(backtestCandles.at(-1).time*1000).toLocaleDateString():'—'}</span><span>{tx('تایم‌فریم')} {tf}</span></div><div className="risk-result"><span>{tx('سرمایه اولیه')}</span><b>{fmt(Number(risk.balance)||10000)} $</b></div><div className="risk-result"><span>{tx('ریسک هر معامله')}</span><b>{risk.percent}%</b></div>{backtestResult&&<><div className="summary-grid" style={{marginTop:16}}>{[[tx('بازده کل'),fmt(backtestResult.returnPct)+'%'],[tx('سود خالص'),fmt(backtestResult.netProfit)+' $'],[tx('نرخ برد'),fmt(backtestResult.winRate)+'%'],[tx('تعداد معاملات'),backtestResult.trades],[tx('حداکثر افت سرمایه'),fmt(backtestResult.maxDrawdown)+'%'],[tx('ضریب سود'),backtestResult.profitFactor==null?'∞':fmt(backtestResult.profitFactor)],[tx('میانگین هر معامله'),fmt(backtestResult.expectancy)+' $'],[tx('موجودی نهایی'),fmt(backtestResult.finalBalance)+' $']].map(([label,value])=><article className="summary-card" key={label}><small>{label}</small><b>{value}</b></article>)}</div><h3 style={{marginTop:20}}>{tx('معاملات اخیر')}</h3><div className="scanner-list">{backtestResult.history.slice(-12).reverse().map((t,i)=><div className="trade-row" key={i}><b>{t.side}</b><span>{fmt(t.entry)}</span><span>{fmt(t.exit)}</span><span>{fmt(t.pnl)} $</span><span>{t.reason}</span></div>)}</div></>}</section><small className="muted">{tx('این بک‌تست از همان قواعد تحلیل چندتایم‌فریمی نسخه فعلی استفاده می‌کند و روی تاریخچه محدود فید فعلی اجرا می‌شود؛ اسپرد و لغزش با تقریب ATR مدل شده‌اند و سوآپ، کمیسیون دقیق بروکر و اجرای لحظه‌ای در آن نیست. فرض شده اگر حد ضرر و هدف در یک کندل لمس شوند، حد ضرر زودتر اجرا شده است. نتایج تضمین‌کننده عملکرد آینده نیستند.')}</small></div>}
  {tab==='هشدارها'&&<div className="workspace-page"><section className="panel risk-workspace"><div className="panel-head"><div><span className="eyebrow">ALERT CENTER</span><h3>{tx('اعلان‌های معاملاتی')}</h3></div><BellRing/></div><p>{tx('اعلان هنگام فعال‌شدن برنامه ورود، رسیدن به هدف اول، حد ضرر یا بسته‌شدن موقعیت آزمایشی.')}</p><div className="risk-result"><span>{tx('وضعیت اعلان مرورگر')}</span><b>{alertsEnabled&&typeof window!=='undefined'&&'Notification'in window&&Notification.permission==='granted'?tx('اعلان‌ها فعال هستند'):tx('غیرفعال')}</b></div><button className="paper-execute" onClick={enableAlerts}>{tx('فعال‌سازی اعلان موبایل')}</button><small className="muted">{tx('در اندروید، اعلان وب به اجازه مرورگر نیاز دارد. صفحه باید باز یا در پس‌زمینه فعال بماند؛ برای اعلان قابل‌اعتماد هنگام بسته‌بودن کامل سایت، سرویس Push و Worker سمت سرور لازم است که هنوز پیکربندی نشده است.')}</small></section></div>}
  <div className="market-disclaimer">{tx('این ابزار پیش‌بینی قطعی یا توصیه خریدوفروش نیست. امتیاز همگرایی، احتمال موفقیت معامله نیست. داده‌های محاسباتی از Worker بازار دریافت می‌شوند؛ نمودار و اخبار/تقویم از ویجت‌های TradingView نمایش داده می‌شوند. دسترس‌پذیری و تأخیر تابع ارائه‌دهنده است.','This tool is not a guaranteed prediction or investment recommendation. Confluence score is not a probability of success. Market data, chart, news and calendar availability and latency depend on their providers.')}</div>
  {tab==='راهنما و آموزش'&&<EducationCenter language={language}/>}
  {tab==='اشتراک'&&<SubscriptionCenter user={authUser} language={language}/>}
  {tab==='مدیریت کاربران'&&isOwner&&<AccessAdmin language={language}/>}
  {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}　×</div>}<footer>FOREX INTELLIGENCE <span>{tx("نسخه تحلیلی · معاملات واقعی غیرفعال")}</span></footer>
 </main>
 {login&&<div className="modal-backdrop" onClick={()=>setLogin(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={authMode==='signin'?signIn:e=>{e.preventDefault();signUp();}}><button type="button" className="close" onClick={()=>setLogin(false)}><X/></button><h2>{authMode==='signin'?tx("ورود به حساب کاربری","Sign in") : tx("ساخت حساب رایگان","Create free account")}</h2><p>{authMode==='signin'?tx("برای ورود، اطلاعات حساب خود را وارد کن.","Enter your account details to sign in.") : tx("برای ساخت حساب رایگان، اطلاعات زیر را تکمیل کن.","Complete the details below to create your free account.")}</p>{authMode==='signup'&&<label>{tx("نام نمایشی","Display name")}<input type="text" autoComplete="name" maxLength="80" required value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>}<label>{tx("ایمیل","Email")}<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{tx("رمز عبور","Password")}<input type="password" autoComplete={authMode==='signin'?'current-password':'new-password'} minLength="8" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{authMode==='signup'&&<><section style={{marginTop:14,padding:12,border:"1px solid var(--border, #334155)",borderRadius:12,maxHeight:190,overflowY:"auto",fontSize:12,lineHeight:1.9}}><b>{tx("خلاصه قوانین و شرایط استفاده","Terms of use summary")}</b><p>{tx("این پلتفرم صرفاً ابزار آموزشی و تحلیلی است و توصیه شخصی سرمایه‌گذاری یا تضمین سود ارائه نمی‌کند. بازارهای مالی پرریسک‌اند و تصمیم‌های معاملاتی بر عهده کاربر است. داده‌ها و تحلیل‌ها ممکن است ناقص، دارای تأخیر یا خطا باشند. معاملات آزمایشی سفارش واقعی به بروکر ارسال نمی‌کنند. کاربر مسئول امنیت حساب و استفاده قانونی از خدمات است. اطلاعات حساب طبق سیاست‌های سرویس‌های زیرساختی پردازش می‌شود؛ پیش از راه‌اندازی عمومی باید سیاست حریم خصوصی کامل و مستقل منتشر شود.","This platform provides educational and analytical tools, not personalized investment advice or guaranteed returns. Financial markets are risky and trading decisions remain the user's responsibility. Data and analysis may be incomplete, delayed or inaccurate. Paper trading does not send real broker orders. Users are responsible for account security and lawful use. Account data is processed by infrastructure providers; a complete standalone privacy policy should be published before public launch.")}</p><p>{tx("با ساخت حساب، نسخه قوانین ۲۰۲۶-۱۲-۱۹ را می‌پذیری.","Creating an account means accepting terms version 2026-12-19.")}</p></section><label style={{display:"flex",alignItems:"flex-start",gap:9,marginTop:10,fontSize:13,lineHeight:1.8}}><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)} style={{width:18,height:18,marginTop:3,flex:"0 0 auto"}}/><span>{tx("قوانین و شرایط استفاده را مطالعه کردم و می‌پذیرم. پذیرش الزامی است.","I have read and accept the terms of use. Required.")}</span></label></>}<div className="auth-actions"><button className="primary" type="submit">{authMode==='signin'?tx("ورود امن","Secure sign in"):tx("ساخت حساب رایگان","Create free account")}</button><button className="secondary" type="button" onClick={()=>{setAuthMode(authMode==='signin'?'signup':'signin');setNotice('');}}>{authMode==='signin'?tx("حساب نداری؟ ثبت‌نام رایگان","Need an account? Sign up"):tx("قبلاً حساب ساخته‌ای؟ ورود","Already registered? Sign in")}</button></div>{notice&&<p className="analysis-error" style={{marginTop:14}}>{notice}</p>}</form></div>}
 </div>;
}
:'—'}</b></span><span>{tx('سود تقریبی تا هدف دوم')}<b>{r.actionable&&Number(r.tradePlan.entry)>0?fmt(1000*Math.abs(Number(r.tradePlan.target2)-Number(r.tradePlan.entry))/Number(r.tradePlan.entry))+' </article>)}</div></>}{!scannerLoading&&!scannerResults.length&&!scannerError&&<div className="empty">{tx('برای شروع، اسکن بازارها را بزن.')}</div>}</div><small className="muted">{tx('اسکن به‌صورت دستی اجرا می‌شود تا درخواست‌های غیرضروری به منبع داده ارسال نشود. نمادهایی که فید یا تاریخچه کافی ندارند از نتایج حذف می‌شوند.')}</small></div>}
  {tab==='بک‌تست'&&<div className="workspace-page"><div className="section-head"><div><h3>{tx('بک‌تست استراتژی روی داده تاریخی')} · {selected.label}</h3><p>{tx('ارزیابی قواعد ورود و خروج روی کندل‌های دریافت‌شده، با کارمزد تقریبی مبتنی بر ATR و فرض اجرای محافظه‌کارانه.')}</p></div><button className="refresh-btn" onClick={executeBacktest} disabled={backtestLoading||backtestDataLoading||backtestCandles.length<120||backtestHigherCandles.length<60}>{backtestLoading||backtestDataLoading?<RefreshCw className="spin" size={15}/>:<FlaskConical size={15}/>} {backtestDataLoading?tx('دریافت تاریخچه بازار…'):tx('اجرای بک‌تست')}</button></div><section className="panel risk-workspace"><div className="position-title"><b>{tx('دوره داده')}</b><span>{backtestDataLoading?tx('در حال دریافت داده…'):backtestCandles.length+' candles'} · {backtestCandles[0]?.time?new Date(backtestCandles[0].time*1000).toLocaleDateString():'—'} → {backtestCandles.at(-1)?.time?new Date(backtestCandles.at(-1).time*1000).toLocaleDateString():'—'}</span><span>{tx('تایم‌فریم')} {tf}</span></div><div className="risk-result"><span>{tx('سرمایه اولیه')}</span><b>{fmt(Number(risk.balance)||10000)} $</b></div><div className="risk-result"><span>{tx('ریسک هر معامله')}</span><b>{risk.percent}%</b></div>{backtestResult&&<><div className="summary-grid" style={{marginTop:16}}>{[[tx('بازده کل'),fmt(backtestResult.returnPct)+'%'],[tx('سود خالص'),fmt(backtestResult.netProfit)+' $'],[tx('نرخ برد'),fmt(backtestResult.winRate)+'%'],[tx('تعداد معاملات'),backtestResult.trades],[tx('حداکثر افت سرمایه'),fmt(backtestResult.maxDrawdown)+'%'],[tx('ضریب سود'),backtestResult.profitFactor==null?'∞':fmt(backtestResult.profitFactor)],[tx('میانگین هر معامله'),fmt(backtestResult.expectancy)+' $'],[tx('موجودی نهایی'),fmt(backtestResult.finalBalance)+' $']].map(([label,value])=><article className="summary-card" key={label}><small>{label}</small><b>{value}</b></article>)}</div><h3 style={{marginTop:20}}>{tx('معاملات اخیر')}</h3><div className="scanner-list">{backtestResult.history.slice(-12).reverse().map((t,i)=><div className="trade-row" key={i}><b>{t.side}</b><span>{fmt(t.entry)}</span><span>{fmt(t.exit)}</span><span>{fmt(t.pnl)} $</span><span>{t.reason}</span></div>)}</div></>}</section><small className="muted">{tx('این بک‌تست از همان قواعد تحلیل چندتایم‌فریمی نسخه فعلی استفاده می‌کند و روی تاریخچه محدود فید فعلی اجرا می‌شود؛ اسپرد و لغزش با تقریب ATR مدل شده‌اند و سوآپ، کمیسیون دقیق بروکر و اجرای لحظه‌ای در آن نیست. فرض شده اگر حد ضرر و هدف در یک کندل لمس شوند، حد ضرر زودتر اجرا شده است. نتایج تضمین‌کننده عملکرد آینده نیستند.')}</small></div>}
  {tab==='هشدارها'&&<div className="workspace-page"><section className="panel risk-workspace"><div className="panel-head"><div><span className="eyebrow">ALERT CENTER</span><h3>{tx('اعلان‌های معاملاتی')}</h3></div><BellRing/></div><p>{tx('اعلان هنگام فعال‌شدن برنامه ورود، رسیدن به هدف اول، حد ضرر یا بسته‌شدن موقعیت آزمایشی.')}</p><div className="risk-result"><span>{tx('وضعیت اعلان مرورگر')}</span><b>{alertsEnabled&&typeof window!=='undefined'&&'Notification'in window&&Notification.permission==='granted'?tx('اعلان‌ها فعال هستند'):tx('غیرفعال')}</b></div><button className="paper-execute" onClick={enableAlerts}>{tx('فعال‌سازی اعلان موبایل')}</button><small className="muted">{tx('در اندروید، اعلان وب به اجازه مرورگر نیاز دارد. صفحه باید باز یا در پس‌زمینه فعال بماند؛ برای اعلان قابل‌اعتماد هنگام بسته‌بودن کامل سایت، سرویس Push و Worker سمت سرور لازم است که هنوز پیکربندی نشده است.')}</small></section></div>}
  <div className="market-disclaimer">{tx('این ابزار پیش‌بینی قطعی یا توصیه خریدوفروش نیست. امتیاز همگرایی، احتمال موفقیت معامله نیست. داده‌های محاسباتی از Worker بازار دریافت می‌شوند؛ نمودار و اخبار/تقویم از ویجت‌های TradingView نمایش داده می‌شوند. دسترس‌پذیری و تأخیر تابع ارائه‌دهنده است.','This tool is not a guaranteed prediction or investment recommendation. Confluence score is not a probability of success. Market data, chart, news and calendar availability and latency depend on their providers.')}</div>
  {tab==='راهنما و آموزش'&&<EducationCenter language={language}/>}
  {tab==='اشتراک'&&<SubscriptionCenter user={authUser} language={language}/>}
  {tab==='مدیریت کاربران'&&isOwner&&<AccessAdmin language={language}/>}
  {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}　×</div>}<footer>FOREX INTELLIGENCE <span>{tx("نسخه تحلیلی · معاملات واقعی غیرفعال")}</span></footer>
 </main>
 {login&&<div className="modal-backdrop" onClick={()=>setLogin(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={authMode==='signin'?signIn:e=>{e.preventDefault();signUp();}}><button type="button" className="close" onClick={()=>setLogin(false)}><X/></button><h2>{authMode==='signin'?tx("ورود به حساب کاربری","Sign in") : tx("ساخت حساب رایگان","Create free account")}</h2><p>{authMode==='signin'?tx("برای ورود، اطلاعات حساب خود را وارد کن.","Enter your account details to sign in.") : tx("برای ساخت حساب رایگان، اطلاعات زیر را تکمیل کن.","Complete the details below to create your free account.")}</p>{authMode==='signup'&&<label>{tx("نام نمایشی","Display name")}<input type="text" autoComplete="name" maxLength="80" required value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>}<label>{tx("ایمیل","Email")}<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{tx("رمز عبور","Password")}<input type="password" autoComplete={authMode==='signin'?'current-password':'new-password'} minLength="8" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{authMode==='signup'&&<><section style={{marginTop:14,padding:12,border:"1px solid var(--border, #334155)",borderRadius:12,maxHeight:190,overflowY:"auto",fontSize:12,lineHeight:1.9}}><b>{tx("خلاصه قوانین و شرایط استفاده","Terms of use summary")}</b><p>{tx("این پلتفرم صرفاً ابزار آموزشی و تحلیلی است و توصیه شخصی سرمایه‌گذاری یا تضمین سود ارائه نمی‌کند. بازارهای مالی پرریسک‌اند و تصمیم‌های معاملاتی بر عهده کاربر است. داده‌ها و تحلیل‌ها ممکن است ناقص، دارای تأخیر یا خطا باشند. معاملات آزمایشی سفارش واقعی به بروکر ارسال نمی‌کنند. کاربر مسئول امنیت حساب و استفاده قانونی از خدمات است. اطلاعات حساب طبق سیاست‌های سرویس‌های زیرساختی پردازش می‌شود؛ پیش از راه‌اندازی عمومی باید سیاست حریم خصوصی کامل و مستقل منتشر شود.","This platform provides educational and analytical tools, not personalized investment advice or guaranteed returns. Financial markets are risky and trading decisions remain the user's responsibility. Data and analysis may be incomplete, delayed or inaccurate. Paper trading does not send real broker orders. Users are responsible for account security and lawful use. Account data is processed by infrastructure providers; a complete standalone privacy policy should be published before public launch.")}</p><p>{tx("با ساخت حساب، نسخه قوانین ۲۰۲۶-۱۲-۱۹ را می‌پذیری.","Creating an account means accepting terms version 2026-12-19.")}</p></section><label style={{display:"flex",alignItems:"flex-start",gap:9,marginTop:10,fontSize:13,lineHeight:1.8}}><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)} style={{width:18,height:18,marginTop:3,flex:"0 0 auto"}}/><span>{tx("قوانین و شرایط استفاده را مطالعه کردم و می‌پذیرم. پذیرش الزامی است.","I have read and accept the terms of use. Required.")}</span></label></>}<div className="auth-actions"><button className="primary" type="submit">{authMode==='signin'?tx("ورود امن","Secure sign in"):tx("ساخت حساب رایگان","Create free account")}</button><button className="secondary" type="button" onClick={()=>{setAuthMode(authMode==='signin'?'signup':'signin');setNotice('');}}>{authMode==='signin'?tx("حساب نداری؟ ثبت‌نام رایگان","Need an account? Sign up"):tx("قبلاً حساب ساخته‌ای؟ ورود","Already registered? Sign in")}</button></div>{notice&&<p className="analysis-error" style={{marginTop:14}}>{notice}</p>}</form></div>}
 </div>;
}
:'—'}</b></span><span>{tx('تازگی داده')}<b>{r.dataFresh?tx('تازه'):tx('قدیمی')+' · '+Math.round(r.ageSeconds/60)+'m'}</b></span></div><div className="position-footer"><small>{r.category} · {new Date(r.updatedAt).toLocaleString(language==='fa'?'fa-IR':'en-US')} · {tx('برآورد بدون کارمزد و لغزش؛ بر مبنای سفارش ۱۰۰۰ دلاری')}</small><button className="secondary small-button" onClick={()=>{setSymbol(r.symbol);setTab('تحلیل هوشمند');}}>{tx('پرسش و بررسی با تحلیل‌گر AI','Ask AI about this market')}</button></div></article>)}</div></>}{!scannerLoading&&!scannerResults.length&&!scannerError&&<div className="empty">{tx('برای شروع، اسکن بازارها را بزن.')}</div>}</div><small className="muted">{tx('اسکن به‌صورت دستی اجرا می‌شود تا درخواست‌های غیرضروری به منبع داده ارسال نشود. نمادهایی که فید یا تاریخچه کافی ندارند از نتایج حذف می‌شوند.')}</small></div>}
  {tab==='بک‌تست'&&<div className="workspace-page"><div className="section-head"><div><h3>{tx('بک‌تست استراتژی روی داده تاریخی')} · {selected.label}</h3><p>{tx('ارزیابی قواعد ورود و خروج روی کندل‌های دریافت‌شده، با کارمزد تقریبی مبتنی بر ATR و فرض اجرای محافظه‌کارانه.')}</p></div><button className="refresh-btn" onClick={executeBacktest} disabled={backtestLoading||backtestDataLoading||backtestCandles.length<120||backtestHigherCandles.length<60}>{backtestLoading||backtestDataLoading?<RefreshCw className="spin" size={15}/>:<FlaskConical size={15}/>} {backtestDataLoading?tx('دریافت تاریخچه بازار…'):tx('اجرای بک‌تست')}</button></div><section className="panel risk-workspace"><div className="position-title"><b>{tx('دوره داده')}</b><span>{backtestDataLoading?tx('در حال دریافت داده…'):backtestCandles.length+' candles'} · {backtestCandles[0]?.time?new Date(backtestCandles[0].time*1000).toLocaleDateString():'—'} → {backtestCandles.at(-1)?.time?new Date(backtestCandles.at(-1).time*1000).toLocaleDateString():'—'}</span><span>{tx('تایم‌فریم')} {tf}</span></div><div className="risk-result"><span>{tx('سرمایه اولیه')}</span><b>{fmt(Number(risk.balance)||10000)} $</b></div><div className="risk-result"><span>{tx('ریسک هر معامله')}</span><b>{risk.percent}%</b></div>{backtestResult&&<><div className="summary-grid" style={{marginTop:16}}>{[[tx('بازده کل'),fmt(backtestResult.returnPct)+'%'],[tx('سود خالص'),fmt(backtestResult.netProfit)+' $'],[tx('نرخ برد'),fmt(backtestResult.winRate)+'%'],[tx('تعداد معاملات'),backtestResult.trades],[tx('حداکثر افت سرمایه'),fmt(backtestResult.maxDrawdown)+'%'],[tx('ضریب سود'),backtestResult.profitFactor==null?'∞':fmt(backtestResult.profitFactor)],[tx('میانگین هر معامله'),fmt(backtestResult.expectancy)+' $'],[tx('موجودی نهایی'),fmt(backtestResult.finalBalance)+' $']].map(([label,value])=><article className="summary-card" key={label}><small>{label}</small><b>{value}</b></article>)}</div><h3 style={{marginTop:20}}>{tx('معاملات اخیر')}</h3><div className="scanner-list">{backtestResult.history.slice(-12).reverse().map((t,i)=><div className="trade-row" key={i}><b>{t.side}</b><span>{fmt(t.entry)}</span><span>{fmt(t.exit)}</span><span>{fmt(t.pnl)} $</span><span>{t.reason}</span></div>)}</div></>}</section><small className="muted">{tx('این بک‌تست از همان قواعد تحلیل چندتایم‌فریمی نسخه فعلی استفاده می‌کند و روی تاریخچه محدود فید فعلی اجرا می‌شود؛ اسپرد و لغزش با تقریب ATR مدل شده‌اند و سوآپ، کمیسیون دقیق بروکر و اجرای لحظه‌ای در آن نیست. فرض شده اگر حد ضرر و هدف در یک کندل لمس شوند، حد ضرر زودتر اجرا شده است. نتایج تضمین‌کننده عملکرد آینده نیستند.')}</small></div>}
  {tab==='هشدارها'&&<div className="workspace-page"><section className="panel risk-workspace"><div className="panel-head"><div><span className="eyebrow">ALERT CENTER</span><h3>{tx('اعلان‌های معاملاتی')}</h3></div><BellRing/></div><p>{tx('اعلان هنگام فعال‌شدن برنامه ورود، رسیدن به هدف اول، حد ضرر یا بسته‌شدن موقعیت آزمایشی.')}</p><div className="risk-result"><span>{tx('وضعیت اعلان مرورگر')}</span><b>{alertsEnabled&&typeof window!=='undefined'&&'Notification'in window&&Notification.permission==='granted'?tx('اعلان‌ها فعال هستند'):tx('غیرفعال')}</b></div><button className="paper-execute" onClick={enableAlerts}>{tx('فعال‌سازی اعلان موبایل')}</button><small className="muted">{tx('در اندروید، اعلان وب به اجازه مرورگر نیاز دارد. صفحه باید باز یا در پس‌زمینه فعال بماند؛ برای اعلان قابل‌اعتماد هنگام بسته‌بودن کامل سایت، سرویس Push و Worker سمت سرور لازم است که هنوز پیکربندی نشده است.')}</small></section></div>}
  <div className="market-disclaimer">{tx('این ابزار پیش‌بینی قطعی یا توصیه خریدوفروش نیست. امتیاز همگرایی، احتمال موفقیت معامله نیست. داده‌های محاسباتی از Worker بازار دریافت می‌شوند؛ نمودار و اخبار/تقویم از ویجت‌های TradingView نمایش داده می‌شوند. دسترس‌پذیری و تأخیر تابع ارائه‌دهنده است.','This tool is not a guaranteed prediction or investment recommendation. Confluence score is not a probability of success. Market data, chart, news and calendar availability and latency depend on their providers.')}</div>
  {tab==='راهنما و آموزش'&&<EducationCenter language={language}/>}
  {tab==='اشتراک'&&<SubscriptionCenter user={authUser} language={language}/>}
  {tab==='مدیریت کاربران'&&isOwner&&<AccessAdmin language={language}/>}
  {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}　×</div>}<footer>FOREX INTELLIGENCE <span>{tx("نسخه تحلیلی · معاملات واقعی غیرفعال")}</span></footer>
 </main>
 {login&&<div className="modal-backdrop" onClick={()=>setLogin(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={authMode==='signin'?signIn:e=>{e.preventDefault();signUp();}}><button type="button" className="close" onClick={()=>setLogin(false)}><X/></button><h2>{authMode==='signin'?tx("ورود به حساب کاربری","Sign in") : tx("ساخت حساب رایگان","Create free account")}</h2><p>{authMode==='signin'?tx("برای ورود، اطلاعات حساب خود را وارد کن.","Enter your account details to sign in.") : tx("برای ساخت حساب رایگان، اطلاعات زیر را تکمیل کن.","Complete the details below to create your free account.")}</p>{authMode==='signup'&&<label>{tx("نام نمایشی","Display name")}<input type="text" autoComplete="name" maxLength="80" required value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label>}<label>{tx("ایمیل","Email")}<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{tx("رمز عبور","Password")}<input type="password" autoComplete={authMode==='signin'?'current-password':'new-password'} minLength="8" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{authMode==='signup'&&<><section style={{marginTop:14,padding:12,border:"1px solid var(--border, #334155)",borderRadius:12,maxHeight:190,overflowY:"auto",fontSize:12,lineHeight:1.9}}><b>{tx("خلاصه قوانین و شرایط استفاده","Terms of use summary")}</b><p>{tx("این پلتفرم صرفاً ابزار آموزشی و تحلیلی است و توصیه شخصی سرمایه‌گذاری یا تضمین سود ارائه نمی‌کند. بازارهای مالی پرریسک‌اند و تصمیم‌های معاملاتی بر عهده کاربر است. داده‌ها و تحلیل‌ها ممکن است ناقص، دارای تأخیر یا خطا باشند. معاملات آزمایشی سفارش واقعی به بروکر ارسال نمی‌کنند. کاربر مسئول امنیت حساب و استفاده قانونی از خدمات است. اطلاعات حساب طبق سیاست‌های سرویس‌های زیرساختی پردازش می‌شود؛ پیش از راه‌اندازی عمومی باید سیاست حریم خصوصی کامل و مستقل منتشر شود.","This platform provides educational and analytical tools, not personalized investment advice or guaranteed returns. Financial markets are risky and trading decisions remain the user's responsibility. Data and analysis may be incomplete, delayed or inaccurate. Paper trading does not send real broker orders. Users are responsible for account security and lawful use. Account data is processed by infrastructure providers; a complete standalone privacy policy should be published before public launch.")}</p><p>{tx("با ساخت حساب، نسخه قوانین ۲۰۲۶-۱۲-۱۹ را می‌پذیری.","Creating an account means accepting terms version 2026-12-19.")}</p></section><label style={{display:"flex",alignItems:"flex-start",gap:9,marginTop:10,fontSize:13,lineHeight:1.8}}><input type="checkbox" checked={termsAccepted} onChange={e=>setTermsAccepted(e.target.checked)} style={{width:18,height:18,marginTop:3,flex:"0 0 auto"}}/><span>{tx("قوانین و شرایط استفاده را مطالعه کردم و می‌پذیرم. پذیرش الزامی است.","I have read and accept the terms of use. Required.")}</span></label></>}<div className="auth-actions"><button className="primary" type="submit">{authMode==='signin'?tx("ورود امن","Secure sign in"):tx("ساخت حساب رایگان","Create free account")}</button><button className="secondary" type="button" onClick={()=>{setAuthMode(authMode==='signin'?'signup':'signin');setNotice('');}}>{authMode==='signin'?tx("حساب نداری؟ ثبت‌نام رایگان","Need an account? Sign up"):tx("قبلاً حساب ساخته‌ای؟ ورود","Already registered? Sign in")}</button></div>{notice&&<p className="analysis-error" style={{marginTop:14}}>{notice}</p>}</form></div>}
 </div>;
}
