const TICKER_BLACKLIST = new Set([
  'A', 'I', 'AM', 'PM', 'CEO', 'IPO', 'ETF', 'USD', 'EUR', 'GBP',
  'GDP', 'CPI', 'FBI', 'SEC', 'FDA', 'DOJ', 'WSB', 'IMO', 'FYI',
  'LOL', 'OMG', 'WTF', 'BTW', 'YOLO', 'FOMO', 'ATH', 'ATL', 'EOD',
  'EPS', 'PE', 'DD', 'OTC', 'ITM', 'OTM', 'IV', 'DTE', 'PT',
  'BUY', 'SELL', 'HOLD', 'LONG', 'SHORT', 'CALLS', 'PUTS', 'MOON',
]);

const TICKER_REGEX = /\$([A-Z]{1,5})\b/g;

export function extractTickers(tweets) {
  const picks = [];

  for (const tweet of tweets) {
    const { text, date } = tweet;
    let match;

    TICKER_REGEX.lastIndex = 0;

    while ((match = TICKER_REGEX.exec(text)) !== null) {
      const ticker = match[1];

      if (TICKER_BLACKLIST.has(ticker)) {
        continue;
      }

      picks.push({
        ticker,
        date,
        tweetText: text,
      });
    }
  }

  return picks;
}
