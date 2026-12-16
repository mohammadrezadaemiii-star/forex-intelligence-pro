import React, { useEffect, useId, useRef } from 'react';

const WIDGETS = {
  advanced: 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js',
  mini: 'https://s3.tradingview.com/external-embedding/embed-widget-mini-symbol-overview.js'
};

export default function TradingViewWidget({ symbol, type = 'mini', height = 220, interval = '60', locale = 'en' }) {
  const hostRef = useRef(null);
  const reactId = useId().replace(/:/g, '');
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.innerHTML = '';
    const container = document.createElement('div');
    container.className = 'tradingview-widget-container__widget';
    container.style.width = '100%';
    container.style.height = '100%';
    host.appendChild(container);
    const attribution = document.createElement('div');
    attribution.className = 'tradingview-widget-copyright';
    const link = document.createElement('a');
    link.href = 'https://www.tradingview.com/';
    link.target = '_blank';
    link.rel = 'noopener nofollow';
    link.textContent = 'Track markets on TradingView';
    attribution.appendChild(link);
    host.appendChild(attribution);

    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = WIDGETS[type];
    script.async = true;
    const common = {
      symbol,
      width: '100%',
      height,
      locale:locale==='fa'?'fa_IR':locale,
      colorTheme: 'dark',
      isTransparent: true,
      autosize: true,
      support_host: 'https://www.tradingview.com'
    };
    const config = type === 'advanced'
      ? {
          ...common,
          interval,
          timezone: 'Etc/UTC',
          theme: 'dark',
          style: '1',
          backgroundColor: '#101a28',
          gridColor: 'rgba(255,255,255,0.055)',
          allow_symbol_change: true,
          save_image: false,
          calendar: false,
          hide_side_toolbar: false,
          hide_top_toolbar: false,
          hide_legend: false,
          hide_volume: false,
          withdateranges: true,
          details: false,
          hotlist: false,
          watchlist: [],
          studies: ['RSI@tv-basicstudies', 'MACD@tv-basicstudies', 'MASimple@tv-basicstudies']
        }
      : {
          ...common,
          dateRange: '1M',
          colorTheme: 'dark',
          isTransparent: true,
          largeChartUrl: '',
          chartOnly: false,
          noTimeScale: false,
          valuesTracking: '1',
          changeMode: 'price-and-percent',
          chartType: 'area'
        };
    script.innerHTML = JSON.stringify(config);
    host.appendChild(script);
    return () => { host.innerHTML = ''; };
  }, [symbol, type, height, interval, locale]);

  return <div ref={hostRef} id={`tv-${reactId}`} className={`tradingview-widget-container tv-embed tv-${type}`} style={{ height }} aria-label={`TradingView chart for ${symbol}`} />;
}
