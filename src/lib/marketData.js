const intervals={5:'5m',15:'15m',60:'1h',240:'4h',D:'1d',W:'1w'};
const yahooSymbols={
 'FX:EURUSD':'EURUSD=X','FX:GBPUSD':'GBPUSD=X','FX:USDJPY':'JPY=X','FX:USDCHF':'CHF=X',
 'FX:AUDUSD':'AUDUSD=X','FX:USDCAD':'CAD=X','FX:NZDUSD':'NZDUSD=X','FX:EURGBP':'EURGBP=X',
 'FX:EURJPY':'EURJPY=X','FX:GBPJPY':'GBPJPY=X','OANDA:XAUUSD':'XAUUSD=X','OANDA:XAGUSD':'XAGUSD=X',
 'INDEX:SPX':'^GSPC','INDEX:NDX':'^NDX','INDEX:DJI':'^DJI','INDEX:FTSE':'^FTSE','INDEX:DAX':'^GDAXI','INDEX:N225':'^N225'
};
function aggregateFourHour(rows){
 const groups=[];
 for(let i=0;i<rows.length;i+=4){
  const part=rows.slice(i,i+4); if(part.length<4) continue;
  groups.push({time:part[0].time,open:part[0].open,high:Math.max(...part.map(x=>x.high)),low:Math.min(...part.map(x=>x.low)),close:part.at(-1).close,volume:part.reduce((s,x)=>s+(x.volume||0),0)});
 }
 return groups;
}
async function fetchYahooCandles(symbol,timeframe,limit){
 const ticker=yahooSymbols[symbol];
 if(!ticker) throw new Error('برای این نماد هنوز نگاشت منبع داده تعریف نشده است.');
 const interval=timeframe==='240'?'60m':(intervals[timeframe]||'1d');
 const range=timeframe==='5'?'5d':timeframe==='15'?'1mo':timeframe==='60'||timeframe==='240'?'2y':timeframe==='W'?'10y':'5y';
 const endpoint='https://query1.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(ticker)+'?range='+range+'&interval='+interval+'&includePrePost=false';
 const response=await fetch(endpoint,{headers:{Accept:'application/json'}});
 if(!response.ok) throw new Error('منبع عمومی Yahoo Finance پاسخ نداد ('+response.status+'). تایم‌فریم دیگری را امتحان کن.');
 const payload=await response.json(), result=payload?.chart?.result?.[0], quote=result?.indicators?.quote?.[0];
 if(!result||!quote||!Array.isArray(result.timestamp)) throw new Error('برای این نماد در Yahoo Finance کندل معتبری پیدا نشد.');
 const rows=result.timestamp.map((time,i)=>({time:time*1000,open:quote.open?.[i],high:quote.high?.[i],low:quote.low?.[i],close:quote.close?.[i],volume:quote.volume?.[i]||0}))
  .filter(c=>[c.open,c.high,c.low,c.close].every(Number.isFinite));
 const candles=timeframe==='240'?aggregateFourHour(rows):rows;
 if(candles.length<60) throw new Error('تعداد کندل‌های منبع برای تحلیل کافی نیست؛ تایم‌فریم روزانه یا یک‌ساعته را امتحان کن.');
 return candles.slice(-Math.min(limit,1000));
}
export async function fetchCandles(symbol,timeframe='60',limit=500){
 if(symbol.startsWith('BINANCE:')){
  const pair=symbol.replace('BINANCE:','');
  if(!/^[A-Z0-9]{5,20}$/.test(pair)) throw new Error('نماد رمزارز پشتیبانی نمی‌شود.');
  const url='https://data-api.binance.vision/api/v3/klines?symbol='+encodeURIComponent(pair)+'&interval='+(intervals[timeframe]||'1h')+'&limit='+Math.min(limit,1000);
  const response=await fetch(url,{headers:{Accept:'application/json'}});
  if(!response.ok) throw new Error('دریافت داده از Binance ناموفق بود ('+response.status+').');
  const rows=await response.json(); if(!Array.isArray(rows)||!rows.length) throw new Error('داده کندلی دریافت نشد.');
  return rows.map(r=>({time:r[0],open:Number(r[1]),high:Number(r[2]),low:Number(r[3]),close:Number(r[4]),volume:Number(r[5])}));
 }
 return fetchYahooCandles(symbol,timeframe,limit);
}