import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const cfg = JSON.parse(await fs.readFile(path.join(root, 'profile/config.json'), 'utf8'));
const outDir = path.join(root, 'generated');
await fs.mkdir(outDir, { recursive: true });
const token = process.env.GITHUB_TOKEN;
const colors = { ink: '#101827', panel: '#182436', muted: '#8293a8', mint: '#62e6b5', blue: '#71a7ff', violet: '#b197fc', amber: '#ffd166', red: '#ff7b87' };
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(4, w / 3)}" fill="${fill}" ${extra}/>`;
const text = (x, y, value, size = 14, fill = 'var(--fg)', extra = '') => `<text x="${x}" y="${y}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${size}" fill="${fill}" ${extra}>${esc(value)}</text>`;
function svg(width, height, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><style>
    :root{color-scheme:light dark;--bg:#f6f8fa;--fg:#182436;--panel:#fff;--muted:#586779;--line:#d7e0e9;--soft:#e8eef4}
    @media(prefers-color-scheme:dark){:root{--bg:#101827;--fg:#e7eef7;--panel:#182436;--muted:#91a0b3;--line:#2a394d;--soft:#26364a}}
    .bg{fill:var(--bg)}.panel{fill:var(--panel);stroke:var(--line);stroke-width:1}.muted{fill:var(--muted)}
    .tile{transform-box:fill-box;transform-origin:center;animation:rise .8s ease-out both;animation-delay:var(--d,0s)}
    .pulse{animation:pulse 2.8s ease-in-out infinite}.draw{stroke-dasharray:600;stroke-dashoffset:600;animation:draw 2s ease-out forwards}
    @keyframes rise{from{opacity:0;transform:translateY(9px) scale(.7)}to{opacity:1;transform:translateY(0) scale(1)}}
    @keyframes pulse{0%,100%{opacity:.72}50%{opacity:1}}
    @keyframes draw{to{stroke-dashoffset:0}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important}}
  </style><rect class="bg" width="100%" height="100%" rx="16"/>${body}</svg>`;
}
async function save(name, content) { await fs.writeFile(path.join(outDir, name), content); }

async function githubData() {
  const headers = { 'User-Agent': 'profile-readme-generator', Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const get = async (url) => { const r = await fetch(url, { headers }); if (!r.ok) throw new Error(`GitHub API ${r.status}: ${url}`); return r.json(); };
  const user = await get(`https://api.github.com/users/${cfg.username}`);
  const repos = await get(`https://api.github.com/users/${cfg.username}/repos?per_page=100&sort=updated`);
  const query = `query($login:String!){user(login:$login){contributionsCollection{totalCommitContributions totalPullRequestContributions totalIssueContributions totalRepositoryContributions contributionCalendar{weeks{contributionDays{contributionCount}}}}}}`;
  let contribution = null;
  if (token) {
    const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables: { login: cfg.username } }) });
    if (r.ok) contribution = (await r.json())?.data?.user?.contributionsCollection ?? null;
  }
  if (!contribution) {
    const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const searches = await Promise.allSettled([
      get(`https://api.github.com/search/commits?q=author:${cfg.username}+committer-date:>=${since}&per_page=1`),
      get(`https://api.github.com/search/issues?q=author:${cfg.username}+type:pr+created:>=${since}&per_page=1`),
      get(`https://api.github.com/search/issues?q=author:${cfg.username}+type:issue+created:>=${since}&per_page=1`)
    ]);
    if (searches.every(result => result.status === 'fulfilled')) {
      contribution = {
        totalCommitContributions: searches[0].value.total_count,
        totalPullRequestContributions: searches[1].value.total_count,
        totalIssueContributions: searches[2].value.total_count,
        contributionCalendar: null
      };
    }
  }
  const languages = {};
  for (const repo of repos.filter(r => !r.fork)) {
    try { const data = await get(repo.languages_url); for (const [lang, bytes] of Object.entries(data)) languages[lang] = (languages[lang] ?? 0) + bytes; } catch { /* Keep other public repositories when one cannot be read. */ }
  }
  return { user, repos, contribution, languages };
}

