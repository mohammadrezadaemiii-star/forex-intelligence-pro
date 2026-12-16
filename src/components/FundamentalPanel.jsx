import React,{useEffect,useRef,useState} from 'react';
import {Globe2,Newspaper,Landmark,AlertTriangle} from 'lucide-react';

function TvEmbed({src,config,height=430,label}){
 const host=useRef(null);
 useEffect(()=>{
  const root=host.current;if(!root)return;
  root.innerHTML='';
  const inner=document.createElement('div');
  inner.className='tradingview-widget-container__widget';
  inner.style.width='100%';inner.style.height='100%';
  root.appendChild(inner);
  const credit=document.createElement('div');credit.className='tradingview-widget-copyright';
  const link=document.createElement('a');link.href='https://www.tradingview.com/';link.target='_blank';link.rel='noopener nofollow';link.textContent='اطلاعات و اخبار از TradingView';
  credit.appendChild(link);root.appendChild(credit);
  const script=document.createElement('script');script.type='text/javascript';script.async=true;script.src=src;script.textContent=JSON.stringify(config);root.appendChild(script);
  return()=>{root.innerHTML='';};
 },[src,JSON.stringify(config)]);
 return <div ref={host} className="tradingview-widget-container tv-embed fundamental-embed" style={{height}} aria-label={label}/>;
}
function LazyEmbed({src,config,label,buttonLabel}){
 const [open,setOpen]=useState(false);
 return <div className="lazy-embed-shell">
  {!open?<div className="lazy-embed-prompt"><Globe2 size={22}/><b>{label}</b><p>برای کاهش زمان بارگذاری، محتوای خارجی فقط با درخواست شما باز می‌شود.</p><button className="primary" onClick={()=>setOpen(true)}>{buttonLabel}</button></div>:<TvEmbed src={src} config={config} height={440} label={label}/>}
 </div>;
}
function macroContext(asset){
 const s=asset?.symbol||'';
 if(s.includes('XAU')||s.includes('XAG'))return {title:'فلزات گران‌بها',drivers:['شاخص دلار آمریکا (DXY) و بازده اوراق خزانه','تورم آمریکا و انتظارات نرخ بهره فدرال رزرو','تقاضای دارایی امن، ریسک ژئوپلیتیک و جریان ETFها']};
 if(s.startsWith('FX:')){
  const pair=s.slice(3).replace('/',''),a=pair.slice(0,3),b=pair.slice(3,6);
  const names={USD:'آمریکا',EUR:'منطقه یورو',GBP:'بریتانیا',JPY:'ژاپن',CHF:'سوئیس',AUD:'استرالیا',CAD:'کانادا',NZD:'نیوزیلند'};
  return {title:'جفت‌ارز '+pair,drivers:['تصمیم نرخ بهره و اظهارات بانک مرکزی '+(names[a]||a),'داده‌های تورم، اشتغال و رشد اقتصادی '+(names[b]||b),'اختلاف بازده اوراق و انتظارات سیاست پولی دو اقتصاد']};
 }
 if(s.startsWith('BINANCE:'))return {title:'رمزارزها',drivers:['نقدینگی جهانی، نرخ بهره و قدرت دلار','جریان سرمایه نهادی، ETFها و داده‌های درون‌زنجیره‌ای','قوانین‌گذاری، اخبار صرافی‌ها و ریسک‌های شبکه']};
 return {title:'شاخص‌های سهام',drivers:['تصمیم بانک مرکزی و بازده اوراق','رشد اقتصادی، تورم و گزارش‌های اشتغال','گزارش سود شرکت‌ها و ریسک‌های ژئوپلیتیک']};
}
export default function FundamentalPanel({selected}){
 const context=macroContext(selected);
 const newsConfig={feedMode:'symbol',symbol:selected?.symbol||'OANDA:XAUUSD',colorTheme:'dark',isTransparent:true,displayMode:'regular',width:'100%',height:'430',locale:'fa_IR'};
 const calendarConfig={width:'100%',height:'430',colorTheme:'dark',isTransparent:true,locale:'fa_IR',importanceFilter:'-1,0,1',countryFilter:'us,eu,gb,jp,ch,au,ca,nz'};
 return <section className="fundamental-section">
  <div className="section-head"><div><h3>تحلیل فاندامنتال · {selected?.label}</h3><p>اخبار نماد، تقویم اقتصادی و محرک‌های بنیادی مرتبط</p></div><span className="data-note">منبع نمایش: TradingView</span></div>
  <div className="fundamental-context panel"><div className="fundamental-context-title"><Landmark size={19}/><div><b>{context.title}</b><small>عوامل بنیادی مهم برای بررسی این بازار</small></div></div><div className="fundamental-drivers">{context.drivers.map((d,i)=><div key={i}><span>{i+1}</span>{d}</div>)}</div><p className="fundamental-caveat"><AlertTriangle size={14}/> این عوامل چارچوب بررسی‌اند، نه نتیجه‌گیری جهت‌دار. اثر واقعی هر خبر به مقدار واقعی، پیش‌بینی بازار و واکنش قیمت بستگی دارد.</p></div>
  <div className="fundamental-grid">
   <div className="panel fundamental-card"><div className="panel-head"><div><span className="eyebrow">SYMBOL NEWS</span><h3><Newspaper size={16}/> اخبار مرتبط با نماد</h3></div><Globe2 color="#60bfa9"/></div><LazyEmbed key={selected?.symbol} src="https://s3.tradingview.com/external-embedding/embed-widget-timeline.js" config={newsConfig} label="اخبار مرتبط با نماد" buttonLabel="بارگذاری اخبار نماد"/></div>
   <div className="panel fundamental-card"><div className="panel-head"><div><span className="eyebrow">ECONOMIC EVENTS</span><h3><Landmark size={16}/> تقویم اقتصادی</h3></div><Globe2 color="#60bfa9"/></div><LazyEmbed src="https://s3.tradingview.com/external-embedding/embed-widget-events.js" config={calendarConfig} label="تقویم رویدادهای اقتصادی" buttonLabel="بارگذاری تقویم اقتصادی"/></div>
  </div>
  <p className="fundamental-footnote">برای سبک ماندن صفحه، خبر و تقویم تا زمان فشردن دکمه بارگذاری نمی‌شوند. هنوز امتیازدهی خودکار اثر خبر یا تحلیل متن خبر فعال نیست.</p>
 </section>;
}
