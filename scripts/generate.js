import fs from 'node:fs/promises';
import path from 'node:path';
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
    :root{color-scheme:light dark;--bg:#f5eddf;--fg:#392822;--panel:#fff9ef;--muted:#806d60;--line:#dfcdbc;--soft:#eadac7;--grid:#cdb8a2;--accent:#a63e35;--accent2:#c65a4b;--terminal:#f0e3d1}
    @media(prefers-color-scheme:dark){:root{--bg:#211817;--fg:#f4e7d9;--panel:#2c211f;--muted:#baa194;--line:#493632;--soft:#392826;--grid:#604741;--accent:#e16a5c;--accent2:#ba4e43;--terminal:#281d1b}}
    .bg{fill:var(--bg)}.panel{fill:var(--panel);stroke:var(--line);stroke-width:1.2}.muted{fill:var(--muted)}
    .tile{transform-box:fill-box;transform-origin:center;animation:rise .72s cubic-bezier(.2,.7,.2,1) both;animation-delay:var(--d,0s)}
    .pulse{animation:pulse 3.4s ease-in-out infinite}.draw{stroke-dasharray:600;stroke-dashoffset:600;animation:draw 1.8s ease-out forwards}
    @keyframes rise{from{opacity:.28;transform:translateY(5px) scale(.92)}to{opacity:1;transform:translateY(0) scale(1)}}
    @keyframes pulse{0%,100%{opacity:.78}50%{opacity:1}}
    @keyframes draw{to{stroke-dashoffset:0}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important}}
  </style><rect class="bg" width="100%" height="100%" rx="16"/>${body}</svg>`;
}
async function save(name, content) { await fs.writeFile(path.join(outDir, name), content); }

const iconSlugs = {
  Flutter: 'flutter', Dart: 'dart', Firebase: 'firebase', SQLite: 'sqlite', Git: 'git', GitHub: 'github',
  Python: 'python', C: 'c', 'C++': 'cplusplus', 'C#': 'csharp', MySQL: 'mysql', 'Power BI': 'powerbi', Excel: 'microsoftexcel'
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
const headerBody = `${pixelBackdrop(1040, 306)}${rect(25, 22, 990, 262, 'var(--panel)', 'class="panel"')}${pixelBackdrop(1010, 260)}${rect(45, 42, 238, 222, 'var(--bg)', 'class="panel"')}
  <g transform="translate(45 42)">${avatarCells}</g>${pixelText('3bdrhman', 344, 68, 8, 2)}
  ${text(345, 170, cfg.role, 21, 'var(--fg)', 'font-weight="700"')}
  ${text(345, 201, `⌖  ${cfg.location}`, 14, 'var(--muted)')}
  ${rect(345, 221, 12, 12, 'var(--accent)')}${text(368, 232, 'MOBILE DEVELOPMENT  /  SOFTWARE ENGINEERING', 11, 'var(--muted)', 'letter-spacing="1.1"')}
  ${text(345, 263, 'PROFILE README  ·  3BDRHMAN261', 10, 'var(--accent)', 'letter-spacing="1.3"')}`;
await save('header.svg', svg(1040, 306, headerBody, 'Pixel portrait and block-letter 3bdrhman profile header'));

const aboutLines = [
  ['01', cfg.name],
  ['02', cfg.role],
  ['03', cfg.about.education],
  ['04', `Based in ${cfg.location}`],
  ['05', cfg.about.interest]
];
const aboutBody = `${rect(22, 20, 996, 244, 'var(--panel)', 'class="panel"')}${rect(22, 20, 996, 36, 'var(--terminal)')}${rect(38, 34, 8, 8, 'var(--accent)')}${rect(53, 34, 8, 8, 'var(--accent2)')}${rect(68, 34, 8, 8, 'var(--line)')}${text(94, 47, '$ git log --profile --format=identity', 12, 'var(--muted)')}${text(45, 82, 'PROFILE.LOG', 11, 'var(--accent)', 'letter-spacing="1.1"')}
  <path d="M56 101V237" stroke="var(--line)" stroke-width="2"/>
  ${aboutLines.map(([id, value], i) => `<g class="tile" style="--d:${i * .09}s">${rect(49, 97 + i * 31, 14, 14, 'var(--accent)')}${rect(53, 101 + i * 31, 6, 6, 'var(--panel)')}${text(80, 109 + i * 31, `${id}  ${value}`, 13, i === 0 ? 'var(--accent)' : 'var(--fg)')}</g>`).join('')}`;
await save('about.svg', svg(1040, 284, aboutBody, 'Terminal Git log with profile details and square timeline markers'));

async function dataSkillBlocks() {
  const w = 158, h = 78, gap = 10, rowGap = 12, startX = 21, startY = 28;
  const blocks = await Promise.all(cfg.skills.map(async (skill, i) => {
    const col = i % 6, row = Math.floor(i / 6), x = startX + col * (w + gap), y = startY + row * (h + rowGap);
    const mark = skill.name.split(/\s+/).map(v => v[0]).join('').slice(0, 2).toUpperCase();
    const pathData = await brandPath(iconSlugs[skill.name]);
    const labelSize = Math.max(7.2, Math.min(11.5, (w - 76) / (skill.name.length * .62)));
    return `<g class="tile" style="--d:${(i % 12) * .045}s">${rect(x, y, w, h, 'var(--panel)', 'class="panel"')}${rect(x + 12, y + 19, 40, 40, `#${skill.color}`, 'opacity=".96"')}${iconMarkup(pathData, mark, x + 12, y + 19, 40)}${text(x + 62, y + 46, skill.name, labelSize, 'var(--fg)', 'font-weight="600"')}</g>`;
  }));
  return blocks.join('');
}
const skillBody = await dataSkillBlocks();
await save('stack.svg', svg(1040, 310, `${text(22, 20, 'TOOLS / FRAMEWORKS / LANGUAGES', 11, 'var(--accent)', 'letter-spacing="1.2"')}${skillBody}`, 'Animated technology cards with brand icons'));

const maxStat = Math.max(1, ...stats.map(([, value]) => Number(value) || 0));
const statsBody = stats.map(([label, value, color], i) => {
  const x = 22 + i * 199, y = 48, w = 184, numeric = Number.isFinite(Number(value));
  let blocks = '';
  if (numeric) {
    const height = Math.round((Number(value) / maxStat) * 5);
    for (let col = 0; col < 5; col++) for (let row = 0; row < height; row++) {
      blocks += rect(x + 22 + col * 25, 190 - row * 13, 17, 9, color, `class="tile" style="--d:${i * .08 + col * .025 + row * .035}s"`);
    }
  }
  return `${rect(x, y, w, 188, 'var(--panel)', 'class="panel"')}${text(x + 14, y + 28, label, 11, 'var(--muted)')}${text(x + 14, y + 66, String(value), 25, 'var(--fg)', 'font-weight="700"')}${blocks}${text(x + 14, y + 174, numeric ? 'LIVE PROFILE DATA' : 'DATA UNAVAILABLE', 8, 'var(--accent)', 'letter-spacing=".8"')}`;
}).join('');
await save('stats.svg', svg(1040, 254, `${text(22, 27, 'GITHUB / PROFILE STATISTICS', 11, 'var(--accent)', 'letter-spacing="1.2"')}${statsBody}${text(22, 251, 'Counts are read from GitHub; unavailable values are left blank.', 9, 'var(--muted)')}`, 'Live GitHub profile statistics in pixel chart cards'));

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
const langGrid = languageIndex.slice(0, 100).map((index, n) => rect(28 + (n % 20) * 16, 49 + Math.floor(n / 20) * 16, 12, 12, index < 0 ? 'var(--soft)' : langColors[index % langColors.length], `class="tile" style="--d:${n * .006}s"`)).join('');
const legendRows = Math.max(1, Math.ceil(percentages.length / 3));
const legend = percentages.map((item, i) => {
  const col = Math.floor(i / legendRows), row = i % legendRows, x = 382 + col * 210, y = 51 + row * 24;
  return `${rect(x, y - 9, 10, 10, langColors[i % langColors.length])}${text(x + 18, y, `${item.name}  ${item.exact.toFixed(1)}%`, 10, 'var(--fg)')}`;
}).join('');
const languageTitle = text(22, 24, 'LANGUAGES / REPOSITORY BYTE SHARE', 11, 'var(--accent)', 'letter-spacing="1.2"');
const languageEmpty = languageTotal ? '' : text(382, 58, 'Language data unavailable', 12, 'var(--muted)');
await save('languages.svg', svg(1040, Math.max(158, 66 + legendRows * 24), `${languageTitle}${langGrid}${legend}${languageEmpty}`, 'One hundred square grid of actual repository languages and percentages'));

const days = (data.contribution?.contributionCalendar?.weeks ?? []).flatMap(w => w.contributionDays).slice(-364);
while (days.length < 364) days.unshift({ contributionCount: 0 });
const maxDay = Math.max(1, ...days.map(d => d.contributionCount));
const heat = days.map((d, i) => {
  const level = d.contributionCount === 0 ? 0 : Math.min(4, Math.ceil(d.contributionCount / maxDay * 4));
  const palette = ['var(--soft)', '#5d302d', '#8f3d36', '#c34e43', 'var(--accent)'];
  return rect(40 + Math.floor(i / 7) * 13, 48 + (i % 7) * 13, 10, 10, palette[level], `class="tile" style="--d:${(i % 45) * .012}s"`);
}).join('');
const calendarAvailable = Boolean(data.contribution?.contributionCalendar);
const totalDays = calendarAvailable ? days.reduce((n, d) => n + d.contributionCount, 0) : '—';
await save('streak.svg', svg(1040, 166, `${text(22, 25, 'CONTRIBUTION ACTIVITY / LAST 52 WEEKS', 11, 'var(--accent)', 'letter-spacing="1.1"')}${heat}${rect(798, 43, 214, 90, 'var(--panel)', 'class="panel"')}${text(820, 79, String(totalDays), 25, 'var(--fg)', 'font-weight="700"')}${text(820, 100, 'contributions', 11, 'var(--muted)')}${text(820, 119, calendarAvailable ? 'Live GitHub activity' : 'Calendar updates daily', 9, 'var(--accent)')}`, 'Contribution calendar from actual GitHub activity'));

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
  const x = 22 + (i % 2) * 501, y = 43 + Math.floor(i / 2) * 130, w = 485, h = 116;
  const color = [colors.red, colors.rose, colors.sand, colors.plum][i];
  const summary = truncate(await projectSummary(repo));
  const technology = repo?.language ?? 'Not specified';
  const details = repo ? `${technology}  ·  ${repo.stargazers_count} stars  ·  ${repo.forks_count} forks` : 'Repository metadata unavailable';
  const link = repo?.html_url ?? `https://github.com/${cfg.username}/${project.repo}`;
  return `<a href="${esc(link)}"><g class="tile" style="--d:${i * .1}s">${rect(x, y, w, h, 'var(--panel)', 'class="panel"')}${rect(x + 15, y + 18, 52, 52, `var(--terminal)`, 'stroke="var(--line)"')}${text(x + 41, y + 52, project.icon, 21, color, 'font-weight="800" text-anchor="middle"')}${text(x + 82, y + 31, project.name, 16, 'var(--fg)', 'font-weight="700"')}${text(x + 82, y + 54, summary, 9.5, 'var(--muted)')}${text(x + 82, y + 83, details, 9, color)}</g></a>`;
}));
const missingProjects = cfg.projects.filter(p => !data.repos.some(r => r.name.toLowerCase() === p.repo.toLowerCase()));
if (missingProjects.length) console.warn(`No public repository match for: ${missingProjects.map(p => p.repo).join(', ')}`);
await save('projects.svg', svg(1040, 310, `${text(22, 24, 'SELECTED PROJECTS / FROM MY REPOSITORIES', 11, 'var(--accent)', 'letter-spacing="1.2"')}${projectCards.join('')}`, 'Four selected projects linked to their GitHub repositories'));

