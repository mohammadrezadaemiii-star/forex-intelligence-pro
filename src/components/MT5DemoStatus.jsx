import React,{useCallback,useEffect,useState} from 'react';
import {Activity,RefreshCw,ShieldCheck,Wifi,WifiOff,Clock3,AlertTriangle,CheckCircle2,XCircle} from 'lucide-react';
import {supabase} from '../lib/supabase';

const labels={
 fa:{title:'اتصال و اجرای دمو MT5',sub:'وضعیت خواندنی ترمینال، کنترل‌های ایمنی و آخرین فرمان‌های ارسالی به حساب آزمایشی.',
 refresh:'بروزرسانی',loading:'در حال دریافت وضعیت…',connected:'متصل',disconnected:'قطع',unknown:'دریافت نشده',
 terminal:'اتصال ترمینال',server:'کلید ایمنی سرور',automation:'اجازه اجرای محلی',trading:'اجازه معامله در MT5',positions:'موقعیت‌های اکسپرت',daily:'سود و زیان بسته‌شده امروز',equity:'اکوئیتی حساب',heartbeat:'آخرین ضربان اتصال',
 orders:'آخرین فرمان‌ها',empty:'هنوز فرمانی برای حساب دمو ثبت نشده است.',noHeartbeat:'هنوز ضربان معتبری از اکسپرت دریافت نشده است.',
 safe:'اجرای سفارش فقط پس از فعال بودن هم‌زمان کلید سرور، اکسپرت و مجوزهای MT5 امکان‌پذیر است.',
 off:'خاموش',on:'روشن',yes:'بله',no:'خیر',symbol:'نماد',side:'جهت',volume:'حجم',risk:'ریسک مجاز',status:'وضعیت',ticket:'تیکت بروکر',time:'زمان',
 pending:'در صف',claimed:'دریافت‌شده',executed:'اجرا شد',rejected:'رد شد',expired:'منقضی',buy:'خرید',sell:'فروش',error:'خطا در دریافت وضعیت'
 },
 en:{title:'MT5 Demo Connection & Execution',sub:'Read-only terminal status, safety gates and recent commands sent to the demo account.',
 refresh:'Refresh',loading:'Loading status…',connected:'Connected',disconnected:'Disconnected',unknown:'Unavailable',
 terminal:'Terminal link',server:'Server safety switch',automation:'Local execution switch',trading:'MT5 trading permissions',positions:'EA-managed positions',daily:'Today closed P&L',equity:'Account equity',heartbeat:'Last heartbeat',
 orders:'Recent commands',empty:'No demo commands have been recorded yet.',noHeartbeat:'No valid terminal heartbeat has been received yet.',
 safe:'Orders can execute only when the server switch, local EA switch and MT5 trading permissions are all enabled.',
 off:'OFF',on:'ON',yes:'Yes',no:'No',symbol:'Symbol',side:'Side',volume:'Volume',risk:'Risk budget',status:'Status',ticket:'Broker ticket',time:'Time',
 pending:'Pending',claimed:'Claimed',executed:'Executed',rejected:'Rejected',expired:'Expired',buy:'Buy',sell:'Sell',error:'Could not load status'
 }
};
const money=value=>Number.isFinite(Number(value))?Number(value).toLocaleString('en-US',{maximumFractionDigits:2}):'—';
const stamp=value=>value?new Date(value).toLocaleString():'—';
const statusClass=value=>({executed:'success',rejected:'danger',expired:'muted',claimed:'active',pending:'pending'}[value]||'muted');

