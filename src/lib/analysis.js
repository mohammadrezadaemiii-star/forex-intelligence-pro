export function ema(values, period) {
  if (!Array.isArray(values) || values.length < period || period < 1) return null;
  const k = 2 / (period + 1);
  let value = values.slice(0, period).reduce((sum, item) => sum + item, 0) / period;
  for (let i = period; i < values.length; i++) value = values[i] * k + value * (1 - k);
  return value;
}

function emaSeries(values, period) {
  if (values.length < period) return [];
  const k = 2 / (period + 1);
  let current = values.slice(0, period).reduce((sum, item) => sum + item, 0) / period;
  const output = Array(period - 1).fill(null);
  output.push(current);
  for (let i = period; i < values.length; i++) {
    current = values[i] * k + current * (1 - k);
    output.push(current);
  }
  return output;
}

export function rsi(values, period = 14) {
  if (!Array.isArray(values) || values.length <= period) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const change = values[i] - values[i - 1];
    if (change > 0) gains += change;
    else losses -= change;
  }
  let averageGain = gains / period, averageLoss = losses / period;
  for (let i = period + 1; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period;
    averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period;
  }
  if (averageLoss === 0) return averageGain === 0 ? 50 : 100;
  if (averageGain === 0) return 0;
  return 100 - 100 / (1 + averageGain / averageLoss);
}

function normalizeTimestamp(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  // Market feeds commonly return Unix seconds; Date expects milliseconds.
  return Math.abs(numeric) < 1e12 ? numeric * 1000 : numeric;
}

function calculateAdx(candles, period = 14) {
  if (candles.length < period * 2 + 1) return null;
  const tr=[], plus=[], minus=[];
  for(let i=1;i<candles.length;i++){const c=candles[i],p=candles[i-1],up=c.high-p.high,down=p.low-c.low;tr.push(Math.max(c.high-c.low,Math.abs(c.high-p.close),Math.abs(c.low-p.close)));plus.push(up>down&&up>0?up:0);minus.push(down>up&&down>0?down:0);}
  let st=tr.slice(0,period).reduce((s,v)=>s+v,0),sp=plus.slice(0,period).reduce((s,v)=>s+v,0),sm=minus.slice(0,period).reduce((s,v)=>s+v,0);const dx=[];
  for(let i=period;i<tr.length;i++){if(i>period){st=st-st/period+tr[i];sp=sp-sp/period+plus[i];sm=sm-sm/period+minus[i];}const pdi=st?100*sp/st:0,mdi=st?100*sm/st:0;dx.push(pdi+mdi?100*Math.abs(pdi-mdi)/(pdi+mdi):0);}
  if(dx.length<period)return null;let v=dx.slice(0,period).reduce((s,x)=>s+x,0)/period;for(let i=period;i<dx.length;i++)v=(v*(period-1)+dx[i])/period;return v;
}


function calculateDirectionalIndex(candles, period = 14) {
  if (candles.length < period * 2 + 1) return null;
  const tr = [], plus = [], minus = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i], p = candles[i - 1];
    const up = c.high - p.high, down = p.low - c.low;
    tr.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
    plus.push(up > down && up > 0 ? up : 0);
    minus.push(down > up && down > 0 ? down : 0);
  }
  let st = tr.slice(0, period).reduce((x, v) => x + v, 0);
  let sp = plus.slice(0, period).reduce((x, v) => x + v, 0);
  let sm = minus.slice(0, period).reduce((x, v) => x + v, 0);
  for (let i = period; i < tr.length; i++) {
    st = st - st / period + tr[i];
    sp = sp - sp / period + plus[i];
    sm = sm - sm / period + minus[i];
  }
  return { plus: st ? 100 * sp / st : 0, minus: st ? 100 * sm / st : 0 };
}

function calculateStochastic(candles, period = 14) {
  if (candles.length < period + 3) return null;
  const values = [];
  for (let i = candles.length - 3; i < candles.length; i++) {
    const window = candles.slice(i - period + 1, i + 1);
    const high = Math.max(...window.map(c => c.high));
    const low = Math.min(...window.map(c => c.low));
    values.push(high === low ? 50 : 100 * (candles[i].close - low) / (high - low));
  }
  return { k: values[2], d: values.reduce((sum, value) => sum + value, 0) / values.length };
}

