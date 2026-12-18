import React,{useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';

const fallback=[
 {code:'free',name:'رایگان',description:'برای آشنایی و استفاده پایه',features:['بازارهای منتخب','نمودار پایه','آموزش مقدماتی','ماشین‌حساب پایه']},
 {code:'pro',name:'حرفه‌ای',description:'برای تحلیل روزانه و مدیریت ریسک',features:['تحلیل چندتایم‌فریمی','سطوح ورود، حدضرر و اهداف','مدیریت ریسک پیشرفته','هشدارها','آموزش کامل']},
 {code:'elite',name:'پیشرفته',description:'برای پژوهش و تحلیل عمیق‌تر',features:['اسکنر پیشرفته','بک‌تست و گزارش آماری','دفتر عملکرد سیگنال','تحلیل هوشمند AI','گزارش‌های شخصی']}
];

export default function SubscriptionCenter({user,language='fa'}){
 const en=language==='en';
 const translations={
 'رایگان':'Free','حرفه‌ای':'Pro','پیشرفته':'Elite','برای آشنایی و استفاده پایه':'For getting started and basic use','برای تحلیل روزانه و مدیریت ریسک':'For daily analysis and risk management','برای پژوهش و تحلیل عمیق‌تر':'For research and deeper analysis',
 'بازارهای منتخب':'Selected markets','نمودار پایه':'Basic charts','آموزش مقدماتی':'Beginner education','ماشین‌حساب پایه':'Basic calculator','تحلیل چندتایم‌فریمی':'Multi-timeframe analysis','سطوح ورود، حدضرر و اهداف':'Entry, stop-loss and target levels','مدیریت ریسک پیشرفته':'Advanced risk management','هشدارها':'Alerts','آموزش کامل':'Full education','اسکنر پیشرفته':'Advanced scanner','بک‌تست و گزارش آماری':'Backtesting and statistics','دفتر عملکرد سیگنال':'Signal performance journal','تحلیل هوشمند AI':'AI analysis','گزارش‌های شخصی':'Personal reports',
 'اشتراک و امکانات حساب':'Membership and account features','پلن‌ها و وضعیت حساب از دیتابیس خوانده می‌شوند. هیچ پرداختی تا زمان اتصال و تأیید امن درگاه فعال نیست.':'Plans and account status are read from the database. No payment is activated until a secure payment provider is connected and verified.',
 'پلن فعلی':'Current plan','فعال':'Active','دسترسی پایه':'Basic access','حساب کاربری':'Account','سوابق مختص همین حساب':'History for this account only','بخشی از اطلاعات اشتراک بارگذاری نشد؛ بعداً دوباره تلاش کن.':'Some membership information could not be loaded. Please try again later.','در حال دریافت پلن‌ها…':'Loading plans…','قیمت پس از فعال‌سازی درگاه':'Pricing after payment setup','پلن فعلی':'Current plan','به‌زودی قابل خرید':'Available soon','روش‌های پرداخت موردنیاز':'Required payment methods','پرداخت ریالی':'Local-currency payment','نیازمند پذیرندگی و کلید مرچنت تأییدشده':'Requires merchant onboarding and an approved merchant key','پرداخت ارزی':'International payment','ارائه‌دهنده مجاز بین‌المللی':'Approved international provider','نیازمند شخصیت حقوقی، کشور و حساب بانکی واجد شرایط':'Requires an eligible legal entity, country and bank account','پرداخت دلاری':'USD payment','زرین‌پال / زیبال':'Zarinpal / Zibal','پس از احراز امکان قانونی و اتصال درگاه مجاز':'After legal eligibility is confirmed and an approved provider is connected','برای جلوگیری از جعل رسید یا فعال‌شدن اشتراک با بازگشت ساده از صفحه پرداخت، ارتقای پلن فقط باید پس از تأیید تراکنش در سرور انجام شود. کلیدهای محرمانه هرگز نباید در کد مرورگر قرار بگیرند.':'To prevent forged receipts or subscription activation through a simple payment-page redirect, plan upgrades must occur only after server-side transaction verification. Secret keys must never be placed in browser code.',
 'تراکنش‌های اخیر':'Recent transactions','پلن':'Plan','مبلغ':'Amount','درگاه':'Provider','وضعیت':'Status','هنوز تراکنشی ثبت نشده است.':'No transactions have been recorded yet.','رایگان':'Free'
 };
 const t=value=>en?(translations[value]||value):value;
 const [plans,setPlans]=useState(fallback);
 const [subscription,setSubscription]=useState(null);
 const [orders,setOrders]=useState([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  let alive=true;
  (async()=>{
   if(!supabase||!user){setLoading(false);return;}
   const [p,s,o]=await Promise.all([
    supabase.from('subscription_plans').select('code,name,description,features,price_irr,price_usd,is_active').eq('is_active',true),
    supabase.from('user_subscriptions').select('plan_code,status,starts_at,ends_at,provider').eq('user_id',user.id).order('created_at',{ascending:false}).limit(1).maybeSingle(),
    supabase.from('payment_orders').select('id,plan_code,amount,currency,status,provider,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(5)
   ]);
   if(!alive)return;
   if(p.data?.length)setPlans(p.data);
   if(s.data)setSubscription(s.data);
   if(o.data)setOrders(o.data);
   if(p.error||s.error||o.error)setError('بخشی از اطلاعات اشتراک بارگذاری نشد؛ بعداً دوباره تلاش کن.');
   setLoading(false);
  })();
  return()=>{alive=false};
 },[user?.id]);
 const current=subscription?.status==='active'?subscription.plan_code:'free';
 return <div className="workspace-page">
  <section className="welcome compact-welcome"><div><span className="eyebrow">MEMBERSHIP · PLANS & BILLING</span><h2>{t('اشتراک و امکانات حساب')}</h2><p>{t('پلن‌ها و وضعیت حساب از دیتابیس خوانده می‌شوند. هیچ پرداختی تا زمان اتصال و تأیید امن درگاه فعال نیست.')}</p></div></section>
  <div className="summary-grid">
   <article className="summary-card"><small>{t('پلن فعلی')}</small><b>{t(plans.find(x=>x.code===current)?.name||'رایگان')}</b><span>{subscription?.status==='active'?t('فعال'):t('دسترسی پایه')}</span></article>
   <article className="summary-card"><small>{t('حساب کاربری')}</small><b style={{fontSize:15,overflowWrap:'anywhere'}}>{user?.email||'—'}</b><span>{t('سوابق مختص همین حساب')}</span></article>
  </div>
  {error&&<div className="notice">{t(error)}</div>}
  {loading?<section className="panel" style={{padding:20}}>{t('در حال دریافت پلن‌ها…')}</section>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:14}}>
   {plans.map((p,i)=><section className="panel" key={p.code} style={{padding:20,borderColor:p.code===current?'#55cba8':undefined}}>
    <span className="eyebrow">{p.code.toUpperCase()} PLAN</span><h2>{t(p.name)}</h2><p>{t(p.description)}</p>
    <div style={{fontSize:23,fontWeight:800,margin:'16px 0'}}>{p.code==='free'?t('رایگان'):t('قیمت پس از فعال‌سازی درگاه')}</div>
    <ul style={{lineHeight:2,padding:en?'0 0 0 18px':'0 18px 0 0'}}>{(Array.isArray(p.features)?p.features:[]).map((x,j)=><li key={j}>{typeof x==='string'?t(x):JSON.stringify(x)}</li>)}</ul>
    <button className={p.code===current?'secondary':'primary'} type="button" disabled style={{width:'100%',marginTop:12,opacity:.65}}>{p.code===current?t('پلن فعلی'):t('به‌زودی قابل خرید')}</button>
   </section>)}
  </div>}
  <section className="panel" style={{padding:18,marginTop:16}}>
   <h3>{t('روش‌های پرداخت موردنیاز')}</h3>
   <div className="summary-grid">
    <article className="summary-card"><small>{t('پرداخت ریالی')}</small><b>{t('زرین‌پال / زیبال')}</b><span>{t('نیازمند پذیرندگی و کلید مرچنت تأییدشده')}</span></article>
    <article className="summary-card"><small>{t('پرداخت ارزی')}</small><b>{t('ارائه‌دهنده مجاز بین‌المللی')}</b><span>{t('نیازمند شخصیت حقوقی، کشور و حساب بانکی واجد شرایط')}</span></article>
    <article className="summary-card"><small>{t('پرداخت دلاری')}</small><b>USD / EUR</b><span>{t('پس از احراز امکان قانونی و اتصال درگاه مجاز')}</span></article>
   </div>
   <p className="muted" style={{lineHeight:1.9}}>{t('برای جلوگیری از جعل رسید یا فعال‌شدن اشتراک با بازگشت ساده از صفحه پرداخت، ارتقای پلن فقط باید پس از تأیید تراکنش در سرور انجام شود. کلیدهای محرمانه هرگز نباید در کد مرورگر قرار بگیرند.')}</p>
  </section>
  <section className="panel" style={{padding:18,marginTop:16}}><h3>{t('تراکنش‌های اخیر')}</h3>{orders.length?<div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:en?'left':'right'}}><thead><tr><th>{t('پلن')}</th><th>{t('مبلغ')}</th><th>{t('درگاه')}</th><th>{t('وضعیت')}</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td>{o.plan_code}</td><td>{Number(o.amount).toLocaleString(en?'en-US':'fa-IR')} {o.currency}</td><td>{o.provider}</td><td>{o.status}</td></tr>)}</tbody></table></div>:<p className="muted">{t('هنوز تراکنشی ثبت نشده است.')}</p>}</section>
 </div>;
}
