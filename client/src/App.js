import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
} from 'recharts';
import './App.css';

function App() {
  const [mode, setMode] = useState('username');
  const [username, setUsername] = useState('');
  const [manualTweets, setManualTweets] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResults(null);

    try {
      let res;
      if (mode === 'username') {
        const trimmed = username.trim().replace(/^@/, '');
        if (!trimmed) return;
        res = await fetch('/api/backtest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: trimmed }),
        });
      } else {
        if (!manualTweets.trim()) return;
        res = await fetch('/api/backtest-manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tweets: manualTweets }),
        });
      }

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `Request failed with status ${res.status}`);
      }

      const data = await res.json();
      setResults(data);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const formatReturn = (val) => {
    if (val == null || val === undefined) return '--';
    const sign = val >= 0 ? '+' : '';
    return `${sign}${val.toFixed(1)}%`;
  };

  const returnClass = (val) => {
    if (val == null || val === undefined) return '';
    return val >= 0 ? 'positive' : 'negative';
  };

  const truncateText = (text, maxLen = 80) => {
    if (!text) return '';
    return text.length > maxLen ? text.substring(0, maxLen) + '...' : text;
  };

  const chartData = results
    ? results.picks
        .filter((p) => !p.error && p.returns?.current != null)
        .map((p) => ({
          ticker: p.ticker,
          return: p.returns.current,
        }))
        .sort((a, b) => b.return - a.return)
    : [];

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const val = payload[0].value;
      return (
        <div className="chart-tooltip">
          <p className="chart-tooltip-label">{label}</p>
          <p className={returnClass(val)}>{formatReturn(val)}</p>
        </div>
      );
    }
    return null;
  };

  const formatDollar = (val) => {
    if (val == null) return '--';
    const prefix = val >= 0 ? '+$' : '-$';
    return prefix + Math.abs(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const canSubmit = mode === 'username'
    ? username.trim().length > 0
    : manualTweets.trim().length > 0;

  return (
    <div className="app">
      <header className="header">
        <h1 className="title">Stock Picks Backtester</h1>
        <p className="subtitle">Backtest any X user's stock picks</p>
      </header>

      <main className="main">
        <div className="mode-toggle">
          <button
            className={`mode-btn ${mode === 'username' ? 'active' : ''}`}
            onClick={() => setMode('username')}
          >
            Scrape Username
          </button>
          <button
            className={`mode-btn ${mode === 'manual' ? 'active' : ''}`}
            onClick={() => setMode('manual')}
          >
            Paste Tweets
          </button>
        </div>

        <form className="search-form" onSubmit={handleSubmit}>
          {mode === 'username' ? (
            <div className="input-group">
              <span className="input-prefix">@</span>
              <input
                type="text"
                className="username-input"
                placeholder="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
              />
            </div>
          ) : (
            <div className="manual-input-wrapper">
              <textarea
                className="manual-input"
                placeholder={
                  'Paste tweets here, one per line.\n' +
                  'Optionally prefix with date:\n\n' +
                  '2025-06-15 | $AAPL looking strong here\n' +
                  '2025-07-01 | Loading up on $TSLA $NVDA\n' +
                  '$MSFT is a buy at these levels'
                }
                value={manualTweets}
                onChange={(e) => setManualTweets(e.target.value)}
                disabled={loading}
                rows={8}
              />
            </div>
          )}
          <button
            type="submit"
            className="analyze-btn"
            disabled={loading || !canSubmit}
          >
            {loading ? (
              <span className="btn-loading">
                <span className="spinner" />
                Analyzing...
              </span>
            ) : (
              'Analyze'
            )}
          </button>
        </form>

        {error && (
          <div className="error-card">
            <span className="error-icon">!</span>
            <p>{error}</p>
          </div>
        )}

        {loading && (
          <div className="loading-section">
            <div className="loading-spinner" />
            <p className="loading-text">
              {mode === 'username'
                ? 'Scanning tweets and fetching stock data...'
                : 'Extracting tickers and fetching stock data...'}
            </p>
            <p className="loading-subtext">This may take a minute</p>
          </div>
        )}

        {results && !loading && (
          <div className="results">
            <div className="results-header">
              <h2>
                Results for{' '}
                <span className="highlight">
                  {results.username === 'manual'
                    ? 'Manual Input'
                    : `@${results.username}`}
                </span>
              </h2>
              {results.message && (
                <p className="results-message">{results.message}</p>
              )}
            </div>

            {results.summary && results.summary.totalPicks > 0 && (
              <>
                {results.summary.portfolio && results.summary.portfolio.finalValue != null && (
                  <div className="portfolio-card">
                    <span className="portfolio-label">
                      Portfolio Performance (${results.summary.portfolio.initialInvestment.toLocaleString()} equal-weight investment)
                    </span>
                    <div className="portfolio-values">
                      <span className={`portfolio-return ${returnClass(results.summary.portfolio.returnPct)}`}>
                        {formatReturn(results.summary.portfolio.returnPct)}
                      </span>
                      <span className={`portfolio-pnl ${returnClass(results.summary.portfolio.pnl)}`}>
                        {formatDollar(results.summary.portfolio.pnl)}
                      </span>
                    </div>
                    <span className="portfolio-final">
                      Final value: ${results.summary.portfolio.finalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                <div className="summary-grid">
                  <div className="summary-card">
                    <span className="summary-label">Total Picks</span>
                    <span className="summary-value">
                      {results.summary.totalPicks}
                    </span>
                  </div>
                  <div className="summary-card">
                    <span className="summary-label">Avg Return</span>
                    <span
                      className={`summary-value ${returnClass(results.summary.avgReturn)}`}
                    >
                      {formatReturn(results.summary.avgReturn)}
                    </span>
                  </div>
                  <div className="summary-card">
                    <span className="summary-label">Win Rate</span>
                    <span className="summary-value">
                      {results.summary.winRate != null
                        ? `${results.summary.winRate}%`
                        : '--'}
                    </span>
                  </div>
                  <div className="summary-card best-pick">
                    <span className="summary-label">Best Pick</span>
                    <span className="summary-value positive">
                      {results.summary.bestPick
                        ? `${results.summary.bestPick.ticker} (${formatReturn(results.summary.bestPick.return)})`
                        : '--'}
                    </span>
                  </div>
                  <div className="summary-card worst-pick">
                    <span className="summary-label">Worst Pick</span>
                    <span className="summary-value negative">
                      {results.summary.worstPick
                        ? `${results.summary.worstPick.ticker} (${formatReturn(results.summary.worstPick.return)})`
                        : '--'}
                    </span>
                  </div>
                </div>

                {chartData.length > 0 && (
                  <div className="chart-card">
                    <h3 className="card-title">Returns by Ticker</h3>
                    <div className="chart-container">
                      <ResponsiveContainer width="100%" height={350}>
                        <BarChart
                          data={chartData}
                          margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#2a2a4a"
                          />
                          <XAxis
                            dataKey="ticker"
                            tick={{ fill: '#aaa', fontSize: 12 }}
                            axisLine={{ stroke: '#2a2a4a' }}
                            tickLine={{ stroke: '#2a2a4a' }}
                          />
                          <YAxis
                            tick={{ fill: '#aaa', fontSize: 12 }}
                            axisLine={{ stroke: '#2a2a4a' }}
                            tickLine={{ stroke: '#2a2a4a' }}
                            tickFormatter={(v) => `${v}%`}
                          />
                          <Tooltip content={<CustomTooltip />} />
                          <ReferenceLine
                            y={0}
                            stroke="#555"
                            strokeDasharray="3 3"
                          />
                          <Bar
                            dataKey="return"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={60}
                          >
                            {chartData.map((entry, index) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={
                                  entry.return >= 0 ? '#00b894' : '#e94560'
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                <div className="table-card">
                  <h3 className="card-title">Detailed Picks</h3>
                  <div className="table-wrapper">
                    <table className="picks-table">
                      <thead>
                        <tr>
                          <th>Ticker</th>
                          <th>Tweet Date</th>
                          <th>Tweet</th>
                          <th>Entry Price</th>
                          <th>1W</th>
                          <th>1M</th>
                          <th>3M</th>
                          <th>Current</th>
                        </tr>
                      </thead>
                      <tbody>
                        {results.picks.map((pick, i) => (
                          <tr
                            key={i}
                            className={pick.error ? 'row-error' : ''}
                          >
                            <td className="ticker-cell">{pick.ticker}</td>
                            <td className="date-cell">
                              {pick.tweetDate || '--'}
                            </td>
                            <td className="tweet-cell" title={pick.tweetText}>
                              {truncateText(pick.tweetText)}
                            </td>
                            <td className="price-cell">
                              {pick.entryPrice != null
                                ? `$${pick.entryPrice.toFixed(2)}`
                                : '--'}
                            </td>
                            {pick.error ? (
                              <td colSpan={4} className="error-cell">
                                {pick.error}
                              </td>
                            ) : (
                              <>
                                <td
                                  className={returnClass(pick.returns?.['1w'])}
                                >
                                  {formatReturn(pick.returns?.['1w'])}
                                </td>
                                <td
                                  className={returnClass(pick.returns?.['1m'])}
                                >
                                  {formatReturn(pick.returns?.['1m'])}
                                </td>
                                <td
                                  className={returnClass(pick.returns?.['3m'])}
                                >
                                  {formatReturn(pick.returns?.['3m'])}
                                </td>
                                <td
                                  className={returnClass(
                                    pick.returns?.current
                                  )}
                                >
                                  {formatReturn(pick.returns?.current)}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </main>

      <footer className="footer">
        <p>Data sourced from Yahoo Finance. Not financial advice.</p>
      </footer>
    </div>
  );
}

export default App;
