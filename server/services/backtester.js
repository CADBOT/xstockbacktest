import YahooFinance from 'yahoo-finance2';

const yahooFinance = new YahooFinance();

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const ONE_WEEK_MS = 7 * ONE_DAY_MS;
const ONE_MONTH_MS = 30 * ONE_DAY_MS;
const THREE_MONTHS_MS = 90 * ONE_DAY_MS;

function toDateString(date) {
  return date.toISOString().split('T')[0];
}

function pctReturn(entry, target) {
  if (!entry || entry === 0) return null;
  return parseFloat((((target - entry) / entry) * 100).toFixed(2));
}

function findClosestQuote(quotes, targetDate) {
  if (!quotes || quotes.length === 0) return null;

  const targetTime = targetDate.getTime();
  let best = null;
  let bestDiff = Infinity;

  for (const q of quotes) {
    const qTime = new Date(q.date).getTime();
    const diff = qTime - targetTime;

    if (diff >= 0 && diff < bestDiff) {
      best = q;
      bestDiff = diff;
    }
  }

  if (!best) {
    bestDiff = Infinity;
    for (const q of quotes) {
      const qTime = new Date(q.date).getTime();
      const diff = Math.abs(qTime - targetTime);
      if (diff < bestDiff) {
        best = q;
        bestDiff = diff;
      }
    }
  }

  return best;
}

async function backtestSinglePick(pick) {
  const { ticker, date, tweetText } = pick;
  const pickDate = new Date(date);
  const now = new Date();

  const period1 = new Date(pickDate.getTime() - ONE_DAY_MS);
  const period2 = now;

  try {
    const chartResult = await yahooFinance.chart(ticker, {
      period1: toDateString(period1),
      period2: toDateString(period2),
      interval: '1d',
    });

    const quotes = chartResult?.quotes;
    if (!quotes || quotes.length === 0) {
      return {
        ticker,
        tweetDate: toDateString(pickDate),
        tweetText,
        error: 'No historical data available for this ticker.',
      };
    }

    const entryQuote = findClosestQuote(quotes, pickDate);
    if (!entryQuote || entryQuote.close == null) {
      return {
        ticker,
        tweetDate: toDateString(pickDate),
        tweetText,
        error: 'Could not determine entry price.',
      };
    }

    const entryPrice = entryQuote.close;
    const entryDate = toDateString(new Date(entryQuote.date));

    const oneWeekDate = new Date(pickDate.getTime() + ONE_WEEK_MS);
    const oneMonthDate = new Date(pickDate.getTime() + ONE_MONTH_MS);
    const threeMonthDate = new Date(pickDate.getTime() + THREE_MONTHS_MS);

    const currentQuote = quotes[quotes.length - 1];
    const currentPrice = currentQuote?.close ?? null;

    const oneWeekQuote = now >= oneWeekDate ? findClosestQuote(quotes, oneWeekDate) : null;
    const oneMonthQuote = now >= oneMonthDate ? findClosestQuote(quotes, oneMonthDate) : null;
    const threeMonthQuote = now >= threeMonthDate ? findClosestQuote(quotes, threeMonthDate) : null;

    return {
      ticker,
      tweetDate: toDateString(pickDate),
      tweetText,
      entryPrice: parseFloat(entryPrice.toFixed(2)),
      entryDate,
      oneWeekReturn: oneWeekQuote?.close != null ? pctReturn(entryPrice, oneWeekQuote.close) : null,
      oneMonthReturn: oneMonthQuote?.close != null ? pctReturn(entryPrice, oneMonthQuote.close) : null,
      threeMonthReturn: threeMonthQuote?.close != null ? pctReturn(entryPrice, threeMonthQuote.close) : null,
      currentPrice: currentPrice != null ? parseFloat(currentPrice.toFixed(2)) : null,
      currentReturn: currentPrice != null ? pctReturn(entryPrice, currentPrice) : null,
      error: null,
    };
  } catch (err) {
    console.error(`Error backtesting ${ticker}:`, err.message);
    return {
      ticker,
      tweetDate: toDateString(pickDate),
      tweetText,
      error: `Failed to fetch data: ${err.message}`,
    };
  }
}

export async function backtestPicks(picks, concurrency = 3) {
  const results = [];

  for (let i = 0; i < picks.length; i += concurrency) {
    const batch = picks.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map(backtestSinglePick));
    results.push(...batchResults);
  }

  return results;
}
