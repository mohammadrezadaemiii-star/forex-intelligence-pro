import React,{useMemo,useState} from 'react';

const number=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d}):'—';
const money=v=>Number.isFinite(v)?(v<0?'-':'')+'$'+number(Math.abs(v),2):'—';

export default function PositionRiskCalculator({selected,analysis,liveQuote,quoteToUsd,language='fa'}){
 const en=language==='en';
 const [capital,setCapital]=useState('1000');
 const [riskPct,setRiskPct]=useState('1');
 const [entry,setEntry]=useState('');
 const [stop,setStop]=useState('');
 const [target1,setTarget1]=useState('');
 const [target2,setTarget2]=useState('');
 const [riskMode,setRiskMode]=useState('percent');
 const [side,setSide]=useState(analysis?.tradePlan?.sideCode==='sell'?'sell':'buy');
 const [cashRisk,setCashRisk]=useState('10');
 const t=(fa,eng)=>en?eng:fa;
 const isIndex=selected?.kind==='index';
 const values=useMemo(()=>{
  const e=Number(entry),s=Number(stop),t1=Number(target1),t2=Number(target2),bal=Number(capital);
  const pct=Number(riskPct),cash=riskMode==='cash'?Number(cashRisk):bal*pct/100;
  const conv=Number(quoteToUsd);
  const valid=!isIndex&&bal>0&&cash>0&&cash<=bal&&e>0&&s>0&&e!==s&&((side==='sell'&&s>e)||(side==='buy'&&s<e))&&conv>0;
  if(!valid)return {valid:false,cash,conv};
  const distance=Math.abs(e-s);
  const units=cash/(distance*conv);
  const notional=units*e*conv;
  const pnl=target=>Number.isFinite(target)&&target>0?(target-e)*units*conv*(side==='sell'?-1:1):null;
  return {valid:true,cash,units,notional,loss:-cash,profit1:pnl(t1),profit2:pnl(t2),rr1:pnl(t1)/cash,rr2:pnl(t2)/cash,entry:e,stop:s};
 },[entry,stop,target1,target2,capital,riskPct,cashRisk,riskMode,quoteToUsd,isIndex,side]);
 const usePlan=()=>{const p=analysis?.tradePlan;if(!p||p.sideCode==='wait')return;setSide(p.sideCode==='sell'?'sell':'buy');setEntry(String(p.entry??''));setStop(String(p.stop??''));setTarget1(String(p.target1??''));setTarget2(String(p.target2??''));};
 const age=liveQuote?.receivedAt?Math.max(0,Math.floor((Date.now()-liveQuote.receivedAt)/1000)):liveQuote?.time?Math.max(0,Math.floor(Date.now()/1000-liveQuote.time)):null;
 const stale=age==null||age>30||liveQuote?.stale||liveQuote?.marketState==='closed';
 const inputStyle={width:'100%',boxSizing:'border-box',background:'#0d1724',border:'1px solid #29394c',borderRadius:9,padding:'11px 12px',color:'#e8eef7',marginTop:6};
 const field=(label,value,set,step='any')=><label style={{display:'block',fontSize:12,color:'#aab8ca'}}>{label}<input type="number" min="0" step={step} value={value} onChange={e=>set(e.target.value)} style={inputStyle}/></label>;
 const tile=(label,value,sub='')=><div style={{background:'#101c2a',border:'1px solid #26384b',borderRadius:12,padding:13,minWidth:0}}><small style={{display:'block',color:'#9aabc0'}}>{label}</small><b style={{display:'block',fontSize:18,marginTop:7,overflowWrap:'anywhere'}}>{value}</b>{sub&&<small style={{color:'#8193a9'}}>{sub}</small>}</div>;
 return <section className="panel" style={{marginTop:16,padding:18}}>
  <div className="panel-head"><div><span className="eyebrow">POSITION SIZING / RISK & REWARD</span><h3>{t('ماشین‌حساب حجم و ریسک معامله','Position size & risk calculator')}</h3></div><span className="algorithm-tag">{selected?.label}</span></div>
  <div style={{display:'flex',gap:9,flexWrap:'wrap',alignItems:'center',marginBottom:12}}>
   <span className={stale?'data-note':'live-indicator'}>{stale?t('داده تازه تأیید نشده','Fresh quote not confirmed'):t('مظنه تازه دریافت شده','Fresh quote received')}</span>
   <small style={{color:'#9aabc0'}}>{liveQuote?.source||t('منبع نامشخص','Unknown source')} · {age==null?'—':t('دریافت '+age+' ثانیه قبل',age+'s since receipt')} · BID {number(Number(liveQuote?.bid),5)} / ASK {number(Number(liveQuote?.ask),5)}</small>
  </div>
  <div className="data-note" style={{marginBottom:12}}>{t('آخرین مظنه دریافتی','Last received quote')}: {number(Number(liveQuote?.price),5)} · {liveQuote?.time?new Date(liveQuote.time*1000).toLocaleString(en?'en-US':'fa-IR'):'—'}</div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:12}}>
   {field(t('سرمایه حساب (دلار)','Account capital (USD)'),capital,setCapital,'0.01')}
   {field(t('ریسک درصدی (%)','Risk percent (%)'),riskPct,setRiskPct,'0.1')}
   {field(t('ریسک نقدی ($)','Cash risk ($)'),cashRisk,setCashRisk,'0.01')}
   {field(t('قیمت ورود','Entry price'),entry,setEntry)}
   {field(t('حد ضرر','Stop loss'),stop,setStop)}
   {field(t('هدف اول','Target 1'),target1,setTarget1)}
   {field(t('هدف دوم','Target 2'),target2,setTarget2)}
  </div>
  <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:12}}>
   <button className={side==='buy'?'primary':'secondary'} type="button" onClick={()=>setSide('buy')}>{t('خرید (BUY)','BUY')}</button>
   <button className={side==='sell'?'primary':'secondary'} type="button" onClick={()=>setSide('sell')}>{t('فروش (SELL)','SELL')}</button>
   <button className="secondary" type="button" onClick={usePlan} disabled={!analysis?.tradePlan||analysis.tradePlan.sideCode==='wait'}>{t('گرفتن سطوح از تحلیل فعلی','Use current analysis levels')}</button>
   <button className={riskMode==='percent'?'primary':'secondary'} type="button" onClick={()=>setRiskMode('percent')}>{t('ریسک بر اساس درصد','Risk by percent')}</button>
   <button className={riskMode==='cash'?'primary':'secondary'} type="button" onClick={()=>setRiskMode('cash')}>{t('ریسک مبلغ ثابت','Fixed cash risk')}</button>
  </div>
  {isIndex?<p className="analysis-error" style={{marginTop:12}}>{t('برای شاخص‌ها بدون مشخصات قرارداد و ارزش هر پوینت، حجم دلاری دقیق قابل محاسبه نیست.','Index sizing is disabled until contract size and point value are known.')}</p>:!values.valid?<p className="muted" style={{marginTop:12}}>{t('سرمایه، ریسک، نرخ تبدیل و قیمت‌های ورود/حدضرر را معتبر وارد کن. برای خرید حدضرر باید پایین‌تر از ورود و برای فروش بالاتر باشد.','Enter valid capital, risk, conversion and levels. Stop must be below entry for BUY and above entry for SELL.')}</p>:<>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:10,marginTop:16}}>
    {tile(t('مبلغ ریسک مجاز','Allowed risk'),money(values.cash))}
    {tile(t('حجم تخمینی دارایی','Estimated units'),number(values.units,6))}
    {tile(t('ارزش اسمی موقعیت','Estimated notional'),money(values.notional))}
    {tile(t('زیان در حد ضرر','Loss at stop'),money(values.loss))}
    {tile(t('سود در هدف اول','Profit at target 1'),money(values.profit1),t('نسبت سود/ریسک: ','Reward/risk: ')+number(values.rr1,2))}
    {tile(t('سود در هدف دوم','Profit at target 2'),money(values.profit2),t('نسبت سود/ریسک: ','Reward/risk: ')+number(values.rr2,2))}
   </div>
   {values.notional>Number(capital)&&<p className="fundamental-caveat" style={{marginTop:12}}>{t('ارزش اسمی موقعیت از سرمایه بیشتر است؛ این اندازه به مارجین/لوریج نیاز دارد. لوریج در این محاسبه فرض نشده و قابلیت اجرا نزد بروکر تأیید نمی‌شود.','Notional exceeds capital and would require margin/leverage. Leverage is not assumed and broker executability is not verified.')}</p>}
  </>}
  <p className="muted" style={{marginTop:14}}>{t('روش محاسبه: حجم = مبلغ ریسک دلاری ÷ (فاصله ورود تا حدضرر × نرخ تبدیل ارز مظنه به دلار). سود و زیان با همین حجم و نرخ تبدیل برآورد می‌شود. برای نمادهای فارکس/فلزات/رمزارز، این تخمین جایگزین مشخصات قرارداد بروکر نیست؛ اسپرد، کمیسیون، لغزش، سواپ، مارجین و اندازه قرارداد ممکن است نتیجه واقعی را تغییر دهند. داده کهنه یا بازار بسته برای تصمیم ورود مناسب نیست.','Formula: units = USD risk ÷ (entry-to-stop distance × quote-to-USD conversion). P&L uses the same units and conversion. For FX/metals/crypto this remains an estimate, not broker contract specifications; spread, commission, slippage, swap, margin and contract size can change realized results. Stale data or a closed market should not be used to enter.')}</p>
 </section>;
}
