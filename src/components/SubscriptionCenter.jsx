import React,{useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';

const fallback=[
 {code:'free',name:'رایگان',description:'برای آشنایی و استفاده پایه',features:['بازارهای منتخب','نمودار پایه','آموزش مقدماتی','ماشین‌حساب پایه']},
 {code:'pro',name:'حرفه‌ای',description:'برای تحلیل روزانه و مدیریت ریسک',features:['تحلیل چندتایم‌فریمی','سطوح ورود، حدضرر و اهداف','مدیریت ریسک پیشرفته','هشدارها','آموزش کامل']},
 {code:'elite',name:'پیشرفته',description:'برای پژوهش و تحلیل عمیق‌تر',features:['اسکنر پیشرفته','بک‌تست و گزارش آماری','دفتر عملکرد سیگنال','تحلیل هوشمند AI','گزارش‌های شخصی']}
];

export default function SubscriptionCenter({user}){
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
  <section className="welcome compact-welcome"><div><span className="eyebrow">MEMBERSHIP · PLANS & BILLING</span><h2>اشتراک و امکانات حساب</h2><p>پلن‌ها و وضعیت حساب از دیتابیس خوانده می‌شوند. هیچ پرداختی تا زمان اتصال و تأیید امن درگاه فعال نیست.</p></div></section>
  <div className="summary-grid">
   <article className="summary-card"><small>پلن فعلی</small><b>{plans.find(x=>x.code===current)?.name||'رایگان'}</b><span>{subscription?.status==='active'?'فعال':'دسترسی پایه'}</span></article>
   <article className="summary-card"><small>حساب کاربری</small><b style={{fontSize:15,overflowWrap:'anywhere'}}>{user?.email||'—'}</b><span>سوابق مختص همین حساب</span></article>
  </div>
  {error&&<div className="notice">{error}</div>}
  {loading?<section className="panel" style={{padding:20}}>در حال دریافت پلن‌ها…</section>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:14}}>
   {plans.map((p,i)=><section className="panel" key={p.code} style={{padding:20,borderColor:p.code===current?'#55cba8':undefined}}>
    <span className="eyebrow">{p.code.toUpperCase()} PLAN</span><h2>{p.name}</h2><p>{p.description}</p>
    <div style={{fontSize:23,fontWeight:800,margin:'16px 0'}}>{p.code==='free'?'رایگان':'قیمت پس از فعال‌سازی درگاه'}</div>
    <ul style={{lineHeight:2,paddingRight:18}}>{(Array.isArray(p.features)?p.features:[]).map((x,j)=><li key={j}>{typeof x==='string'?x:JSON.stringify(x)}</li>)}</ul>
    <button className={p.code===current?'secondary':'primary'} type="button" disabled style={{width:'100%',marginTop:12,opacity:.65}}>{p.code===current?'پلن فعلی':'به‌زودی قابل خرید'}</button>
   </section>)}
  </div>}
  <section className="panel" style={{padding:18,marginTop:16}}>
   <h3>روش‌های پرداخت موردنیاز</h3>
   <div className="summary-grid">
    <article className="summary-card"><small>پرداخت ریالی</small><b>زرین‌پال / زیبال</b><span>نیازمند پذیرندگی و کلید مرچنت تأییدشده</span></article>
    <article className="summary-card"><small>پرداخت ارزی</small><b>ارائه‌دهنده مجاز بین‌المللی</b><span>نیازمند شخصیت حقوقی، کشور و حساب بانکی واجد شرایط</span></article>
    <article className="summary-card"><small>پرداخت دلاری</small><b>USD / EUR</b><span>پس از احراز امکان قانونی و اتصال درگاه مجاز</span></article>
   </div>
   <p className="muted" style={{lineHeight:1.9}}>برای جلوگیری از جعل رسید یا فعال‌شدن اشتراک با بازگشت ساده از صفحه پرداخت، ارتقای پلن فقط باید پس از تأیید تراکنش در سرور انجام شود. کلیدهای محرمانه هرگز نباید در کد مرورگر قرار بگیرند.</p>
  </section>
  <section className="panel" style={{padding:18,marginTop:16}}><h3>تراکنش‌های اخیر</h3>{orders.length?<div style={{overflowX:'auto'}}><table style={{width:'100%',textAlign:'right'}}><thead><tr><th>پلن</th><th>مبلغ</th><th>درگاه</th><th>وضعیت</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td>{o.plan_code}</td><td>{Number(o.amount).toLocaleString('fa-IR')} {o.currency}</td><td>{o.provider}</td><td>{o.status}</td></tr>)}</tbody></table></div>:<p className="muted">هنوز تراکنشی ثبت نشده است.</p>}</section>
 </div>;
}
