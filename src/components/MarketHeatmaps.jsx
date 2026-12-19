import React,{useEffect,useRef} from 'react';
const widgets=[
 {id:'forex',titleFa:'نقشه حرارتی فارکس',titleEn:'Forex heatmap',src:'https://s3.tradingview.com/external-embedding/embed-widget-forex-heat-map.js',config:{width:'100%',height:260,currencies:['EUR','USD','JPY','GBP','CHF','AUD','CAD','NZD'],isTransparent:true,colorTheme:'dark',locale:'en',backgroundColor:'#101a28'}},
 {id:'crypto',titleFa:'نقشه حرارتی رمزارزها',titleEn:'Crypto heatmap',src:'https://s3.tradingview.com/external-embedding/embed-widget-crypto-coins-heatmap.js',config:{dataSource:'Crypto',blockSize:'market_cap_calc',blockColor:'change',locale:'en',colorTheme:'dark',hasTopBar:false,isDataSetEnabled:false,isZoomEnabled:true,hasSymbolTooltip:true,width:'100%',height:360}}
];
function Heatmap({widget,language}){
 const host=useRef(null);
 useEffect(()=>{const root=host.current;if(!root)return;root.innerHTML='';const frame=document.createElement('div');frame.className='tradingview-widget-container__widget';frame.style.width='100%';frame.style.height='260px';root.appendChild(frame);const script=document.createElement('script');script.src=widget.src;script.async=true;script.type='text/javascript';script.innerHTML=JSON.stringify({...widget.config,locale:language==='fa'?'en':widget.config.locale});root.appendChild(script);return()=>{root.innerHTML='';};},[widget,language]);
 return <div ref={host} style={{height:280,minWidth:0,overflow:'hidden'}} aria-label={language==='fa'?widget.titleFa:widget.titleEn}/>;
}
export default function MarketHeatmaps({language='fa'}){
 const fa=language!=='en';
 return <section className="dashboard-heatmap-grid" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,420px),1fr))',gap:14,marginBottom:18}}>
  {widgets.map(widget=><article className="panel dashboard-heatmap-card" key={widget.id} style={{padding:12,minWidth:0,overflow:'hidden'}}><div className="panel-head"><h3>{fa?widget.titleFa:widget.titleEn}</h3><span className="data-note">24H · TradingView</span></div><Heatmap widget={widget} language={language}/></article>)}
  <p className="muted" style={{gridColumn:'1 / -1',margin:'-4px 2px 0',fontSize:12,lineHeight:1.8}}>{fa?'رنگ‌ها تغییرات قیمت را در بازه نمایش‌داده‌شده نشان می‌دهند، نه سود قطعی یا بازده حساب شما. داده و به‌روزرسانی نمودارها تابع TradingView است.':'Colors represent price changes over the displayed period, not guaranteed profit or your account return. Chart data and refresh depend on TradingView.'}</p>
 </section>;
}
