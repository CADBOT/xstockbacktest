import puppeteer from 'puppeteer-core';

import { existsSync } from 'fs';

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

function findChrome() {
  for (const p of CHROME_PATHS) {
    if (existsSync(p)) return p;
  }
  throw new Error(
    'Chrome/Chromium not found. Install Google Chrome or set the CHROME_PATH environment variable.'
  );
}

function extractTweetsFromResponse(rawBody) {
  const data = JSON.parse(rawBody);
  const timeline = data.data?.user?.result?.timeline?.timeline
    || data.data?.user?.result?.timeline_v2?.timeline;
  if (!timeline) return [];

  const tweets = [];
  for (const inst of (timeline.instructions || [])) {
    for (const entry of (inst.entries || [])) {
      const result = entry.content?.itemContent?.tweet_results?.result;
      if (!result) continue;
      const legacy = (result.tweet || result).legacy;
      if (!legacy?.full_text) continue;
      tweets.push({
        text: legacy.full_text,
        date: new Date(legacy.created_at),
      });
    }
  }

  return tweets.sort((a, b) => b.date - a.date);
}

export async function scrapeTweets(username) {
  console.log(`Launching browser to scrape @${username}...`);

  const browser = await puppeteer.launch({
    executablePath: findChrome(),
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    const page = await browser.newPage();
    await page.setUserAgent(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    );

    await page.setRequestInterception(true);

    let rawBody = null;
    page.on('request', (req) => req.continue());
    page.on('response', async (resp) => {
      if (resp.url().includes('UserTweets') && !rawBody) {
        try {
          rawBody = (await resp.buffer()).toString();
        } catch {}
      }
    });

    await page.goto(`https://x.com/${username}`, {
      waitUntil: 'networkidle2',
      timeout: 30000,
    });

    await new Promise((r) => setTimeout(r, 4000));

    if (!rawBody) {
      const pageContent = await page.content();
      if (pageContent.includes('This account doesn') || pageContent.includes('Account suspended')) {
        throw new Error(`Account @${username} not found or suspended.`);
      }
      throw new Error('Could not capture tweet data. The page may have required login.');
    }

    const tweets = extractTweetsFromResponse(rawBody);
    console.log(`Scraped ${tweets.length} tweets from @${username}`);

    if (tweets.length === 0) {
      throw new Error(`No tweets found for @${username}. The account may have no public posts.`);
    }

    return tweets;
  } finally {
    await browser.close();
  }
}
