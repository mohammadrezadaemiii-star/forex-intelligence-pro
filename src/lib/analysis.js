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

export function analyzeCandles(input, context = {}) {
  if (!Array.isArray(input) || input.length < 60) {
    throw new Error('برای تحلیل تکنیکال حداقل ۶۰ کندل معتبر لازم است.');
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
      throw new Error('ساختار OHLC بعضی کندل‌ها نامعتبر است؛ داده فید بازار را بررسی کن.');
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
  add(ema20 > ema50, 'EMA 20 بالاتر از EMA 50 است', 'EMA 20 پایین‌تر از EMA 50 است');
  add(last > ema20, 'قیمت بالاتر از EMA 20 قرار دارد', 'قیمت پایین‌تر از EMA 20 قرار دارد');
  add(macd > macdSignal, 'MACD بالاتر از خط سیگنال است', 'MACD پایین‌تر از خط سیگنال است');

  if (rsi14 >= 55 && rsi14 < 70) { score++; reasons.push('RSI مومنتوم صعودی را تأیید می‌کند'); }
  else if (rsi14 <= 45 && rsi14 > 30) { score--; reasons.push('RSI مومنتوم نزولی را تأیید می‌کند'); }
  else if (rsi14 >= 70) reasons.push('RSI در محدوده اشباع خرید است؛ ورود تعقیبی پرریسک است');
  else if (rsi14 <= 30) reasons.push('RSI در محدوده اشباع فروش است؛ ورود تعقیبی پرریسک است');
  else reasons.push('RSI در محدوده میانی است و جهت قوی تأیید نمی‌کند');

  add(last > ema200, `قیمت بالاتر از EMA ${emaLongPeriod} و در فاز بلندمدت صعودی است`, `قیمت پایین‌تر از EMA ${emaLongPeriod} و در فاز بلندمدت نزولی است`);

  const direction = score >= 2 ? 'صعودی' : score <= -2 ? 'نزولی' : 'خنثی';
  const trendStrengthReady = adx != null && adx >= 18;
  const higherTimeframeDirection = context.higherTimeframeDirection || null;
  const longReady = score >= 3 && trendStrengthReady && higherTimeframeDirection === 'صعودی' && last > ema20 && rsi14 >= 50 && rsi14 < 70 && macd > macdSignal;
  const shortReady = score <= -3 && trendStrengthReady && higherTimeframeDirection === 'نزولی' && last < ema20 && rsi14 <= 50 && rsi14 > 30 && macd < macdSignal;
  const buffer = atr * 0.1;
  let tradePlan;

  if (longReady && last <= resistance + buffer) {
    const entry = resistance + buffer;
    const stop = entry - 1.5 * atr;
    tradePlan = { side: 'خرید مشروط', entry, stop, target1: entry + 1.5 * atr, target2: entry + 2.5 * atr, trigger: 'فقط پس از بسته‌شدن کندل بالای مقاومت محاسباتی', riskReward: 2.5 / 1.5, validityBars: 3, reason: 'روند، مومنتوم و MACD هم‌جهت‌اند؛ شکست مقاومت هنوز باید تأیید شود.' };
  } else if (shortReady && last >= support - buffer) {
    const entry = support - buffer;
    const stop = entry + 1.5 * atr;
    tradePlan = { side: 'فروش مشروط', entry, stop, target1: entry - 1.5 * atr, target2: entry - 2.5 * atr, trigger: 'فقط پس از بسته‌شدن کندل زیر حمایت محاسباتی', riskReward: 2.5 / 1.5, validityBars: 3, reason: 'روند، مومنتوم و MACD هم‌جهت نزولی‌اند؛ شکست حمایت باید تأیید شود.' };
  } else {
    const blockers = [];
    if (longReady && last > resistance + buffer) blockers.push('قیمت از سطح ورود خرید عبور کرده؛ ورود تعقیبی پرریسک است، منتظر پولبک یا ساختار جدید بمان');
    if (shortReady && last < support - buffer) blockers.push('قیمت از سطح ورود فروش عبور کرده؛ ورود تعقیبی پرریسک است، منتظر پولبک یا ساختار جدید بمان');
    if (!trendStrengthReady) blockers.push('قدرت روند (ADX) به حداقل ۱۸ نرسیده یا داده کافی نیست');
    if (!higherTimeframeDirection) blockers.push('تأیید تایم‌فریم بالاتر در دسترس نیست');
    else if (score >= 0 && higherTimeframeDirection !== 'صعودی') blockers.push('تایم‌فریم بالاتر روند صعودی را تأیید نمی‌کند');
    else if (score < 0 && higherTimeframeDirection !== 'نزولی') blockers.push('تایم‌فریم بالاتر روند نزولی را تأیید نمی‌کند');
    tradePlan = { side: 'فعلاً صبر', entry: null, stop: null, target1: null, target2: null, trigger: 'تا تأیید هم‌زمان دو تایم‌فریم، قدرت روند و شکست معتبر سطح', riskReward: null, validityBars: 0, reason: blockers.length ? blockers.join('؛ ') : 'فیلترهای ورود هم‌زمان تأیید نشده‌اند؛ فعلاً معامله نکردن منطقی‌تر است.' };
  }

  return {
    last, ema20, ema50, ema200, emaLongPeriod, rsi: rsi14, macd, macdSignal, macdHistogram, atr, adx, higherTimeframeDirection,
    bollingerUpper: mean + 2 * deviation, bollingerMiddle: mean, bollingerLower: mean - 2 * deviation,
    support, resistance, score, direction, reasons, count: candles.length,
    updatedAt: normalizeTimestamp(candles.at(-1).time), tradePlan
  };
}