export default function MT5DemoStatus({language='fa'}){
 const t=labels[language==='fa'?'fa':'en'];
 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const refresh=useCallback(async()=>{
  setLoading(true);
  try{
   const {data:result,error:invokeError}=await supabase.functions.invoke('mt5-demo-execution',{method:'GET'});
   if(invokeError)throw invokeError;
   if(!result?.ok)throw new Error(result?.error||t.error);
   setData(result);setError('');
  }catch(e){setError(e?.message||t.error);}
  finally{setLoading(false);}
 },[t.error]);
 useEffect(()=>{refresh();const timer=setInterval(refresh,15000);return()=>clearInterval(timer);},[refresh]);
 const terminal=data?.terminal;
 const commands=Array.isArray(data?.commands)?data.commands:[];
 const gate=(value)=>value?t.yes:t.no;
 return <div className="workspace-page mt5-demo-page">
  <section className="welcome compact-welcome"><div><span className="eyebrow">ALPARI · MT5 · DEMO ONLY</span><h2>{t.title}</h2><p>{t.sub}</p></div><div className="welcome-icon"><Activity size={34}/></div></section>
  <div className="panel mt5-demo-panel">
   <div className="panel-head"><div><span className="eyebrow">READ-ONLY STATUS</span><h3>{t.terminal}</h3></div><button className="refresh-btn" onClick={refresh} disabled={loading}>{loading?<RefreshCw className="spin" size={15}/>:<RefreshCw size={15}/>} {t.refresh}</button></div>
   <div className="mt5-demo-server-gate"><small>{t.server}</small><b>{data?(data.server_automation_enabled?t.on:t.off):t.unknown}</b></div>
   {error&&<div className="mt5-demo-error"><AlertTriangle size={16}/>{error}</div>}
   {!terminal?<div className="empty"><WifiOff size={20}/><span>{t.noHeartbeat}</span></div>:<>
    <div className="mt5-demo-grid">
     <article><small>{t.terminal}</small><b className={terminal.terminal_connected?'positive':'negative'}>{terminal.terminal_connected?<Wifi size={16}/>:<WifiOff size={16}/>} {terminal.terminal_connected?t.connected:t.disconnected}</b></article>
     <article><small>{t.automation}</small><b>{terminal.execution_enabled?t.on:t.off}</b></article>
     <article><small>{t.trading}</small><b>{terminal.trading_allowed?t.yes:t.no}</b></article>
     <article><small>{t.positions}</small><b>{money(terminal.own_open_positions)}</b></article>
     <article><small>{t.equity}</small><b>{money(terminal.equity)} $</b></article>
     <article><small>{t.daily}</small><b className={Number(terminal.daily_closed_pnl_usd)>=0?'positive':'negative'}>{Number(terminal.daily_closed_pnl_usd)>=0?'+':''}{money(terminal.daily_closed_pnl_usd)} $</b></article>
    </div>
    <div className="mt5-demo-meta"><span><Clock3 size={14}/>{t.heartbeat}: {stamp(terminal.heartbeat_at)}</span><span>{terminal.account_login} · {terminal.server}</span></div>
   </>}
   <div className="mt5-demo-safety"><ShieldCheck size={17}/><span>{t.safe}</span></div>
  </div>
  <section className="panel mt5-demo-orders"><div className="panel-head"><div><span className="eyebrow">EXECUTION JOURNAL</span><h3>{t.orders}</h3></div><span className="data-note">{commands.length}</span></div>
   {commands.length? <div className="mt5-demo-table-wrap"><table className="mt5-demo-table"><thead><tr><th>{t.symbol}</th><th>{t.side}</th><th>{t.volume}</th><th>{t.risk}</th><th>{t.status}</th><th>{t.ticket}</th><th>{t.time}</th></tr></thead><tbody>
    {commands.map(row=><tr key={row.id}><td>{row.symbol}</td><td>{row.side==='buy'?t.buy:t.sell}</td><td>{money(row.result?.filled_volume??row.volume)}</td><td>{money(row.max_risk_usd)} $</td><td><span className={'mt5-demo-status '+statusClass(row.status)}>{t[row.status]||row.status}</span>{row.error_message&&<small className="mt5-demo-row-error">{row.error_message}</small>}</td><td>{row.broker_deal_ticket||row.broker_order_ticket||'—'}</td><td>{stamp(row.created_at)}</td></tr>)}
   </tbody></table></div>:<div className="empty">{t.empty}</div>}
  </section>
 </div>;
}
