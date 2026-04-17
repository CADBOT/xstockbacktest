import { parseStringPromise } from 'xml2js';

const NITTER_INSTANCES = [
  'nitter.net',
  'nitter.privacydev.net',
  'nitter.poast.org',
  'nitter.cz',
  'nitter.1d4.us',
  'nitter.kavin.rocks',
];

const FETCH_TIMEOUT_MS = 10000;

async function fetchRssFromInstance(instance, username) {
  const url = `https://${instance}/${username}/rss`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; StockBacktestBot/1.0)',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${instance}`);
    }

    const xml = await response.text();
    if (!xml || !xml.includes('<rss')) {
      throw new Error(`Invalid RSS response from ${instance}`);
    }

    return xml;
  } finally {
    clearTimeout(timeout);
  }
}

async function parseRss(xml) {
  const result = await parseStringPromise(xml, { explicitArray: false });

  const channel = result?.rss?.channel;
  if (!channel || !channel.item) {
    return [];
  }

  const items = Array.isArray(channel.item) ? channel.item : [channel.item];

  return items
    .map((item) => {
      const text = item.title || item.description || '';
      const dateStr = item.pubDate || '';
      const date = dateStr ? new Date(dateStr) : null;

      if (!text || !date || isNaN(date.getTime())) {
        return null;
      }

      return { text, date };
    })
    .filter(Boolean);
}

export async function scrapeTweets(username) {
  const errors = [];

  for (const instance of NITTER_INSTANCES) {
    try {
      console.log(`Trying nitter instance: ${instance}`);
      const xml = await fetchRssFromInstance(instance, username);
      const tweets = await parseRss(xml);
      console.log(`Success: got ${tweets.length} tweets from ${instance}`);
      return tweets;
    } catch (err) {
      const msg = `${instance}: ${err.message}`;
      console.warn(`Nitter instance failed — ${msg}`);
      errors.push(msg);
    }
  }

  throw new Error(
    'Unable to fetch tweets automatically. Public nitter instances are currently unavailable. ' +
    'Please use the "Paste Tweets" tab to manually input tweets with $TICKER mentions.'
  );
}
