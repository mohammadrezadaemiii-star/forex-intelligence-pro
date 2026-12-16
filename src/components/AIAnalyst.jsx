import React,{useState} from 'react';
import {BrainCircuit,RefreshCw,Sparkles,AlertCircle} from 'lucide-react';

export default function AIAnalyst({supabase,selected,tf,analysis}){
 const [answer,setAnswer]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [question,setQuestion]=useState('با توجه به شاخص‌ها، سناریوی صعودی و نزولی و شرایطی که تحلیل را بی‌اعتبار می‌کند توضیح بده.');
 async function ask(e){
  e?.preventDefault();setError('');setAnswer('');
  if(!analysis){setError('ابتدا باید داده کندلی معتبر برای این نماد دریافت شود.');return;}
  if(!supabase){setError('اتصال امن هوش مصنوعی هنوز فعال نشده است؛ ابتدا پروژه Supabase و تابع سمت سرور باید پیکربندی شوند.');return;}
  setBusy(true);
  try{
   const {data,error:invokeError}=await supabase.functions.invoke('ai-analysis',{body:{
    symbol:selected.label,name:selected.name,category:selected.category,timeframe:tf,
    snapshot:{last:analysis.last,rsi:analysis.rsi,ema20:analysis.ema20,ema50:analysis.ema50,ema200:analysis.ema200,macd:analysis.macd,atr:analysis.atr,support:analysis.support,resistance:analysis.resistance,direction:analysis.direction,score:analysis.score,reasons:analysis.reasons},
    question
   }});
   if(invokeError) throw invokeError;
   if(!data?.analysis) throw new Error(data?.error||'پاسخ معتبری از سرویس هوش مصنوعی دریافت نشد.');
   setAnswer(data.analysis);
  }catch(err){setError(err?.message||'ارتباط با سرویس تحلیل هوشمند برقرار نشد.');}
  finally{setBusy(false);}
 }
 return <section className="panel" style={{marginTop:18,padding:20}}>
  <div className="panel-head"><div><span className="eyebrow">GEMINI · PERSIAN AI</span><h3><BrainCircuit size={19} style={{verticalAlign:'middle',marginLeft:8}}/> تفسیر هوشمند فارسی</h3></div><Sparkles color="#8f9cff"/></div>
  <p className="muted">مدل هوش مصنوعی، شاخص‌های محاسبه‌شده را به زبان فارسی تفسیر می‌کند. خروجی وابسته به داده ورودی است و سیگنال قطعی نیست.</p>
  <form onSubmit={ask}>
   <textarea value={question} onChange={e=>setQuestion(e.target.value)} rows="3" style={{width:'100%',resize:'vertical',margin:'12px 0',padding:12,borderRadius:10,background:'#0c1522',color:'inherit',border:'1px solid #29384a',font:'inherit'}} aria-label="درخواست تحلیل"/>
   <button className="refresh-btn" disabled={busy||!analysis} type="submit">{busy?<RefreshCw className="spin" size={15}/>:<Sparkles size={15}/>} {busy?'در حال تحلیل فارسی…':'دریافت تحلیل هوشمند'}</button>
  </form>
  {error&&<div className="analysis-error" style={{marginTop:14}}><AlertCircle size={16}/><p>{error}</p></div>}
  {answer&&<div className="analysis-reasons" style={{marginTop:16,whiteSpace:'pre-wrap',lineHeight:2}}><b>گزارش تحلیل Gemini</b><p>{answer}</p></div>}
  {!analysis&&<small className="muted">برای فعال‌شدن تحلیل AI، ابتدا باید فید داده معتبر این نماد متصل باشد.</small>}
 </section>;
}
