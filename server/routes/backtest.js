import express from 'express';
import { scrapeTweets } from '../services/tweetScraper.js';
import { extractTickers } from '../services/tickerExtractor.js';
import { backtestPicks } from '../services/backtester.js';

const router = express.Router();

const INITIAL_INVESTMENT = 10000;

function buildResponse(username, picks, results) {
  const validResults = results.filter((r) => !r.error && r.currentReturn != null);
  const returns = validResults.map((r) => r.currentReturn);
  const avgReturn = returns.length > 0
    ? parseFloat((returns.reduce((a, b) => a + b, 0) / returns.length).toFixed(1))
    : null;
  const winRate = returns.length > 0
    ? parseFloat(((returns.filter((r) => r >= 0).length / returns.length) * 100).toFixed(0))
    : null;

  let bestPick = null;
  let worstPick = null;
  for (const r of validResults) {
    if (!bestPick || r.currentReturn > bestPick.currentReturn) bestPick = r;
    if (!worstPick || r.currentReturn < worstPick.currentReturn) worstPick = r;
  }

  let portfolio = { initialInvestment: INITIAL_INVESTMENT, finalValue: null, returnPct: null, pnl: null };
  if (validResults.length > 0) {
    const allocationPerPick = INITIAL_INVESTMENT / validResults.length;
    let totalFinalValue = 0;
    for (const r of validResults) {
      totalFinalValue += allocationPerPick * (1 + r.currentReturn / 100);
    }
    portfolio.finalValue = parseFloat(totalFinalValue.toFixed(2));
    portfolio.pnl = parseFloat((totalFinalValue - INITIAL_INVESTMENT).toFixed(2));
    portfolio.returnPct = parseFloat((((totalFinalValue - INITIAL_INVESTMENT) / INITIAL_INVESTMENT) * 100).toFixed(1));
  }

  const picksMapped = results.map((r) => ({
    ticker: r.ticker,
    tweetDate: r.tweetDate,
    tweetText: r.tweetText,
    entryPrice: r.entryPrice ?? null,
    entryDate: r.entryDate ?? null,
    returns: r.error ? null : {
      '1w': r.oneWeekReturn,
      '1m': r.oneMonthReturn,
      '3m': r.threeMonthReturn,
      current: r.currentReturn,
    },
    currentPrice: r.currentPrice ?? null,
    error: r.error || null,
  }));

  return {
    username: username || 'manual',
    picks: picksMapped,
    summary: {
      totalPicks: picks.length,
      avgReturn,
      winRate,
      bestPick: bestPick ? { ticker: bestPick.ticker, return: bestPick.currentReturn } : null,
      worstPick: worstPick ? { ticker: worstPick.ticker, return: worstPick.currentReturn } : null,
      portfolio,
    },
  };
}

const emptyResponse = (username) => ({
  username,
  picks: [],
  summary: {
    totalPicks: 0,
    avgReturn: null,
    winRate: null,
    bestPick: null,
    worstPick: null,
    portfolio: { initialInvestment: INITIAL_INVESTMENT, finalValue: null, returnPct: null, pnl: null },
  },
  message: 'No stock ticker mentions ($TICKER) found.',
});

router.post('/backtest', async (req, res) => {
  try {
    const { username } = req.body;

    if (!username || typeof username !== 'string') {
      return res.status(400).json({ error: 'A valid Twitter/X username is required.' });
    }

    const cleanUsername = username.replace(/^@/, '').trim();
    if (!cleanUsername) {
      return res.status(400).json({ error: 'A valid Twitter/X username is required.' });
    }

    console.log(`Starting backtest for @${cleanUsername}`);

    const tweets = await scrapeTweets(cleanUsername);
    console.log(`Fetched ${tweets.length} tweets for @${cleanUsername}`);

    const picks = extractTickers(tweets);
    console.log(`Extracted ${picks.length} ticker mentions`);

    if (picks.length === 0) {
      return res.json(emptyResponse(cleanUsername));
    }

    const results = await backtestPicks(picks);
    console.log(`Backtested ${results.length} picks`);

    return res.json(buildResponse(cleanUsername, picks, results));
  } catch (err) {
    console.error('Backtest route error:', err);
    return res.status(500).json({ error: err.message || 'Something went wrong during backtesting.' });
  }
});

router.post('/backtest-manual', async (req, res) => {
  try {
    const { tweets: rawTweets } = req.body;

    if (!rawTweets || typeof rawTweets !== 'string' || !rawTweets.trim()) {
      return res.status(400).json({ error: 'Please paste some tweets containing $TICKER mentions.' });
    }

    const lines = rawTweets.split('\n').filter((l) => l.trim());
    const datePattern = /^(\d{4}-\d{2}-\d{2})\s*[|\-:]\s*/;
    const tweets = lines.map((line) => {
      const dateMatch = line.match(datePattern);
      if (dateMatch) {
        return {
          text: line.replace(datePattern, '').trim(),
          date: new Date(dateMatch[1]),
        };
      }
      return { text: line.trim(), date: new Date() };
    });

    console.log(`Manual input: ${tweets.length} entries`);

    const picks = extractTickers(tweets);
    console.log(`Extracted ${picks.length} ticker mentions`);

    if (picks.length === 0) {
      return res.json(emptyResponse('manual'));
    }

    const results = await backtestPicks(picks);
    console.log(`Backtested ${results.length} picks`);

    return res.json(buildResponse('manual', picks, results));
  } catch (err) {
    console.error('Manual backtest error:', err);
    return res.status(500).json({ error: err.message || 'Something went wrong during backtesting.' });
  }
});

export default router;