export function analyzeCandles(input, context = {}) {
  const en=context.language==='en';
  const tr=(fa,english)=>en?english:fa;
  if (!Array.isArray(input) || input.length < 60) {
    throw new Error(tr('برای تحلیل تکنیکال حداقل ۶۰ کندل معتبر لازم است.','At least 60 valid candles are required for technical analysis.'));
  }

  const candles = input.map(c => ({
    time: c.time,
    open: Number(c.open),
    high: Number(c.high),
    low: Number(c.low),
    close: Number(c.close),
    volume: Number(c.volume || 0)
  })).sort((a, b) => Number(a.time) - Number(b.time));

  for (const c of candles) {
    if (![c.open, c.high, c.low, c.close].every(Number.isFinite) ||
        c.high < c.low || c.high < Math.max(c.open, c.close) ||
        c.low > Math.min(c.open, c.close)) {
      throw new Error(tr('ساختار OHLC بعضی کندل‌ها نامعتبر است؛ داده فید بازار را بررسی کن.','Some OHLC candles are invalid. Check the market data feed.'));
    }
  }

  const close = candles.map(c => c.close);
  const highs = candles.map(c => c.high);
  const lows = candles.map(c => c.low);
  const last = close.at(-1);
  const ema20 = ema(close, 20);
  const ema50 = ema(close, 50);
  const emaLongPeriod = Math.min(200, close.length);
  const ema200 = ema(close, emaLongPeriod);
  const rsi14 = rsi(close, 14);

  const fast = emaSeries(close, 12);
  const slow = emaSeries(close, 26);
  const macdLine = close.map((_, i) => fast[i] == null || slow[i] == null ? null : fast[i] - slow[i]);
  const validMacd = macdLine.filter(v => v != null);
  const signalSeries = emaSeries(validMacd, 9);
  const macd = validMacd.at(-1);
  const macdSignal = signalSeries.at(-1);
  const macdHistogram = macd - macdSignal;

  const trueRanges = candles.slice(1).map((c, i) =>
    Math.max(c.high - c.low, Math.abs(c.high - close[i]), Math.abs(c.low - close[i]))
  );
  const atr = trueRanges.slice(-14).reduce((sum, v) => sum + v, 0) / Math.min(14, trueRanges.length);
  const adx = calculateAdx(candles, 14);
  const directional = calculateDirectionalIndex(candles, 14);
  const stochastic = calculateStochastic(candles, 14);
  const volumeSamples = candles.slice(-25).map(c => c.volume).filter(v => Number.isFinite(v) && v > 0);
  const volumeRatio = volumeSamples.length >= 10
    ? volumeSamples.slice(-5).reduce((sum, v) => sum + v, 0) / 5 /
      (volumeSamples.slice(0, -5).reduce((sum, v) => sum + v, 0) / (volumeSamples.length - 5))
    : null;
  const atrPercent = last ? atr / last * 100 : null;
  const bollingerPosition = deviation > 0 ? (last - (mean - 2 * deviation)) / (4 * deviation) * 100 : 50;
  const latestCandle = candles.at(-1);
  const latestRange = latestCandle.high - latestCandle.low;
  const closeLocation = latestRange > 0 ? (latestCandle.close - latestCandle.low) / latestRange * 100 : 50;

  const sample = close.slice(-20);
  const mean = sample.reduce((sum, v) => sum + v, 0) / sample.length;
  const variance = sample.reduce((sum, v) => sum + (v - mean) ** 2, 0) / sample.length;
  const deviation = Math.sqrt(variance);

  const range = candles.slice(-21, -1);
  const support = Math.min(...range.map(c => c.low));
  const resistance = Math.max(...range.map(c => c.high));

  let score = 0;
  const reasons = [];
  const add = (condition, positive, negative) => {
    if (condition) { score++; reasons.push(positive); }
    else { score--; reasons.push(negative); }
  };
  add(ema20 > ema50, tr('EMA 20 بالاتر از EMA 50 است','EMA 20 is above EMA 50'), tr('EMA 20 پایین‌تر از EMA 50 است','EMA 20 is below EMA 50'));
  add(last > ema20, tr('قیمت بالاتر از EMA 20 قرار دارد','Price is above EMA 20'), tr('قیمت پایین‌تر از EMA 20 قرار دارد','Price is below EMA 20'));
  add(macd > macdSignal, tr('MACD بالاتر از خط سیگنال است','MACD is above its signal line'), tr('MACD پایین‌تر از خط سیگنال است','MACD is below its signal line'));

  if (rsi14 >= 55 && rsi14 < 70) { score++; reasons.push(tr('RSI مومنتوم صعودی را تأیید می‌کند','RSI confirms bullish momentum')); }
  else if (rsi14 <= 45 && rsi14 > 30) { score--; reasons.push(tr('RSI مومنتوم نزولی را تأیید می‌کند','RSI confirms bearish momentum')); }
  else if (rsi14 >= 70) reasons.push(tr('RSI در محدوده اشباع خرید است؛ ورود تعقیبی پرریسک است','RSI is overbought; chasing an entry is risky'));
  else if (rsi14 <= 30) reasons.push(tr('RSI در محدوده اشباع فروش است؛ ورود تعقیبی پرریسک است','RSI is oversold; chasing an entry is risky'));
  else reasons.push(tr('RSI در محدوده میانی است و جهت قوی تأیید نمی‌کند','RSI is neutral and does not confirm a strong direction'));

  add(last > ema200, tr(`قیمت بالاتر از EMA ${emaLongPeriod} و در فاز بلندمدت صعودی است`,`Price is above EMA ${emaLongPeriod}, supporting a long-term bullish phase`), tr(`قیمت پایین‌تر از EMA ${emaLongPeriod} و در فاز بلندمدت نزولی است`,`Price is below EMA ${emaLongPeriod}, supporting a long-term bearish phase`));

  const directionCode = score >= 2 ? 'bullish' : score <= -2 ? 'bearish' : 'neutral';
  const direction = en ? (directionCode==='bullish'?'Bullish':directionCode==='bearish'?'Bearish':'Neutral') : (directionCode==='bullish'?'صعودی':directionCode==='bearish'?'نزولی':'خنثی');
  const trendStrengthReady = adx != null && adx >= 20;
  const directionalBullish = directional != null && directional.plus > directional.minus;
  const directionalBearish = directional != null && directional.minus > directional.plus;
  const higherTimeframeDirectionCode = context.higherTimeframeDirection || null;
  const higherTimeframeDirection = higherTimeframeDirectionCode==='bullish'?(en?'Bullish':'صعودی'):higherTimeframeDirectionCode==='bearish'?(en?'Bearish':'نزولی'):null;
  const longReady = score >= 3 && trendStrengthReady && directionalBullish && higherTimeframeDirectionCode === 'bullish' && last > ema20 && rsi14 >= 50 && rsi14 < 70 && macd > macdSignal;
  const shortReady = score <= -3 && trendStrengthReady && directionalBearish && higherTimeframeDirectionCode === 'bearish' && last < ema20 && rsi14 <= 50 && rsi14 > 30 && macd < macdSignal;
  const buffer = atr * 0.1;
  let tradePlan;

  if (longReady && last <= resistance + buffer) {
    const entry = resistance + buffer;
    const stop = entry - 1.5 * atr;
    tradePlan = { side: tr('خرید مشروط','Conditional Buy'), sideCode:'buy', entry, stop, target1: entry + 1.5 * atr, target2: entry + 2.5 * atr, trigger: tr('فقط پس از بسته‌شدن کندل بالای مقاومت محاسباتی','Only after a candle closes above calculated resistance'), riskReward: 2.5 / 1.5, validityBars: 3, reason: tr('روند، مومنتوم و MACD هم‌جهت‌اند؛ شکست مقاومت هنوز باید تأیید شود.','Trend, momentum and MACD align; a resistance breakout still needs confirmation.') };
  } else if (shortReady && last >= support - buffer) {
    const entry = support - buffer;
    const stop = entry + 1.5 * atr;
    tradePlan = { side: tr('فروش مشروط','Conditional Sell'), sideCode:'sell', entry, stop, target1: entry - 1.5 * atr, target2: entry - 2.5 * atr, trigger: tr('فقط پس از بسته‌شدن کندل زیر حمایت محاسباتی','Only after a candle closes below calculated support'), riskReward: 2.5 / 1.5, validityBars: 3, reason: tr('روند، مومنتوم و MACD هم‌جهت نزولی‌اند؛ شکست حمایت باید تأیید شود.','Trend, momentum and MACD align bearishly; a support breakdown needs confirmation.') };
  } else {
    const blockers = [];
    if (longReady && last > resistance + buffer) blockers.push(tr('قیمت از سطح ورود خرید عبور کرده؛ ورود تعقیبی پرریسک است، منتظر پولبک یا ساختار جدید بمان','Price has moved beyond the long entry; chasing is risky. Wait for a pullback or a new structure.'));
    if (shortReady && last < support - buffer) blockers.push(tr('قیمت از سطح ورود فروش عبور کرده؛ ورود تعقیبی پرریسک است، منتظر پولبک یا ساختار جدید بمان','Price has moved beyond the short entry; chasing is risky. Wait for a pullback or a new structure.'));
    if (!trendStrengthReady) blockers.push(tr('قدرت روند (ADX) به حداقل ۲۰ نرسیده یا داده کافی نیست','Trend strength (ADX) is below 20 or data is insufficient'));
    if (directional && !directionalBullish && !directionalBearish) blockers.push(tr('جهت حرکت DI+ و DI− هم‌سو و روشن نیست','Directional movement (DI+ / DI−) is not aligned'));
    else if (score >= 0 && !directionalBullish) blockers.push(tr('برتری DI+ بر DI− برای تأیید خریداران وجود ندارد','DI+ does not confirm buyer dominance'));
    else if (score < 0 && !directionalBearish) blockers.push(tr('برتری DI− بر DI+ برای تأیید فروشندگان وجود ندارد','DI− does not confirm seller dominance'));
    if (!higherTimeframeDirectionCode) blockers.push(tr('تأیید تایم‌فریم بالاتر در دسترس نیست','Higher-timeframe confirmation is unavailable'));
    else if (score >= 0 && higherTimeframeDirectionCode !== 'bullish') blockers.push(tr('تایم‌فریم بالاتر روند صعودی را تأیید نمی‌کند','Higher timeframe does not confirm a bullish trend'));
    else if (score < 0 && higherTimeframeDirectionCode !== 'bearish') blockers.push(tr('تایم‌فریم بالاتر روند نزولی را تأیید نمی‌کند','Higher timeframe does not confirm a bearish trend'));
    tradePlan = { side: tr('فعلاً صبر','Wait'), sideCode:'wait', entry: null, stop: null, target1: null, target2: null, trigger: tr('تا تأیید هم‌زمان دو تایم‌فریم، قدرت روند و شکست معتبر سطح','Wait for aligned timeframes, sufficient trend strength and a confirmed breakout'), riskReward: null, validityBars: 0, reason: blockers.length ? blockers.join(en?'; ':'؛ ') : tr('فیلترهای ورود هم‌زمان تأیید نشده‌اند؛ فعلاً معامله نکردن منطقی‌تر است.','Entry filters are not aligned; staying out is currently more prudent.') };
  }


  // Regression channel and market-structure context over the latest 60 closed candles.
  const channelWindow = candles.slice(-60);
  const xMean = (channelWindow.length - 1) / 2;
  const yMean = channelWindow.reduce((sum,c)=>sum+c.close,0)/channelWindow.length;
  let numerator=0,denominator=0;
  channelWindow.forEach((c,i)=>{numerator+=(i-xMean)*(c.close-yMean);denominator+=(i-xMean)**2;});
  const channelSlope=denominator?numerator/denominator:0;
  const channelIntercept=yMean-channelSlope*xMean;
  const residuals=channelWindow.map((c,i)=>c.close-(channelIntercept+channelSlope*i));
  const channelDeviation=Math.sqrt(residuals.reduce((sum,v)=>sum+v*v,0)/residuals.length);
  const channelMid=channelIntercept+channelSlope*(channelWindow.length-1);
  const channelUpper=channelMid+2*channelDeviation;
  const channelLower=channelMid-2*channelDeviation;
  const channelPosition=channelUpper===channelLower?50:Math.max(0,Math.min(100,(last-channelLower)/(channelUpper-channelLower)*100));
  const channelSlopePct=yMean?channelSlope/yMean*100:0;
  const swingWindow=candles.slice(-80);
  const pivots=[];
  for(let i=2;i<swingWindow.length-2;i++){
    const c=swingWindow[i];
    if(c.high>swingWindow[i-1].high&&c.high>swingWindow[i-2].high&&c.high>=swingWindow[i+1].high&&c.high>=swingWindow[i+2].high)pivots.push({type:'high',price:c.high,time:c.time});
    if(c.low<swingWindow[i-1].low&&c.low<swingWindow[i-2].low&&c.low<=swingWindow[i+1].low&&c.low<=swingWindow[i+2].low)pivots.push({type:'low',price:c.low,time:c.time});
  }
  const swingHighs=pivots.filter(p=>p.type==='high').slice(-2);
  const swingLows=pivots.filter(p=>p.type==='low').slice(-2);
  const higherHigh=swingHighs.length===2&&swingHighs[1].price>swingHighs[0].price;
  const higherLow=swingLows.length===2&&swingLows[1].price>swingLows[0].price;
  const lowerHigh=swingHighs.length===2&&swingHighs[1].price<swingHighs[0].price;
  const lowerLow=swingLows.length===2&&swingLows[1].price<swingLows[0].price;
  const structureCode=higherHigh&&higherLow?'bullish':lowerHigh&&lowerLow?'bearish':'range';
  const recentHigh=Math.max(...swingWindow.map(c=>c.high));
  const recentLow=Math.min(...swingWindow.map(c=>c.low));
  const swingRange=recentHigh-recentLow;
  const fibLevels=swingRange>0?{level236:recentHigh-swingRange*.236,level382:recentHigh-swingRange*.382,level500:recentHigh-swingRange*.5,level618:recentHigh-swingRange*.618,level786:recentHigh-swingRange*.786}:null;
  const locationCode=channelPosition>=80?'upper':channelPosition<=20?'lower':'middle';
  const locationLabel=en?(locationCode==='upper'?'Upper channel':locationCode==='lower'?'Lower channel':'Middle of channel'):(locationCode==='upper'?'نزدیک سقف کانال':locationCode==='lower'?'نزدیک کف کانال':'میانه کانال');
  const structureLabel=en?(structureCode==='bullish'?'Higher highs & higher lows':structureCode==='bearish'?'Lower highs & lower lows':'Mixed / range structure'):(structureCode==='bullish'?'سقف و کف‌های بالاتر':'سقف و کف‌های پایین‌تر');
  const channelDirection=channelSlopePct>0.015?'up':channelSlopePct< -0.015?'down':'flat';
  const structureBias=structureCode==='bullish'?1:structureCode==='bearish'?-1:0;
  const locationRisk=locationCode==='upper'&&channelDirection==='up'?'extended_high':locationCode==='lower'&&channelDirection==='down'?'extended_low':'normal';
  return {
    last, ema20, ema50, ema200, emaLongPeriod, rsi: rsi14, macd, macdSignal, macdHistogram, atr, adx, directional, stochastic, volumeRatio, atrPercent, bollingerPosition, closeLocation, directionCode, higherTimeframeDirection, higherTimeframeDirectionCode,
    bollingerUpper: mean + 2 * deviation, bollingerMiddle: mean, bollingerLower: mean - 2 * deviation,
    support, resistance, score, direction, reasons, count: candles.length, channel:{mid:channelMid,upper:channelUpper,lower:channelLower,position:channelPosition,slopePct:channelSlopePct,direction:channelDirection,locationCode,locationLabel,locationRisk}, structure:{code:structureCode,label:structureLabel,higherHigh,higherLow,lowerHigh,lowerLow,swingHighs,swingLows,recentHigh,recentLow,fibLevels},
    dataQuality: { candleCount: candles.length, volumeAvailable: volumeSamples.length >= 10, lastCandleTime: normalizeTimestamp(candles.at(-1).time) },
    updatedAt: normalizeTimestamp(candles.at(-1).time), tradePlan
  };
}
