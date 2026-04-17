# Stock Picks Backtester

A web app that backtests stock picks from X (Twitter) users. Enter a username, and the app scrapes their tweets for `$TICKER` mentions, fetches historical price data from Yahoo Finance, and calculates how each pick performed over time.

## Prerequisites

- **Node.js** v18 or later
- **Google Chrome** installed (used for tweet scraping via headless browser)

## Setup

```bash
# Install all dependencies (server + client)
npm run install-all

# Start the app (Express server + React dev server)
npm run dev
```

The app will be available at `http://localhost:3000`. The API server runs on port 3001.

If Chrome is not in a standard location, set the `CHROME_PATH` environment variable:

```bash
CHROME_PATH=/path/to/chrome npm run dev
```

## How It Works

### 1. Tweet Scraping

The app loads the user's X profile in a headless Chrome instance and intercepts the `UserTweets` GraphQL API response that X's own frontend makes. This yields up to 100 recent tweets with full text and timestamps, without requiring any API keys.

### 2. Ticker Extraction

Each tweet is scanned for cashtag patterns — `$` followed by 1-5 uppercase letters (e.g. `$AAPL`, `$TSLA`). A blacklist filters out common false positives like `$USD`, `$CEO`, `$IPO`, `$YOLO`, etc.

Each mention is treated as a separate pick. If the same ticker appears in two different tweets, those are two independent picks with different entry dates.

### 3. Backtesting Each Pick

For every extracted pick, the backtester:

1. **Determines the entry price.** Fetches daily historical data from Yahoo Finance starting from the tweet date. The entry price is the closing price on the tweet date, or the next available trading day if the tweet fell on a weekend or holiday.

2. **Calculates period returns.** For each time window, the app finds the closing price on the nearest trading day to the target date and computes the simple percentage return:

   ```
   return = ((price_at_period - entry_price) / entry_price) × 100
   ```

   The four periods are:
   - **1 Week (1W):** 7 calendar days after the tweet
   - **1 Month (1M):** 30 calendar days after the tweet
   - **3 Months (3M):** 90 calendar days after the tweet
   - **Current:** the most recent closing price available

   A period return is only calculated if enough time has elapsed. For example, a tweet from 2 weeks ago will show 1W and Current returns, but 1M and 3M will display as `--`.

3. **Handles errors gracefully.** Invalid tickers or tickers with no Yahoo Finance data are flagged with an error message rather than crashing the analysis.

### 4. Summary Statistics

After all picks are backtested, the app computes aggregate stats using the **current return** of each pick:

- **Total Picks:** number of `$TICKER` mentions found
- **Avg Return:** arithmetic mean of current returns across all valid picks
- **Win Rate:** percentage of picks with a current return >= 0%
- **Best Pick:** the ticker with the highest current return
- **Worst Pick:** the ticker with the lowest current return

Picks that errored (invalid ticker, no data) are excluded from summary calculations.

### 5. Portfolio Simulation

The app simulates what would have happened if you invested $10,000 by splitting it equally across all valid picks (equal-weight allocation).

**How it works:**

1. Take the initial investment ($10,000) and divide it by the number of valid picks. For example, 5 valid picks = $2,000 per position.
2. For each position, calculate its final value using the current return:

   ```
   position_value = allocation × (1 + current_return / 100)
   ```

3. Sum all position values to get the total portfolio value.
4. Derive the overall P&L and return percentage:

   ```
   pnl = final_value - initial_investment
   return_pct = (pnl / initial_investment) × 100
   ```

**Example:** If you have 3 picks with current returns of +20%, -10%, and +50%, each gets $3,333.33:

| Pick | Allocation | Return | Final Value |
|------|-----------|--------|-------------|
| A    | $3,333.33 | +20%   | $4,000.00   |
| B    | $3,333.33 | -10%   | $3,000.00   |
| C    | $3,333.33 | +50%   | $5,000.00   |
| **Total** | **$10,000** | **+20%** | **$12,000.00** |

This is displayed as a prominent card at the top of the results: the overall return percentage, dollar P&L, and final portfolio value.

**Note:** If the same ticker is mentioned in multiple tweets, each mention is treated as an independent position with its own entry date and allocation. This reflects the fact that each tweet represents a distinct call at a distinct price.

### Manual Input Mode

If the scraper can't reach X or you want to test specific picks, switch to the "Paste Tweets" tab. Enter one tweet per line, optionally prefixed with a date:

```
2025-06-15 | $AAPL looking strong here
2025-07-01 | Loading up on $TSLA and $NVDA
$MSFT is a buy at these levels
```

Lines without a date prefix are treated as if tweeted today.

## Project Structure

```
├── server/
│   ├── index.js                 # Express server (port 3001)
│   ├── routes/backtest.js       # API endpoints
│   └── services/
│       ├── tweetScraper.js      # Headless Chrome tweet scraping
│       ├── tickerExtractor.js   # $TICKER regex extraction
│       └── backtester.js        # Yahoo Finance price lookup + return calculation
├── client/
│   ├── public/index.html
│   └── src/
│       ├── App.js               # React UI
│       └── App.css              # Dark theme styles
└── package.json
```

## Limitations

- The scraper fetches up to ~100 recent tweets per account. Older tweets are not captured.
- Scraping takes 10-15 seconds per request since it launches a headless browser.
- Only explicit `$TICKER` cashtag mentions are detected. Plain text references like "buy Apple" are not picked up.
- Returns are based on daily closing prices, not intraday prices at the time of the tweet.
- This is not financial advice.
