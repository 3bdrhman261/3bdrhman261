import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const root = process.cwd();
const cfg = JSON.parse(await fs.readFile(path.join(root, 'profile/config.json'), 'utf8'));
const outDir = path.join(root, 'generated');
await fs.mkdir(outDir, { recursive: true });
const token = process.env.GITHUB_TOKEN;
const colors = {
  red: '#d65349', darkRed: '#a83f38', rose: '#c98171', sand: '#d5ad7d', plum: '#9b7375', olive: '#9c9872',
  blue: '#7f9a9d', gold: '#c79a56', slate: '#8f8b87', rust: '#b7664c'
};
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(4, w / 3)}" fill="${fill}" ${extra}/>`;
const text = (x, y, value, size = 14, fill = 'var(--fg)', extra = '') => `<text x="${x}" y="${y}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${size}" fill="${fill}" ${extra}>${esc(value)}</text>`;
function svg(width, height, body, title) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><style>
    :root{color-scheme:light dark;--bg:#FBF3EC;--fg:#1E0B0C;--panel:#FBF3EC;--muted:#7A5E5A;--line:#EAD3CC;--soft:#F1E2DD;--grid:#EAD3CC;--accent:#E1141A;--accent2:#9A0B10;--terminal:#FBF3EC}
    @media(prefers-color-scheme:dark){:root{--bg:#140A0B;--fg:#FBF3EC;--panel:#140A0B;--muted:#A98F8B;--line:#2E1A1C;--soft:#24100F;--grid:#2E1A1C;--accent:#E1141A;--accent2:#FF5A5E;--terminal:#140A0B}}
    .bg{fill:var(--bg)}.panel{fill:var(--panel);stroke:var(--line);stroke-width:1.2}.muted{fill:var(--muted)}
    .tile{transform-box:fill-box;transform-origin:center;animation:pixel-loop 12s linear infinite;animation-delay:var(--d,0s)}
    .pulse{animation:pulse 12s linear infinite}.draw{stroke-dasharray:600;stroke-dashoffset:600;animation:draw 12s linear infinite}
    @keyframes pixel-loop{0%,67%{opacity:1;transform:scale(1)}76%,87%{opacity:0;transform:scale(.78)}100%{opacity:1;transform:scale(1)}}
    @keyframes pulse{0%,100%{opacity:1}75%,87%{opacity:.2}}
    @keyframes draw{0%,65%{stroke-dashoffset:0}78%,88%{stroke-dashoffset:600}100%{stroke-dashoffset:0}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important}}
  </style><rect class="bg" width="100%" height="100%" rx="16"/>${body}</svg>`;
}
const cardsDir = path.join(root, 'profile', 'cards');
await fs.mkdir(cardsDir, { recursive: true });
async function save(name, content) {
  await fs.writeFile(path.join(outDir, name), content);
  const style = content.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  const lightVars = style?.match(/:root\{([^}]*)\}/)?.[1];
  const darkVars = style?.match(/@media\(prefers-color-scheme:dark\)\{:root\{([^}]*)\}\}/)?.[1];
  if (!lightVars || !darkVars) return;
  const themeContent = vars => content.replace(/:root\{[^}]*\}\s*@media\(prefers-color-scheme:dark\)\{:root\{[^}]*\}\}/, `:root{${vars}}`);
  const base = name.replace(/\.svg$/, '');
  for (const [theme, vars] of [['light', lightVars], ['dark', darkVars]]) {
    const output = themeContent(vars);
    await fs.writeFile(path.join(outDir, `${base}-${theme}.svg`), output);
    await fs.writeFile(path.join(cardsDir, `${base}-${theme}.svg`), output);
  }
}

const iconSlugs = {
  Flutter: 'flutter', Dart: 'dart', Firebase: 'firebase', SQLite: 'sqlite', Git: 'git', GitHub: 'github',
  Python: 'python', C: 'c', 'C++': 'cplusplus', 'C#': 'csharp', MySQL: 'mysql', 'Power BI': 'powerbi', Excel: 'microsoftexcel',
  Instagram: 'instagram', LinkedIn: 'linkedin', Email: 'gmail'
};
const iconCache = new Map();
async function brandPath(slug) {
  if (!slug) return null;
  if (!iconCache.has(slug)) iconCache.set(slug, (async () => {
    try {
      const response = await fetch(`https://cdn.simpleicons.org/${slug}`);
      if (!response.ok) return null;
      const source = await response.text();
      return [...source.matchAll(/<path[^>]*\bd="([^"]+)"[^>]*\/?\s*>/g)].map(match => match[1]).join(' ');
    } catch { return null; }
  })());
  return iconCache.get(slug);
}
function iconMarkup(pathData, fallback, x, y, size, color = '#fff') {
  if (!pathData) return text(x + size / 2, y + size * .68, fallback, Math.min(17, size * .42), color, 'font-weight="800" text-anchor="middle"');
  return `<svg x="${x + size * .22}" y="${y + size * .22}" width="${size * .56}" height="${size * .56}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${color}" d="${pathData}"/></svg>`;
}
function pixelBackdrop(width, height) {
  let seed = 319261;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let cells = '';
  for (let y = 20; y < height - 12; y += 14) for (let x = 18; x < width - 14; x += 14) {
    const chance = random();
    if (chance > .77) cells += rect(x, y, 5, 5, chance > .975 ? 'var(--accent)' : 'var(--grid)', `opacity="${chance > .975 ? '.46' : '.22'}"`);
  }
  return cells;
}
const pixelFont = {
  '3': ['11111', '00001', '00001', '01111', '00001', '00001', '11111'],
  b: ['10000', '10000', '10110', '11001', '10001', '10001', '11110'],
  d: ['00001', '00001', '01101', '10011', '10001', '10001', '01111'],
  r: ['00000', '00000', '10110', '11001', '10000', '10000', '10000'],
  h: ['10000', '10000', '10110', '11001', '10001', '10001', '10001'],
  m: ['00000', '00000', '11010', '10101', '10101', '10101', '10101'],
  a: ['00000', '00000', '01110', '10001', '11111', '10001', '10001'],
  n: ['00000', '00000', '10110', '11001', '10001', '10001', '10001']
};
function pixelText(value, startX, startY, cellSize, gap) {
  let output = '';
  const step = cellSize + gap;
  [...value].forEach((character, index) => {
    const glyph = pixelFont[character];
    if (!glyph) return;
    glyph.forEach((row, y) => [...row].forEach((on, x) => {
      if (on === '1') output += rect(startX + index * step * 6 + x * step, startY + y * step, cellSize, cellSize, 'var(--accent)', `class="tile" style="--d:${((index * 5 + x + y) % 16) * .025}s"`);
    }));
  });
  return output;
}

