#!/usr/bin/env node
/**
 * ApplyFlow Social Job Radar (Twitter/X + LinkedIn + YC Batch Tracker)
 *
 * Commands:
 *   node scripts/social-job-radar.mjs queries [--days 7]
 *   node scripts/social-job-radar.mjs extractor <x|linkedin-posts|linkedin-jobs>
 *   node scripts/social-job-radar.mjs filter <raw-posts.json> [--out ranked.json]
 *   node scripts/social-job-radar.mjs yc-status
 */

import fs from "node:fs";
import path from "node:path";

const APPLYFLOW_ROOT = process.env.APPLYFLOW_ROOT || process.cwd();
const DECISIONS_PATH = path.join(APPLYFLOW_ROOT, "decisions.md");
const OUTPUT_DIR = path.join(APPLYFLOW_ROOT, "output");
const MASTER_RANKING_PATH = path.join(OUTPUT_DIR, "yc-fresh-ft-20261203", "master-ranking.md");

function isoDateDaysAgo(days) {
  const d = new Date(Date.now() - days * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

function buildQueries(days = 7) {
  const sinceRecent = isoDateDaysAgo(Math.min(days, 3));
  const sinceWeek = isoDateDaysAgo(days);

  const xRaw = [
    {
      id: "x_yc_broad",
      label: "X (Broad): YC Hiring — Latest (catches any role/batch)",
      q: `(YC OR "Y Combinator") hiring -filter:retweets since:${sinceWeek}`,
    },
    {
      id: "x_yc_batches_recent",
      label: "X (Batches): Recent YC W25–W27 Hiring",
      q: `(W25 OR S25 OR F25 OR W26 OR S26 OR F26 OR W27 OR X26) (hiring OR "looking for") (engineer OR intern OR founding OR AI) -filter:retweets since:${sinceWeek}`,
    },
    {
      id: "x_india_broad",
      label: "X (Broad): Bengaluru / Mumbai / India Startup Hiring",
      q: `(Bengaluru OR Bangalore OR Mumbai OR "India remote") hiring (engineer OR intern OR developer OR AI) -filter:retweets since:${sinceWeek}`,
    },
    {
      id: "x_founding_broad",
      label: "X (Broad): Founding Engineer / Early Startup Hiring (Last 72h)",
      q: `hiring "founding engineer" -filter:retweets since:${sinceRecent}`,
    },
    {
      id: "x_founders_dm_broad",
      label: "X (Broad): Founders Asking for DMs / Email / GitHub (Last 72h)",
      q: `hiring (engineer OR intern) ("DM me" OR "DMs are open" OR "email me" OR "send your github") -filter:retweets since:${sinceRecent}`,
    },
    {
      id: "x_intern_2027_broad",
      label: "X (Broad): 6-Month / Jan 2027 / Winter Tech Internships",
      q: `hiring intern ("6 month" OR "6-month" OR "Jan 2027" OR "2027" OR Bengaluru OR Mumbai OR remote) -filter:retweets since:${sinceWeek}`,
    },
  ];

  const xQueries = xRaw.map((item) => ({
    ...item,
    url: `https://x.com/search?q=${encodeURIComponent(item.q)}&src=typed_query&f=live`,
  }));

  const linkedinPostRaw = [
    {
      id: "li_posts_yc_broad",
      label: "LinkedIn Posts (Broad): YC / Seed / Series A Hiring India (Latest)",
      keywords: `hiring ("YC" OR "Y Combinator" OR "Series A" OR "Seed") India`,
      datePosted: "past-week",
    },
    {
      id: "li_posts_blr_eng_broad",
      label: "LinkedIn Posts (Broad): Hiring Engineer Bengaluru (Latest, 24h)",
      keywords: `hiring engineer Bengaluru`,
      datePosted: "past-24h",
    },
    {
      id: "li_posts_mumbai_eng_broad",
      label: "LinkedIn Posts (Broad): Hiring Engineer Mumbai (Latest, Past Week)",
      keywords: `hiring engineer Mumbai`,
      datePosted: "past-week",
    },
    {
      id: "li_posts_intern_2027_broad",
      label: "LinkedIn Posts (Broad): Tech Intern 2027 / 6-Month India (Latest)",
      keywords: `hiring software intern India`,
      datePosted: "past-week",
    },
    {
      id: "li_posts_founding_india",
      label: "LinkedIn Posts (Broad): Founding Engineer India (Latest)",
      keywords: `hiring "founding engineer" India`,
      datePosted: "past-week",
    },
  ];

  const linkedinPostQueries = linkedinPostRaw.map((item) => ({
    ...item,
    url: `https://www.linkedin.com/search/results/content/?datePosted=%22${item.datePosted}%22&keywords=${encodeURIComponent(item.keywords)}&origin=FACETED_SEARCH&sortBy=%22date_posted%22`,
  }));

  const linkedinJobQueries = [
    {
      id: "li_jobs_intern_india_24h",
      label: "LinkedIn Jobs: Software/AI/Design Internships India (Past 24h, Most Recent)",
      url: `https://www.linkedin.com/jobs/search/?f_E=1&f_TPR=r86400&geoId=102713980&keywords=${encodeURIComponent("Software OR AI OR Full Stack OR Backend OR Frontend OR Product Design Intern")}&sortBy=DD`,
    },
    {
      id: "li_jobs_fresher_blr_mum_24h",
      label: "LinkedIn Jobs: Fresher/Entry-Level SWE & AI — Bengaluru/Mumbai (Past 24h, Most Recent)",
      url: `https://www.linkedin.com/jobs/search/?f_E=2&f_TPR=r86400&geoId=102713980&keywords=${encodeURIComponent("Software Engineer OR AI Engineer OR Founding Engineer OR Full Stack")}&sortBy=DD`,
    },
  ];

  return {
    generated_at: new Date().toISOString(),
    since_recent: sinceRecent,
    since_week: sinceWeek,
    twitter: xQueries,
    linkedin_posts: linkedinPostQueries,
    linkedin_jobs: linkedinJobQueries,
  };
}

// Compact browser DOM extractors (run via evaluate_script in chrome-devtools)
const EXTRACTORS = {
  x: `(() => {
    const articles = Array.from(document.querySelectorAll('article[data-testid="tweet"]'));
    const emailRe = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}/g;
    return articles.map((el) => {
      const timeEl = el.querySelector('time');
      const postLink = timeEl?.closest('a')?.href || '';
      const textEl = el.querySelector('[data-testid="tweetText"]');
      const text = textEl ? textEl.innerText.trim() : '';
      const userEl = el.querySelector('[data-testid="User-Name"]');
      const userLines = userEl ? userEl.innerText.split('\\n').map(s => s.trim()).filter(Boolean) : [];
      const author = userLines[0] || '';
      const handle = userLines.find(s => s.startsWith('@')) || '';
      const links = Array.from(el.querySelectorAll('a[href]'))
        .map(a => ({ href: a.href, text: a.innerText.trim() }))
        .filter(l => l.href && !l.href.includes('/status/') && !l.href.includes('x.com/hashtag') && !l.href.endsWith(handle.replace('@', '')));
      const emails = Array.from(new Set(text.match(emailRe) || []));
      return {
        source: 'twitter',
        author,
        handle,
        profileUrl: handle ? 'https://x.com/' + handle.replace(/^@/, '') : '',
        postUrl: postLink,
        postedAt: timeEl?.getAttribute('datetime') || '',
        postedLabel: timeEl?.innerText?.trim() || '',
        text,
        emails,
        links: links.slice(0, 6),
      };
    }).filter(p => p.text.length > 20);
  })()`,

  "linkedin-posts": `(() => {
    const cards = Array.from(document.querySelectorAll('div.feed-shared-update-v2, li.reusable-search__result-container, div[data-urn*="activity"]'));
    const emailRe = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}/g;
    const seen = new Set();
    const out = [];
    for (const el of cards) {
      const text = (el.querySelector('.update-components-text, .feed-shared-update-v2__description, .break-words')?.innerText || el.innerText || '').trim();
      if (text.length < 35) continue;
      const key = text.slice(0, 100);
      if (seen.has(key)) continue;
      seen.add(key);
      const authorLink = el.querySelector('a[href*="/in/"], a[href*="/company/"]');
      const author = (el.querySelector('.update-components-actor__name span[aria-hidden="true"], .entity-result__title-text')?.innerText || authorLink?.innerText || '').split('\\n')[0].trim();
      const subtitle = (el.querySelector('.update-components-actor__description, .entity-result__primary-subtitle')?.innerText || '').split('\\n')[0].trim();
      const timeLabel = (el.querySelector('.update-components-actor__sub-description span[aria-hidden="true"], time')?.innerText || '').split('•')[0].trim();
      const urn = el.getAttribute('data-urn') || el.closest('[data-urn]')?.getAttribute('data-urn') || '';
      const postUrl = urn ? 'https://www.linkedin.com/feed/update/' + urn + '/' : (el.querySelector('a[href*="/feed/update/"]')?.href || '');
      const links = Array.from(el.querySelectorAll('a[href]'))
        .map(a => ({ href: a.href, text: a.innerText.trim() }))
        .filter(l => l.href && !l.href.includes('linkedin.com/search') && !l.href.includes('hashtag'));
      const emails = Array.from(new Set(text.match(emailRe) || []));
      out.push({
        source: 'linkedin-post',
        author,
        subtitle,
        profileUrl: authorLink?.href?.split('?')[0] || '',
        postUrl,
        postedLabel: timeLabel,
        text: text.slice(0, 1500),
        emails,
        links: links.slice(0, 8),
      });
    }
    return out;
  })()`,

  "linkedin-jobs": `(() => {
    const items = Array.from(document.querySelectorAll('li[data-occludable-job-id], .job-card-container'));
    return items.map((el) => {
      const id = el.getAttribute('data-occludable-job-id') || el.getAttribute('data-job-id') || '';
      const link = el.querySelector('a[href*="/jobs/view/"]');
      const title = (link?.innerText || el.querySelector('.job-card-list__title')?.innerText || '').split('\\n')[0].trim();
      const company = (el.querySelector('.artdeco-entity-lockup__subtitle, .job-card-container__primary-description')?.innerText || '').trim();
      const location = (el.querySelector('.artdeco-entity-lockup__caption, .job-card-container__metadata-wrapper')?.innerText || '').trim();
      const easyApply = /easy apply/i.test(el.innerText);
      const postedLabel = (el.querySelector('time')?.innerText || '').trim();
      return {
        source: 'linkedin-job',
        jobId: id,
        title,
        company,
        location,
        easyApply,
        postedLabel,
        postUrl: id ? 'https://www.linkedin.com/jobs/view/' + id + '/' : (link?.href?.split('?')[0] || ''),
      };
    }).filter(j => j.title);
  })()`,
};

function loadPriorHistoryText() {
  let blob = "";
  if (fs.existsSync(DECISIONS_PATH)) {
    blob += fs.readFileSync(DECISIONS_PATH, "utf8").toLowerCase();
  }
  const csvPath = path.join(OUTPUT_DIR, "spreadsheets", "Applyflow-Applications.csv");
  if (fs.existsSync(csvPath)) {
    blob += "\n" + fs.readFileSync(csvPath, "utf8").toLowerCase();
  }
  if (fs.existsSync(OUTPUT_DIR)) {
    const dirs = fs.readdirSync(OUTPUT_DIR);
    blob += "\n" + dirs.join("\n").toLowerCase();
  }
  return blob;
}

const HARD_EXCLUDE_PATTERNS = [
  { reason: "senior_only_yoe", re: /\b([3-9]\+?\s*(?:years|yrs)|2\+\s*(?:years|yrs)\s*(?:of\s+)?(?:experience|exp)|5\+\s*yrs|staff engineer|principal engineer|lead engineer|vp of engineering|engineering manager|head of engineering|director of engineering)\b/i },
  { reason: "non_tech_role", re: /\b(content writer|copywriter|social media manager|sales executive|business development executive|bdr|sdr|telecaller|cold caller|hr recruiter|talent acquisition intern|seo intern|digital marketing intern)\b/i },
  { reason: "us_auth_only", re: /\b(us citizens? only|must be authorized to work in the u\.?s\.? without sponsorship|security clearance required|ts\/sci|no visa sponsorship)\b/i },
  { reason: "unpaid_or_low_pay", re: /\b(unpaid internship|unpaid role|stipend[:\s]*(?:rs\.?|₹)?\s*[1-9],?000\b|₹\s*1[0-5]k\/?mo)\b/i },
];

const POSITIVE_SIGNALS = [
  { tag: "yc_recent", pts: 35, re: /\b(yc\s*[wsfx]2[4-7]|y combinator|yc[- ]backed|yc\s*(?:winter|summer|spring|fall)\s*202[5-7])\b/i },
  { tag: "funded_startup", pts: 22, re: /\b(series [ab]|seed round|pre-seed|raised \$|backed by|accel|peak xv|sequoia|lightspeed|nexus|a16z|blume|elevation|matrix|z47|general catalyst)\b/i },
  { tag: "blr_mumbai", pts: 24, re: /\b(bengaluru|bangalore|mumbai|koramangala|hsr|indiranagar|bkc|lower parel|powai)\b/i },
  { tag: "india_remote", pts: 18, re: /\b(india remote|remote.*india|remote worldwide|work from anywhere|anywhere in india|gurugram|gurgaon|hyderabad|pune|noida|delhi ncr)\b/i },
  { tag: "intern_6mo", pts: 25, re: /\b(6[- ]month|six[- ]month|jan(?:uary)?\s*2027|winter\s*2027|spring\s*2027|2027 batch|final[- ]year|pre-final|intern(?:ship)?\s*\+?\s*ppo)\b/i },
  { tag: "fresher_or_founding", pts: 20, re: /\b(fresher|new grad|0[-–]1|0[-–]2|entry[- ]level|founding engineer|founding ai|early[- ]career|junior software|sde[- ]?1|sde[- ]?i|forward deployed)\b/i },
  { tag: "direct_reach", pts: 18, re: /\b(dm me|dms? (?:are )?open|slide into|email me|mail me|send your github|github beats resume|@[a-z0-9.-]+\.[a-z]{2,})\b/i },
  { tag: "stack_match", pts: 16, re: /\b(react|typescript|next\.?js|node\.?js|postgres|python|llm|agent|ai engineer|playwright|chrome extension|three\.?js|webgl|bigquery|dbt|aws|docker|evals?)\b/i },
];

function recencyBonus(postedAt, postedLabel) {
  if (postedAt) {
    const hrs = (Date.now() - Date.parse(postedAt)) / 36e5;
    if (!Number.isNaN(hrs)) {
      if (hrs <= 6) return 35;
      if (hrs <= 24) return 28;
      if (hrs <= 72) return 18;
      if (hrs <= 168) return 10;
      return -10;
    }
  }
  const lbl = (postedLabel || "").toLowerCase();
  if (/^\d+\s*[ms]\b|just now|minute|hour|^\d+h\b/.test(lbl)) return 30;
  if (/^1d\b|yesterday|1 day/.test(lbl)) return 22;
  if (/^[23]d\b|[23] days/.test(lbl)) return 14;
  if (/^[4-7]d\b|1w\b|week/.test(lbl)) return 6;
  return 0;
}

function scoreAndFilter(posts) {
  const history = loadPriorHistoryText();
  const seenKeys = new Set();
  const kept = [];
  const rejected = [];

  for (const post of posts) {
    const text = [post.title, post.company, post.location, post.author, post.subtitle, post.text].filter(Boolean).join(" | ");
    const dedupKey = post.postUrl || text.slice(0, 120).toLowerCase();
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    // Check hard exclusions (unless explicitly overridden by intern/fresher in same post)
    const isInternOrFresher = /\b(intern|internship|fresher|new grad|0[-–]1|2027 batch)\b/i.test(text);
    const excludeReasons = [];
    for (const rule of HARD_EXCLUDE_PATTERNS) {
      if (rule.re.test(text)) {
        if (rule.reason === "senior_only_yoe" && isInternOrFresher) continue;
        excludeReasons.push(rule.reason);
      }
    }

    // Must look like a hiring/job post
    const looksHiring = post.source === "linkedin-job" || /\b(hiring|looking for|we['’]?re growing|join (?:us|our team)|open role|intern|internship|founding engineer|apply|dm me|send your)\b/i.test(text);
    if (!looksHiring) {
      rejected.push({ post, reasons: ["not_a_hiring_post"] });
      continue;
    }
    if (excludeReasons.length > 0) {
      rejected.push({ post, reasons: excludeReasons });
      continue;
    }

    let score = recencyBonus(post.postedAt, post.postedLabel);
    const tags = [];
    for (const sig of POSITIVE_SIGNALS) {
      if (sig.re.test(text)) {
        score += sig.pts;
        tags.push(sig.tag);
      }
    }
    if (post.emails && post.emails.length > 0) {
      score += 15;
      tags.push("has_email");
    }

    // Check prior contact / dedup hint against decisions.md
    const candidates = [post.company, post.author, ...(post.emails || []).map((e) => e.split("@")[1]?.split(".")[0])]
      .filter((s) => s && s.length >= 4)
      .map((s) => s.toLowerCase());
    const priorMatches = candidates.filter((c) => history.includes(c));

    kept.push({
      score,
      tags,
      prior_history_hint: priorMatches.length > 0 ? Array.from(new Set(priorMatches)) : [],
      ...post,
    });
  }

  kept.sort((a, b) => b.score - a.score);
  return { total_in: posts.length, kept_count: kept.length, rejected_count: rejected.length, kept, rejected };
}

function showYcStatus() {
  const ranking = fs.existsSync(MASTER_RANKING_PATH) ? fs.readFileSync(MASTER_RANKING_PATH, "utf8") : "";
  const decisions = fs.existsSync(DECISIONS_PATH) ? fs.readFileSync(DECISIONS_PATH, "utf8").toLowerCase() : "";
  const schedPath = path.join(OUTPUT_DIR, "schedule_mon_dec7_2026.json");
  const sched = fs.existsSync(schedPath) ? JSON.parse(fs.readFileSync(schedPath, "utf8")) : [];

  console.log("=== YC MASTER RANKING & PIPELINE STATUS ===");
  console.log(`Master ranking: ${MASTER_RANKING_PATH}`);
  console.log(`Unsent Mon Dec 7 bundle (${sched.length} emails ready in schedule_mon_dec7_2026.json):`);
  for (const item of sched) {
    const pdfOk = fs.existsSync(item.attachment);
    console.log(`  - ${item.company.padEnd(14)} | ${item.to.padEnd(34)} | pdf=${pdfOk}`);
  }
  console.log("\n=== REMAINING YC BATCHES (FROM master-ranking.md) ===");
  for (const line of ranking.split("\n")) {
    if (line.startsWith("## Batch") || line.startsWith("- **Batch")) {
      console.log(line);
    }
  }
  console.log("\n=== BATCH 3-5 DECISIONS.MD CHECK ===");
  const b35 = [
    "Sponge", "Rystic", "Acyclic", "Autoresearch", "Caveman", "Tesser", "Xulux", "Agent37", "Executor", "Almanac",
    "Kailash", "Waybill", "ProjectX", "Result", "Vouch", "usecarson", "Rote", "Ressl", "Munito", "Rhizome",
    "Primordiant", "Callbook", "Theseus", "UXDuck", "Ascenix", "Terse", "Electrodynamics", "AlphaDI", "Nuum", "Rowboat"
  ];
  const mentioned = b35.filter((n) => decisions.includes(n.toLowerCase()));
  const untouched = b35.filter((n) => !decisions.includes(n.toLowerCase()));
  console.log(`Mentioned in decisions.md (${mentioned.length}): ${mentioned.join(", ") || "none"}`);
  console.log(`Fresh / untouched in decisions.md (${untouched.length}): ${untouched.join(", ")}`);
}

const [, , cmd, arg1, ...rest] = process.argv;
if (cmd === "queries") {
  const daysIdx = rest.indexOf("--days");
  const days = arg1 === "--days" ? Number(rest[0] || 7) : daysIdx >= 0 ? Number(rest[daysIdx + 1] || 7) : 7;
  console.log(JSON.stringify(buildQueries(days), null, 2));
} else if (cmd === "extractor") {
  if (!EXTRACTORS[arg1]) {
    console.error("Choose one of: x, linkedin-posts, linkedin-jobs");
    process.exit(1);
  }
  console.log(EXTRACTORS[arg1]);
} else if (cmd === "filter") {
  const raw = JSON.parse(fs.readFileSync(arg1, "utf8"));
  const res = scoreAndFilter(raw);
  const outIdx = rest.indexOf("--out");
  if (outIdx >= 0 && rest[outIdx + 1]) {
    fs.writeFileSync(rest[outIdx + 1], JSON.stringify(res, null, 2));
    console.log(`Wrote ${res.kept_count} kept / ${res.rejected_count} rejected to ${rest[outIdx + 1]}`);
  } else {
    console.log(JSON.stringify(res, null, 2));
  }
} else if (cmd === "yc-status") {
  showYcStatus();
} else {
  console.log("Usage:\n  queries [--days 7]\n  extractor <x|linkedin-posts|linkedin-jobs>\n  filter <raw.json> [--out ranked.json]\n  yc-status");
}