const data = await githubData();
const commitCount = data.contribution?.totalCommitContributions ?? '—';
const stats = [
  ['Commits', commitCount, colors.mint],
  ['PRs', data.contribution?.totalPullRequestContributions ?? '—', colors.blue],
  ['Issues', data.contribution?.totalIssueContributions ?? '—', colors.violet],
  ['Stars', data.repos.reduce((n, r) => n + r.stargazers_count, 0), colors.amber],
  ['Repositories', data.user.public_repos, colors.red]
];

// Convert the supplied portrait to a true 40 by 40 color-cell mosaic.
const { data: pixels, info } = await sharp(path.join(root, 'assets/avatar.jpg')).resize(40, 40, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
let avatarCells = '';
for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
  const i = (y * 40 + x) * info.channels;
  const hex = [pixels[i], pixels[i + 1], pixels[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
  avatarCells += rect(x * 6, y * 6, 5.2, 5.2, `#${hex}`, `class="tile" style="--d:${((x + y) % 12) * 0.018}s"`);
}
const avatarSvg = svg(240, 240, `<defs><clipPath id="round"><rect width="240" height="240" rx="24"/></clipPath></defs><g clip-path="url(#round)">${avatarCells}</g>`, 'Abdelrhman Fathy, 40 by 40 pixel portrait');
await save('avatar-grid.svg', avatarSvg);

// Header: animated letter tiles reveal the name, with the avatar rendered beside it.
let nameSquares = '';
const name = cfg.name;
for (let i = 0; i < name.length; i++) {
  const ch = name[i];
  const x = 306 + i * 22;
  if (ch === ' ') continue;
  nameSquares += rect(x, 62, 18, 31, i % 3 === 0 ? colors.mint : i % 3 === 1 ? colors.blue : colors.violet, `class="tile" style="--d:${i * 0.035}s"`);
  nameSquares += text(x + 9, 83, ch, 15, colors.ink, `font-weight="700" text-anchor="middle" class="tile" style="--d:${i * 0.035 + 0.25}s"`);
}
await save('header.svg', svg(960, 280, `${rect(22, 20, 240, 240, 'var(--panel)', 'class="panel"')}<g transform="translate(22 20)">${avatarCells}</g><g>${nameSquares}</g>${text(306, 125, cfg.role, 19, 'var(--fg)', 'font-weight="700"')}${text(306, 158, `⌖  ${cfg.location}  /  crafting thoughtful Flutter apps`, 13, 'var(--muted)')}${text(306, 212, 'FLUTTER  ·  DART  ·  MOBILE ENGINEERING', 12, colors.mint, 'letter-spacing="1.4"')}${rect(306, 231, 538, 2, 'var(--line)')}${rect(306, 231, 172, 2, colors.mint, 'class="draw"')}`, 'Animated pixel profile header'));

const about = [
  `> role       ${cfg.role}`,
  `> location   ${cfg.location}`,
  '> focus      building smooth, scalable mobile experiences',
  '> craft      clean architecture, BLoC and Cubit',
  '> connect    open to freelance work and collaboration'
];
await save('about.svg', svg(960, 194, `${text(26, 34, 'ABOUT / WORKING NOTES', 12, colors.mint, 'letter-spacing="1.2"')}${about.map((line, i) => `<g class="tile" style="--d:${i * .12}s">${rect(26, 50 + i * 27, 8, 8, i % 2 ? colors.blue : colors.mint)}${text(45, 60 + i * 27, line, 13, i === 0 ? colors.mint : 'var(--fg)')}</g>`).join('')}`, 'Animated about me commit lines'));

const skillBody = dataSkillBlocks();
function dataSkillBlocks() {
  const w = 156, h = 68, gap = 10, startX = 22, startY = 24;
  return cfg.skills.map((skill, i) => {
    const col = i % 5, row = Math.floor(i / 5), x = startX + col * (w + gap), y = startY + row * (h + 10);
    const icon = skill.name.split(/\s+/).map(v => v[0]).join('').slice(0, 2).toUpperCase();
    const labelSize = Math.min(11, 150 / skill.name.length);
    return `<g class="tile" style="--d:${(i % 10) * .06}s">${rect(x, y, w, h, 'var(--panel)', 'class="panel"')}${rect(x + 12, y + 13, 40, 40, `#${skill.color}`, 'opacity=".95"')}${text(x + 32, y + 39, icon, 13, '#ffffff', 'font-weight="700" text-anchor="middle"')}${text(x + 61, y + 39, skill.name, labelSize, 'var(--fg)', 'font-weight="600"')}</g>`;
  }).join('');
}
await save('stack.svg', svg(960, 344, `${text(23, 17, '', 1)}${skillBody}`, 'Animated technology stack tiles'));

const maxStat = Math.max(1, ...stats.map(s => Number(s[1]) || 0));
const statWidth = 164, statsBody = stats.map(([label, value, color], i) => {
  const x = 27 + i * 184, val = Number(value) || 0, height = 28 + Math.round((val / maxStat) * 86);
  let blocks = '';
  for (let n = 0; n < 5; n++) blocks += rect(x + 29 + n * 22, 166 - Math.max(10, height * (n + 1) / 5), 16, Math.max(8, height * (n + 1) / 5 - 3), color, `opacity="${.55 + n * .09}" class="tile" style="--d:${i * .1 + n * .05}s"`);
  return `${blocks}${text(x + 72, 194, String(value), 21, 'var(--fg)', 'font-weight="700" text-anchor="middle"')}${text(x + 72, 218, label, 12, 'var(--muted)', 'text-anchor="middle"')}`;
}).join('');
await save('stats.svg', svg(960, 246, `${text(24, 28, 'PROFILE ACTIVITY / LAST 12 MONTHS', 12, colors.mint, 'letter-spacing="1.1"')}${statsBody}${text(24, 239, 'Counts reflect the data returned by GitHub for this profile.', 10, 'var(--muted)')}`, 'GitHub profile statistics shown as animated block towers'));

const langEntries = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
let dist = langEntries.slice(0, 5);
if (!dist.length) dist = [['Language data unavailable', 1]];
const total = dist.reduce((sum, [, bytes]) => sum + bytes, 0) || 1;
let counts = dist.map(([, bytes]) => Math.floor(bytes / total * 100));
counts[0] += 100 - counts.reduce((a, b) => a + b, 0);
const langColors = [colors.mint, colors.blue, colors.violet, colors.amber, colors.red];
const languageNames = dist.map(x => x[0]);
const languageIndex = []; counts.forEach((count, i) => { for (let n = 0; n < count; n++) languageIndex.push(i); });
const langGrid = languageIndex.map((i, n) => rect(26 + (n % 20) * 16, 42 + Math.floor(n / 20) * 16, 12, 12, langColors[i], `class="tile" style="--d:${n * .006}s"`)).join('');
const legend = dist.map(([,], i) => `${rect(372, 52 + i * 25, 10, 10, langColors[i])}${text(391, 61 + i * 25, `${languageNames[i]}  ${counts[i]}%`, 12, 'var(--fg)')}`).join('');
await save('languages.svg', svg(600, 152, `${text(24, 23, 'LANGUAGE MIX / REPOSITORY BYTES', 11, colors.mint, 'letter-spacing="1.1"')}${langGrid}${legend}`, 'One hundred square programming language distribution'));

const days = (data.contribution?.contributionCalendar?.weeks ?? []).flatMap(w => w.contributionDays).slice(-364);
while (days.length < 364) days.unshift({ contributionCount: 0 });
const maxDay = Math.max(1, ...days.map(d => d.contributionCount));
const heat = days.map((d, i) => {
  const level = d.contributionCount === 0 ? 0 : Math.min(4, Math.ceil(d.contributionCount / maxDay * 4));
  const palette = ['var(--soft)', '#164b43', '#087f68', '#20bd8f', '#83f0c5'];
  return rect(40 + Math.floor(i / 7) * 13, 48 + (i % 7) * 13, 10, 10, palette[level], `class="tile" style="--d:${(i % 45) * .012}s"`);
}).join('');
const calendarAvailable = Boolean(data.contribution?.contributionCalendar);
const totalDays = calendarAvailable ? days.reduce((n, d) => n + d.contributionCount, 0) : '—';
await save('streak.svg', svg(960, 166, `${text(24, 25, 'CONTRIBUTION CALENDAR / LAST 52 WEEKS', 11, colors.mint, 'letter-spacing="1.1"')}${heat}${text(750, 63, String(totalDays), 25, 'var(--fg)', 'font-weight="700"')}${text(750, 83, 'contributions', 11, 'var(--muted)')}${text(750, 117, calendarAvailable ? 'Live GitHub activity' : 'Calendar refreshes in GitHub Actions', 11, 'var(--muted)')}`, 'Animated contribution calendar from GitHub activity'));

const cards = cfg.projects.map((p, i) => {
  const repo = data.repos.find(r => r.name.toLowerCase() === p.repo.toLowerCase());
  const x = 22 + (i % 2) * 468, y = 22 + Math.floor(i / 2) * 123;
  const detail = repo ? `${repo.stargazers_count} stars  ·  ${repo.forks_count} forks` : 'Project repository';
  const link = repo?.html_url ?? `https://github.com/${cfg.username}?tab=repositories`;
  const color = [colors.mint, colors.blue, colors.violet, colors.amber][i];
  return `<a href="${esc(link)}"><g class="tile" style="--d:${i * .12}s">${rect(x, y, 444, 105, 'var(--panel)', 'class="panel"')}${rect(x + 15, y + 18, 48, 48, color)}${text(x + 39, y + 49, p.icon, 22, colors.ink, 'text-anchor="middle"')}${text(x + 79, y + 34, p.name, 17, 'var(--fg)', 'font-weight="700"')}${text(x + 79, y + 56, p.summary, 10, 'var(--muted)')}${text(x + 79, y + 79, detail, 10, color)}</g></a>`;
}).join('');
await save('projects.svg', svg(960, 270, cards, 'Four animated Flutter project cards'));

await save('footer.svg', svg(960, 96, `${text(24, 29, 'git push origin main', 12, 'var(--fg)')}${rect(24, 43, 912, 12, 'var(--soft)')}${rect(24, 43, 0, 12, colors.mint, 'class="draw"')}${text(24, 79, 'Everything up-to-date', 12, colors.mint, 'class="pulse"')}${text(936, 79, '✓', 16, colors.mint, 'text-anchor="end"')}`, 'Animated git push progress footer'));

const readme = `<!-- Generated by scripts/generate.js. Edit profile/config.json for profile content. -->
<p align="center">
  <img src="generated/header.svg" alt="Abdelrhman Fathy — Flutter Developer" width="100%" />
</p>

<p align="center">
  <a href="https://instagram.com/${cfg.socials.instagram}">Instagram</a> ·
  <a href="https://github.com/${cfg.username}">GitHub</a> ·
  <a href="https://linkedin.com/in/${cfg.socials.linkedin}">LinkedIn</a> ·
  <a href="mailto:${cfg.socials.email}">Email</a>
</p>

## About me

<img src="generated/about.svg" alt="About Abdelrhman, animated commit lines" width="100%" />

## Technology, in tiles

<img src="generated/stack.svg" alt="Animated technology tiles" width="100%" />

## GitHub at a glance

<img src="generated/stats.svg" alt="GitHub commits, pull requests, issues, stars and repositories" width="100%" />

## Languages

<img src="generated/languages.svg" alt="100 square language distribution from public repositories" width="100%" />

## Contribution rhythm

<img src="generated/streak.svg" alt="52 week GitHub contribution calendar" width="100%" />

## Selected projects

<img src="generated/projects.svg" alt="News App, Menu App, Notes App and Meshwark App" width="100%" />

<img src="generated/footer.svg" alt="Animated git push: Everything up-to-date" width="100%" />
`;
await fs.writeFile(path.join(root, 'README.md'), readme);
console.log(`Generated profile for @${cfg.username}: ${data.repos.length} public repositories, ${langEntries.length} languages.`);
