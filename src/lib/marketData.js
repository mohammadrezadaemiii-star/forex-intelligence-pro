const intervals={5:'5m',15:'15m',60:'1h',240:'4h',D:'1d',W:'1w'};
export async function fetchCandles(symbol,timeframe='60',limit=500){
 const pair=symbol.replace('BINANCE:','');
 if(!/^[A-Z0-9]{5,20}$/.test(pair)) throw new Error('نماد برای دریافت داده کندلی پشتیبانی نمی‌شود.');
 const url='https://data-api.binance.vision/api/v3/klines?symbol='+encodeURIComponent(pair)+'&interval='+(intervals[timeframe]||'1h')+'&limit='+Math.min(limit,1000);
 const response=await fetch(url,{headers:{Accept:'application/json'}});
 if(!response.ok) throw new Error('دریافت داده از Binance ناموفق بود ('+response.status+').');
 const rows=await response.json(); if(!Array.isArray(rows)||!rows.length) throw new Error('داده کندلی دریافت نشد.');
 return rows.map(r=>({time:r[0],open:Number(r[1]),high:Number(r[2]),low:Number(r[3]),close:Number(r[4]),volume:Number(r[5])}));
}