async function githubData() {
  const headers = { 'User-Agent': 'profile-readme-generator', Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const get = async (url) => { const r = await fetch(url, { headers }); if (!r.ok) throw new Error(`GitHub API ${r.status}: ${url}`); return r.json(); };
  const user = await get(`https://api.github.com/users/${cfg.username}`);
  const repos = await get(`https://api.github.com/users/${cfg.username}/repos?per_page=100&sort=updated`);
  const query = `query($login:String!){user(login:$login){followers{totalCount} contributionsCollection{totalCommitContributions totalPullRequestContributions totalIssueContributions totalRepositoryContributions contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`;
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
  ['Commits', commitCount, colors.red],
  ['Pull requests', data.contribution?.totalPullRequestContributions ?? '—', colors.rose],
  ['Issues', data.contribution?.totalIssueContributions ?? '—', colors.sand],
  ['Stars', data.repos.reduce((n, r) => n + r.stargazers_count, 0), colors.plum],
  ['Repositories', data.user.public_repos, colors.rust]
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

// Header: pixel-grid atmosphere, a square portrait and block-letter username.
const headerBody = `${pixelBackdrop(1240, 390)}${rect(22, 18, 1196, 354, 'var(--panel)', 'class="panel"')}${pixelBackdrop(1190, 350)}${rect(40, 36, 365, 318, 'var(--bg)', 'class="panel"')}
  <g transform="translate(57 27) scale(1.4)">${avatarCells}</g>${pixelText('3bdrhman', 451, 46, 13, 3)}
  ${text(452, 230, cfg.role, 25, 'var(--fg)', 'font-weight="700"')}
  ${text(452, 271, `⌖  ${cfg.location}`, 17, 'var(--muted)')}
  ${rect(452, 298, 14, 14, 'var(--accent)')}${text(479, 311, 'MOBILE DEVELOPMENT  /  SOFTWARE ENGINEERING', 13, 'var(--muted)', 'letter-spacing="1.1"')}
  ${text(452, 348, 'PROFILE README  ·  3BDRHMAN261', 12, 'var(--accent)', 'letter-spacing="1.3"')}`;
await save('header.svg', svg(1280, 420, headerBody, 'Pixel portrait and block-letter 3bdrhman profile header'));

const aboutLines = cfg.about.messages.map((message, i) => ({
  hash: createHash('sha1').update(message).digest('hex').slice(0, 7),
  message,
  head: i === 0
}));
const aboutBody = `${rect(22, 18, 1196, 322, 'var(--panel)', 'class="panel"')}${rect(22, 18, 1196, 52, 'var(--terminal)')}${rect(44, 39, 12, 12, 'var(--accent)')}${rect(66, 39, 12, 12, 'var(--accent2)')}${rect(88, 39, 12, 12, 'var(--line)')}${text(122, 55, '$ git log --profile --format=identity', 16, 'var(--muted)')}${text(54, 101, 'PROFILE.LOG', 14, 'var(--accent)', 'letter-spacing="1.1"')}
  <path d="M65 124V312" stroke="var(--accent)" stroke-width="4"/>
  ${aboutLines.map(({ hash, message, head }, i) => `<g class="tile" style="--d:${i * .09}s">${rect(53, 119 + i * 41, 24, 24, 'var(--accent)')}${text(94, 134 + i * 41, `${hash}  ${message}`, 17, head ? 'var(--accent)' : 'var(--fg)')}${head ? text(1020, 134 + i * 41, '(HEAD -> main)', 13, 'var(--accent)', 'text-anchor="end"') : ''}</g>`).join('')}`;
await save('about.svg', svg(1280, 360, aboutBody, 'Terminal Git log with profile details and square timeline markers'));

async function dataSkillBlocks() {
  const w = 276, h = 96, gap = 16, rowGap = 16, startX = 22, startY = 34;
  const blocks = await Promise.all(cfg.skills.map(async (skill, i) => {
    const col = i % 4, row = Math.floor(i / 4), x = startX + col * (w + gap), y = startY + row * (h + rowGap);
    const mark = skill.name.split(/\s+/).map(v => v[0]).join('').slice(0, 2).toUpperCase();
    const pathData = await brandPath(iconSlugs[skill.name]);
    const labelSize = Math.max(10, Math.min(15, (w - 104) / (skill.name.length * .62)));
    return `<g class="tile" style="--d:${(i % 12) * .045}s">${rect(x, y, w, h, 'var(--panel)', 'class="panel"')}${rect(x + 20, y + 22, 52, 52, `#${skill.color}`, 'opacity=".96"')}${iconMarkup(pathData, mark, x + 20, y + 22, 52)}${text(x + 91, y + 56, skill.name, labelSize, 'var(--fg)', 'font-weight="600"')}</g>`;
  }));
  return blocks.join('');
}
const skillBody = await dataSkillBlocks();
await save('stack.svg', svg(1280, 600, `${text(22, 25, 'TOOLS / FRAMEWORKS / LANGUAGES', 14, 'var(--accent)', 'letter-spacing="1.2"')}${skillBody}`, 'Animated technology cards with brand icons'));

const visibleStats = stats.filter(([, value]) => Number.isFinite(Number(value)));
const maxStat = Math.max(1, ...visibleStats.map(([, value]) => Number(value)));
const statsWidth = 630, cardGap = 8, cardWidth = (590 - cardGap * (visibleStats.length - 1)) / visibleStats.length;
const statsBody = visibleStats.map(([label, value, color], i) => {
  const x = 20 + i * (cardWidth + cardGap), y = 55, w = cardWidth;
  const chartCols = 4;
  let blocks = '';
  const height = Math.round((Number(value) / maxStat) * 6);
  for (let col = 0; col < chartCols; col++) for (let row = 0; row < Math.ceil(height * (0.35 + 0.65 * ((col % 4 + 1) / 4))); row++) {
    blocks += rect(x + 12 + col * 20, 199 - row * 14, 14, 10, color, `class="tile" style="--d:${i * .08 + col * .025 + row * .035}s"`);
  }
  return `${rect(x, y, w, 212, 'var(--panel)', 'class="panel"')}${text(x + 10, y + 30, label, 10, 'var(--muted)')}${text(x + 10, y + 70, String(value), 24, 'var(--fg)', 'font-weight="700"')}${blocks}${text(x + 10, y + 196, 'LIVE DATA', 8, 'var(--accent)', 'letter-spacing=".5"')}`;
}).join('');
await save('stats.svg', svg(statsWidth, 292, `${text(20, 30, 'GITHUB / PROFILE STATISTICS', 12, 'var(--accent)', 'letter-spacing=".8"')}${statsBody}`, 'Live GitHub profile statistics in pixel chart cards'));

const languageEntries = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
const languageTotal = languageEntries.reduce((sum, [, bytes]) => sum + bytes, 0);
const percentages = languageEntries.map(([name, bytes]) => ({ name, exact: languageTotal ? bytes / languageTotal * 100 : 0, count: 0 }));
if (languageTotal) {
  percentages.forEach(item => { item.count = Math.floor(item.exact); });
  let remaining = 100 - percentages.reduce((sum, item) => sum + item.count, 0);
  [...percentages].sort((a, b) => (b.exact - b.count) - (a.exact - a.count)).slice(0, remaining).forEach(item => item.count++);
}
const langColors = [colors.red, colors.rose, colors.sand, colors.plum, colors.rust, colors.olive, colors.blue, colors.gold, colors.slate, '#9a665b', '#ad8773', '#865d54'];
const languageIndex = [];
percentages.forEach((item, index) => { for (let n = 0; n < item.count; n++) languageIndex.push(index); });
while (languageIndex.length < 100) languageIndex.push(-1);
const langGrid = languageIndex.slice(0, 100).map((index, n) => rect(20 + (n % 10) * 19, 62 + Math.floor(n / 10) * 19, 14, 14, index < 0 ? 'var(--soft)' : langColors[index % langColors.length], `class="tile" style="--d:${n * .006}s"`)).join('');
const legendRows = Math.max(1, Math.ceil(percentages.length / 2));
const legend = percentages.map((item, i) => {
  const col = Math.floor(i / legendRows), row = i % legendRows, x = 228 + col * 195, y = 69 + row * 28;
  return `${rect(x, y - 11, 12, 12, langColors[i % langColors.length])}${text(x + 20, y, `${item.name}  ${item.exact.toFixed(1)}%`, 10, 'var(--fg)')}`;
}).join('');
const languageTitle = `${rect(10, 16, 610, Math.max(250, 66 + legendRows * 28), 'var(--panel)', 'class="panel"')}${text(20, 43, 'LANGUAGES / BYTE SHARE', 11, 'var(--accent)', 'letter-spacing=".7"')}`;
const languageEmpty = languageTotal ? '' : text(228, 70, 'Language data unavailable', 11, 'var(--muted)');
await save('languages.svg', svg(630, Math.max(270, 82 + legendRows * 28), `${languageTitle}${langGrid}${legend}${languageEmpty}`, 'One hundred square grid of actual repository languages and percentages'));

const days = (data.contribution?.contributionCalendar?.weeks ?? []).flatMap(w => w.contributionDays).slice(-364);
while (days.length < 364) days.unshift({ contributionCount: 0 });
const maxDay = Math.max(1, ...days.map(d => d.contributionCount));
const heat = days.map((d, i) => {
  const level = d.contributionCount === 0 ? 0 : Math.min(4, Math.ceil(d.contributionCount / maxDay * 4));
  const palette = ['var(--soft)', '#5d302d', '#8f3d36', '#c34e43', 'var(--accent)'];
  return rect(32 + Math.floor(i / 7) * 15, 51 + (i % 7) * 15, 12, 12, palette[level], `class="tile" style="--d:${(i % 45) * .012}s"`);
}).join('');
const calendarAvailable = Boolean(data.contribution?.contributionCalendar);
const totalDays = calendarAvailable ? days.reduce((n, d) => n + d.contributionCount, 0) : '—';
let currentStreak = 0, longestStreak = 0, longestRange = '—', runStart = '', previousDate = '';
if (calendarAvailable) {
  for (let i = days.length - 1; i >= 0 && days[i].contributionCount > 0; i--) currentStreak++;
  let run = 0, startDate = '';
  for (const day of days) {
    if (day.contributionCount > 0) {
      if (!run) startDate = day.date;
      run++;
      if (run > longestStreak) { longestStreak = run; runStart = startDate; previousDate = day.date; }
    } else run = 0;
  }
  longestRange = longestStreak ? `${runStart} — ${previousDate}` : 'No active days in period';
}
await save('streak.svg', svg(1240, 220, `${rect(22, 18, 1196, 184, 'var(--panel)', 'class="panel"')}${text(44, 44, 'CONTRIBUTION ACTIVITY / LAST 52 WEEKS', 14, 'var(--accent)', 'letter-spacing="1.1"')}${heat}${rect(875, 50, 305, 128, 'var(--terminal)', 'stroke="var(--line)"')}${text(900, 78, `${totalDays}  total`, 15, 'var(--fg)', 'font-weight="700"')}${text(900, 104, `${calendarAvailable ? currentStreak : '—'}  current streak`, 12, 'var(--muted)')}${text(900, 127, `${calendarAvailable ? longestStreak : '—'}  longest streak`, 12, 'var(--muted)')}${text(900, 153, calendarAvailable ? longestRange : 'Streak data unavailable', 9, 'var(--accent)')}`, 'Contribution calendar and streak from actual GitHub activity'));

async function projectSummary(repo) {
  if (repo?.description?.trim()) return repo.description.trim();
  if (repo) {
    try {
      const response = await fetch(`https://api.github.com/repos/${cfg.username}/${repo.name}/readme`, {
        headers: { 'User-Agent': 'profile-readme-generator', Accept: 'application/vnd.github+json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (response.ok) {
        const readme = await response.json();
        const markdown = Buffer.from(readme.content, 'base64').toString('utf8');
        const paragraph = markdown.split(/\r?\n/).map(line => line.trim()).find(line =>
          line.length > 24 && !/^(#|\[!|!\[|<|\||[-*_]{3,})/.test(line)
        );
        if (paragraph) return paragraph.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[`*_~]/g, '').slice(0, 100);
      }
    } catch { /* Repository metadata remains useful when its README cannot be read. */ }
  }
  return 'Open the repository to explore the source.';
}
function truncate(value, length = 70) {
  if (value.length <= length) return value;
  return `${value.slice(0, length - 1).trimEnd()}…`;
}
const projectCards = await Promise.all(cfg.projects.map(async (project, i) => {
  const repo = data.repos.find(r => r.name.toLowerCase() === project.repo.toLowerCase());
  const x = 22 + (i % 2) * 603, y = 48 + Math.floor(i / 2) * 146, w = 585, h = 132;
  const color = [colors.red, colors.rose, colors.sand, colors.plum][i];
  const summary = truncate(repo?.description?.trim() || project.summary || await projectSummary(repo));
  const technology = repo?.language ?? 'Not specified';
  const details = repo ? `${technology}  ·  ${repo.stargazers_count} stars  ·  ${repo.forks_count} forks` : 'Repository metadata unavailable';
  const link = repo?.html_url ?? `https://github.com/${cfg.username}/${project.repo}`;
  const tags = (project.tags ?? []).join('  ·  ');
  return `<a href="${esc(link)}"><g class="tile" style="--d:${i * .1}s">${rect(x, y, w, h, 'var(--panel)', 'class="panel"')}${rect(x + 20, y + 22, 58, 58, `var(--terminal)`, 'stroke="var(--line)"')}${text(x + 49, y + 60, project.icon, 24, color, 'font-weight="800" text-anchor="middle"')}${text(x + 103, y + 39, project.name, 19, 'var(--fg)', 'font-weight="700"')}${text(x + 103, y + 67, summary, 12, 'var(--muted)')}${text(x + 103, y + 101, `${details}  ·  ${tags}`, 11, color)}</g></a>`;
}));
const missingProjects = cfg.projects.filter(p => !data.repos.some(r => r.name.toLowerCase() === p.repo.toLowerCase()));
if (missingProjects.length) console.warn(`No public repository match for: ${missingProjects.map(p => p.repo).join(', ')}`);
await save('projects.svg', svg(1240, 350, `${text(22, 27, 'SELECTED PROJECTS / FROM MY REPOSITORIES', 14, 'var(--accent)', 'letter-spacing="1.2"')}${projectCards.join('')}`, 'Four selected projects linked to their GitHub repositories'));

const pushSquares = Array.from({ length: 48 }, (_, i) => rect(49 + i * 23, 65, 15, 15, 'var(--accent)', `class="tile" style="--d:${i * .035}s"`)).join('');
await save('footer.svg', svg(1280, 128, `${rect(22, 17, 1236, 94, 'var(--panel)', 'class="panel"')}${text(48, 48, '$ git push origin main', 15, 'var(--fg)')}${rect(48, 65, 1110, 15, 'var(--soft)')}${pushSquares}${text(48, 99, 'Everything up-to-date', 14, 'var(--accent)', 'class="pulse"')}`, 'Terminal git push progress footer'));

const socialCards = [
  ['Instagram', `https://instagram.com/${cfg.socials.instagram}`, 'instagram', cfg.socials.instagram],
  ['GitHub', `https://github.com/${cfg.username}`, 'github', cfg.username],
  ['LinkedIn', `https://linkedin.com/in/${cfg.socials.linkedin}`, 'linkedin', 'Connect'],
  ['Email', `mailto:${cfg.socials.email}`, 'email', cfg.socials.email]
];
for (const [name, url, slug, label] of socialCards) {
  const mark = name.slice(0, 2).toUpperCase();
  const pathData = await brandPath(iconSlugs[name]);
  const socialSvg = svg(300, 96, `${rect(8, 8, 284, 80, 'var(--panel)', 'class="panel"')}${rect(24, 24, 48, 48, 'var(--accent)')}${iconMarkup(pathData, mark, 24, 24, 48)}${text(88, 45, name, 15, 'var(--fg)', 'font-weight="700"')}${text(88, 68, label, 11, 'var(--muted)')}`, `${name} contact card`);
  await save(`social-${slug}.svg`, socialSvg);
}

const readme = `<!-- Generated by scripts/generate.js. Edit profile/config.json for profile content. -->
<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/header-dark.svg"><img src="profile/cards/header-light.svg" alt="Large pixel portrait and 3bdrhman block-letter header" width="100%" /></picture></p>

## About

<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/about-dark.svg"><img src="profile/cards/about-light.svg" alt="Terminal Git log with four profile commits" width="100%" /></picture>

## Tech stack

<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/stack-dark.svg"><img src="profile/cards/stack-light.svg" alt="Sixteen technology logo tiles" width="100%" /></picture>

## GitHub statistics

<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/stats-dark.svg"><img src="profile/cards/stats-light.svg" alt="Live GitHub commits, pull requests, issues, stars and repositories" width="49%" align="left" /></picture>

## Languages

<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/languages-dark.svg"><img src="profile/cards/languages-light.svg" alt="One hundred squares showing actual language percentages" width="49%" align="right" /></picture>
<br clear="both" />

## Contribution activity

<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/streak-dark.svg"><img src="profile/cards/streak-light.svg" alt="Full year contribution activity and streak data" width="100%" /></picture>

## Selected projects

<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/projects-dark.svg"><img src="profile/cards/projects-light.svg" alt="News App, Menu App, Notes App and Contact App repository cards" width="100%" /></picture>

<p align="center">
  ${socialCards.map(([name, url, slug]) => `<a href="${url}"><picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/social-${slug}-dark.svg"><img src="profile/cards/social-${slug}-light.svg" alt="${name}" width="23%" /></picture></a>`).join('\n  ')}
</p>

<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/footer-dark.svg"><img src="profile/cards/footer-light.svg" alt="Terminal sign-off: Everything up-to-date" width="100%" /></picture>
`;
await fs.writeFile(path.join(root, 'README.md'), readme);
console.log(`Generated profile for @${cfg.username}: ${data.repos.length} public repositories, ${languageEntries.length} languages.`);