await save('footer.svg', svg(1040, 106, `${rect(22, 17, 996, 72, 'var(--panel)', 'class="panel"')}${rect(40, 34, 8, 8, 'var(--accent)')}${text(62, 45, '$ echo "Thanks for stopping by — let’s build something useful."', 12, 'var(--fg)')}${text(40, 72, 'SESSION CLOSED  /  SEE YOU IN THE NEXT COMMIT', 9, 'var(--muted)', 'letter-spacing="1"')}${text(994, 72, '♥', 12, 'var(--accent)', 'text-anchor="end" class="pulse"')}`, 'Terminal-style closing message'));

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

## About

<img src="generated/about.svg" alt="About Abdelrhman, animated commit lines" width="100%" />

## Tech stack

<img src="generated/stack.svg" alt="Animated technology tiles" width="100%" />

## GitHub statistics

<img src="generated/stats.svg" alt="GitHub commits, pull requests, issues, stars and repositories" width="100%" />

## Languages

<img src="generated/languages.svg" alt="100 square language distribution from public repositories" width="100%" />

## Contribution activity

<img src="generated/streak.svg" alt="52 week GitHub contribution calendar" width="100%" />

## Selected projects

<img src="generated/projects.svg" alt="News App, Menu App, Notes App and Contact App" width="100%" />

<img src="generated/footer.svg" alt="Animated git push: Everything up-to-date" width="100%" />
`;
await fs.writeFile(path.join(root, 'README.md'), readme);
console.log(`Generated profile for @${cfg.username}: ${data.repos.length} public repositories, ${languageEntries.length} languages.`);
