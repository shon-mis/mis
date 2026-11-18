#!/usr/bin/env node
// Pulls Marietta Indoor Sports league data from their public EZLeagues site
// (standings, schedules, red-card news) and writes it for the website:
//   data/ezleagues.json  - plain data
//   data/ezleagues.js    - same data as window.MIS_LEAGUES, so the page also works from file://
// No dependencies. Run: node tools/sync-ezleagues.mjs
// On the live site this runs on a schedule (every 30 minutes on game nights).

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://mariettaindoorsports.ezleagues.ezfacility.com';
const FACILITY_ID = 1894;
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');

// Sign-up links posted on the facility's current league pages (EZFacility online registration).
const REGISTER = 'https://tms.ezfacility.com/OnlineRegistrations/Register.aspx?CompanyID=6523&GroupID=';
const SIGNUP = [
  { match: /masters \(upper\)/i, group: 4106460 },
  { match: /masters \(lower\)/i, group: 4038575 },
  { match: /over 35/i, group: 4106459 },
  { match: /division iii \(sunday\)/i, group: 4097260 },
  { match: /division ii \(monday\)/i, group: 4106457 },
];

const SEASON_RE = /\s+((?:Fall|Winter|Spring|Summer)\s+\d{4}(?:\/\d{4})?)\s*$/i;

async function get(path) {
  const res = await fetch(BASE + path, { headers: { 'User-Agent': 'MIS-website-sync/1.0' } });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res.text();
}

const decode = (s) => s
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#039;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/\s+/g, ' ').trim();

// Rows of a table whose cells carry data-th="Column" labels.
function rows(html, tableId) {
  const start = html.indexOf(`id="${tableId}"`);
  if (start < 0) return [];
  const end = html.indexOf('</table>', start);
  const table = html.slice(start, end);
  return [...table.matchAll(/<tr class="(?:RowStyle|AlternateRowStyle)"[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => {
    const cells = {};
    for (const c of m[1].matchAll(/<td[^>]*data-th="([^"]*)"[^>]*>([\s\S]*?)<\/td>/g)) {
      cells[c[1] || 'score'] = { html: c[2], text: decode(c[2]) };
    }
    return cells;
  });
}

const num = (s) => (s === '' || s == null ? null : Number(s));

async function leagueList() {
  const html = await get(`/leagues.aspx?facility_id=${FACILITY_ID}`);
  const out = [];
  for (const m of html.matchAll(/<td data-th="Sport">([^<]*)<\/td>\s*<td data-th="League">\s*<a href="leagues\/(\d+)\/[^"]*">([^<]+)<\/a>\s*<\/td>\s*<td data-th="Start Date">([^<]*)<\/td>/g)) {
    const name = decode(m[3]);
    const season = (name.match(SEASON_RE) || [])[1] || '';
    out.push({ id: Number(m[2]), sport: decode(m[1]), name, division: name.replace(SEASON_RE, '').trim(), season, startMonth: decode(m[4]) });
  }
  return out;
}

async function standings(id) {
  const html = await get(`/print.aspx?type=standings&title=s&team_id=0&league_id=${id}&facility_id=${FACILITY_ID}`);
  return rows(html, 'gvStandings').map((r) => ({
    team: r.Team?.text,
    teamId: Number((r.Team?.html.match(/teams\/(\d+)\//) || [])[1]) || null,
    gp: num(r.GP?.text), w: num(r.W?.text), l: num(r.L?.text), t: num(r.T?.text),
    gf: num(r.GF?.text), ga: num(r.GA?.text), pts: num(r.PTS?.text), gd: num(r.GD?.text),
  })).filter((r) => r.team);
}

async function schedule(id) {
  const html = await get(`/print.aspx?type=schedule&title=s&team_id=0&league_id=${id}&facility_id=${FACILITY_ID}`);
  const table = (html.match(/id="(ctl\d+_GridView1)"/) || [])[1];
  if (!table) return [];
  return rows(html, table).map((r) => {
    const d = (r.Date?.html.match(/d=(\d+)\/(\d+)\/(\d{4})/) || []);
    const date = d.length ? `${d[3]}-${d[1].padStart(2, '0')}-${d[2].padStart(2, '0')}` : null;
    const status = r['Time/Status']?.text || '';
    const score = (r.score?.text.match(/(\d+)\s*-\s*(\d+)/) || []);
    const done = /complete|final|forfeit/i.test(status);
    return {
      date,
      time: done ? null : status || null,
      status: done ? status : 'Scheduled',
      home: r.Home?.text, away: r.Away?.text,
      homeScore: score.length ? Number(score[1]) : null,
      awayScore: score.length ? Number(score[2]) : null,
      venue: r.Venue?.text || null,
      type: r['Game Type']?.text || null,
    };
  }).filter((g) => g.date && g.home && g.away);
}

async function news() {
  const html = await get(`/default.aspx?facility_id=${FACILITY_ID}`);
  const list = html.slice(html.indexOf('news-list'));
  return [...list.matchAll(/<div class="news-title">\s*<a href="([^"]+)">([\s\S]*?)<\/a>\s*<\/div>\s*<span class="news-date">([^<]*)<\/span>\s*<span class="news-text">([\s\S]*?)<\/span>/g)]
    .slice(0, 6)
    .map((m) => ({
      title: decode(m[2]),
      dateText: decode(m[3]), // Eastern time as EZLeagues shows it
      date: new Date(decode(m[3])).toISOString(),
      lines: m[4].split(/<\/p>|<br\s*\/?>/i).map(decode).filter(Boolean),
      url: `${BASE}/${m[1]}`,
    }));
}

function weekday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

async function main() {
  const all = await leagueList();
  // Newest two seasons cover "playing now" and "signing up now".
  const seasons = [...new Set(all.sort((a, b) => b.id - a.id).map((l) => l.season))].slice(0, 2);
  const picked = all.filter((l) => seasons.includes(l.season));
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

  const leagues = [];
  for (const l of picked) {
    const [table, games] = await Promise.all([standings(l.id), schedule(l.id)]);
    const upcoming = games.filter((g) => g.status === 'Scheduled' && g.date >= today);
    const played = games.filter((g) => g.status !== 'Scheduled');
    // A future season already has a placeholder schedule ("Team 01"), so go by the first game date.
    const state = games.length === 0 || games[0].date > today ? 'registering' : upcoming.length ? 'playing' : 'finished';
    const nights = [...new Set(games.map((g) => weekday(g.date)))];
    const signup = SIGNUP.find((s) => s.match.test(l.division));
    leagues.push({
      ...l,
      state,
      night: nights.join(' and ') || null,
      registerUrl: signup ? REGISTER + signup.group : null,
      pageUrl: `${BASE}/leagues/${l.id}.aspx`,
      standings: table,
      games,
      firstGame: games[0]?.date || null,
      lastGame: games.at(-1)?.date || null,
      gamesPlayed: played.length,
    });
  }

  const data = { source: BASE, fetchedAt: new Date().toISOString(), leagues, news: await news() };
  await mkdir(OUT_DIR, { recursive: true });
  const json = JSON.stringify(data, null, 2);
  await writeFile(join(OUT_DIR, 'ezleagues.json'), json + '\n');
  await writeFile(join(OUT_DIR, 'ezleagues.js'), `window.MIS_LEAGUES = ${json};\n`);

  for (const l of leagues) {
    console.log(`${l.state.padEnd(11)} ${l.name} | ${l.night || '-'} | ${l.standings.length} teams | ${l.games.length} games`);
  }
  console.log(`news: ${data.news.length} | written to ${OUT_DIR}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
