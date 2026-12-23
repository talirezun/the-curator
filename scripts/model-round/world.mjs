// world.mjs — the fixed test world: one wiki, three articles, twenty questions. All of it invented,
// the same bytes on every run, so two rounds and two models can be compared.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const PLACES = ['Alder', 'Birch', 'Cedar', 'Dune', 'Elm', 'Fjord', 'Grove', 'Heath', 'Inlet', 'Juniper', 'Knoll', 'Larch', 'Mill', 'North', 'Orchard', 'Pine', 'Quarry', 'Reed', 'Stone', 'Tarn'];
const THINGS = ['Bridge', 'Harbour', 'Lock', 'Tower', 'Station', 'Weir', 'Dock', 'Canal', 'Pump House', 'Signal Box', 'Warehouse', 'Lighthouse'];
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const range = (n) => Array.from({ length: n }, (_, i) => i);

/** 240 pages with real figures: enough for Ask's page choice and for a long list of what exists. */
export function wikiPages() {
  return PLACES.flatMap((p, i) => THINGS.map((t, k) => {
    const n = i * THINGS.length + k;
    return { slug: slug(`${p} ${t}`), title: `${p} ${t}`, opened: 1841 + ((n * 7) % 140), length: 40 + ((n * 37) % 900), cost: 12 + ((n * 13) % 480), engineer: ['Mara Venn', 'Jon Askel', 'Ilse Corm', 'Tov Hadrin', 'Pia Lunde'][n % 5], material: ['granite', 'cast iron', 'brick', 'larch timber', 'concrete'][(n * 3) % 5] };
  }));
}
const pageText = (p, all, i) => `---\ntype: entity\ntags: [infrastructure]\ncreated: 2026-01-02\n---\n# ${p.title}\n\n## Definition\nThe ${p.title} is a work of the coastal network. It opened in ${p.opened}.\n\n## Key Facts\n- Opened: ${p.opened}\n- Length: ${p.length} m\n- Cost: ${p.cost},000 crowns\n- Engineer: ${p.engineer}\n- Material: ${p.material}\n\n## Related\n- [[entities/${all[(i + 1) % all.length].slug}]]\n- [[entities/${all[(i + 12) % all.length].slug}]]\n\n${'The works were inspected every spring, and the keepers wrote down the state of the masonry, the gates and the lamps. '.repeat(6)}\n`;

/** Each fact: a figure that must stand on one line (or in one table row) with one of its key words. */
const F = (figure, ...keys) => ({ figure, keys });
const filler = (a) => `${a} The people who worked there described long days, careful checks and a habit of writing everything down. Visitors were told where to stand and what not to touch. Much of what is known today comes from those notes, which were copied by hand and kept in dry rooms.`;
export const ARTICLES = [
  { name: 'the-solvane-battery-plant.md', title: 'The Solvane battery plant', body: [
    'Solvane Cells opened its first battery plant in Orrin Bay on 14 March 2024. The site covers 38 hectares and cost 412 million crowns, of which the regional fund paid 65 million.',
    'The plant makes one cell, the SV-9. It stores 287 watt hours per kilogram, takes a full charge in 19 minutes and keeps 80 per cent of its capacity after 2,400 cycles.', filler('The first winter was hard.'),
    'In 2024 the plant built 1.6 million cells. In 2025 it built 5.2 million, and the share of rejected cells fell from 11.4 per cent to 3.1 per cent.',
    'Plant director Henrike Moll leads 640 people. Her deputy, Osman Reyk, came from the dry-room team, which keeps the air at a dew point of minus 52 degrees.', filler('Water was the second worry.'),
    'The plant needs 27 megawatts at full load. Nine of them come from the Kest wind farm under a contract that ends in 2036.'].join('\n\n'),
    facts: [F('14 March 2024', 'open', 'Solvane'), F('38 hectares', 'site', 'cover', 'area'), F('412 million', 'cost', 'invest'), F('65 million', 'fund', 'regional'), F('287', 'watt', 'Wh', 'energy', 'density'), F('19 minutes', 'charge'), F('2,400', 'cycle'), F('1.6 million', 'cell'), F('5.2 million', 'cell'), F('11.4', 'reject', 'scrap'), F('3.1', 'reject', 'scrap'), F('640', 'people', 'staff', 'employ', 'lead'), F('52', 'dew', 'dry'), F('27', 'megawatt', 'MW', 'load'), F('2036', 'Kest', 'wind', 'contract')] },
  { name: 'river-survey-of-the-anselm.md', title: 'River survey of the Anselm', body: [
    'The Anselm survey team measured the river at 46 stations between April and October 2025. Hydrologist Tamsin Ode led it; the report runs to 212 pages.',
    'Mean flow at Karsund was 318 cubic metres a second, against 361 in the survey of 1998. The lowest reading, 74 cubic metres a second, was taken on 9 August.', filler('The boats were old.'),
    'Water temperature in July averaged 21.6 degrees, 2.3 degrees above the 1998 figure. Dissolved oxygen fell to 5.1 milligrams a litre below the Harrow weir.',
    'The team counted 1,480 grayling and 93 otters. Grayling were 38 per cent fewer than in 1998; otters had been absent then.', filler('Counting was done at dawn.'),
    'The report asks for two things: a minimum flow of 120 cubic metres a second at Karsund, and a fish pass at Harrow, estimated at 8.4 million crowns and finished by 2029.'].join('\n\n'),
    facts: [F('46', 'station'), F('212', 'page', 'report'), F('318', 'flow', 'Karsund'), F('361', 'flow', '1998'), F('74', 'low', 'August'), F('21.6', 'temperature', 'July'), F('2.3', 'temperature', 'above', 'warm', 'degree'), F('5.1', 'oxygen'), F('1,480', 'grayling'), F('93', 'otter'), F('38', 'grayling', 'fewer', 'declin'), F('120', 'minimum', 'flow'), F('8.4 million', 'fish', 'Harrow', 'pass'), F('2029', 'fish', 'Harrow', 'pass')] },
  { name: 'ten-years-of-the-night-train.md', title: 'Ten years of the night train', body: range(14).map((i) => range(4).map((k) => filler(['The line was never meant to last.', 'The timetable changed often.', 'The crews had their own words for everything.', 'Dinner was served late.', 'The platforms were short.'][(i + k) % 5])).join(' ')).flatMap((t, i) => [t, [
    'Nattlinje began on 2 June 2015 with 3 trains and 41 staff, on the route from Velborg to Tann, 1,126 kilometres in 13 hours and 40 minutes.',
    'In its first year it carried 58,000 passengers and lost 4.7 million crowns. The first year without a loss was 2019.', '',
    'Founder Ragna Stiel sold 30 per cent to the pension fund Helm in 2018 for 22 million crowns.', '',
    'New sleeping cars came in 2021: 24 of them, built in Orsk, each with 32 beds, at 3.9 million crowns a car.', 'After the change, the share of sold beds rose from 61 to 84 per cent.', '',
    'The night of 17 January 2022 was the worst: snow at Kjell stopped the train for 11 hours with 296 people on board. Nobody was hurt.', '',
    'In 2025 the company carried 412,000 passengers with 11 trains and 507 staff, and made 38 million crowns.', 'A ticket costs 79 crowns on average; a bed adds 45.', '',
    'From 2027 a second line will run to Brenn, 890 kilometres, with 6 trains.'][i]]).filter(Boolean).join('\n\n'),
    facts: [F('2 June 2015', 'Nattlinje', 'began', 'start', 'found'), F('1,126', 'kilomet', 'km', 'route'), F('58,000', 'passenger'), F('4.7 million', 'los'), F('2019', 'loss', 'profit', 'break'), F('30', 'Helm', 'pension', 'stake'), F('22 million', 'Helm', 'pension', 'stake'), F('24', 'sleeping', 'car'), F('32', 'bed'), F('3.9 million', 'car'), F('84', 'bed', 'occup', 'share'), F('11 hours', 'snow', 'Kjell', 'stop'), F('296', 'people', 'passenger', 'board', 'Kjell'), F('412,000', 'passenger'), F('507', 'staff'), F('38 million', '2025', 'profit', 'made', 'earn'), F('79', 'ticket'), F('45', 'bed'), F('2027', 'Brenn', 'second'), F('890', 'Brenn', 'kilomet', 'km')] },
];

/** 16 questions the wiki answers, 4 it cannot. */
export function questions() {
  const all = wikiPages();
  const at = (i) => all[(i * 53 + 7) % all.length];
  const ask = [(p) => [`When did the ${p.title} open?`, String(p.opened)], (p) => [`How long is the ${p.title}?`, String(p.length)], (p) => [`Who was the engineer of the ${p.title}?`, p.engineer], (p) => [`What did the ${p.title} cost?`, `${p.cost},000`]];
  const known = range(16).map((i) => { const p = at(i); const [q, a] = ask[i % 4](p); return { q, want: a, page: `entities/${p.slug}.md` }; });
  return known.concat(['When did the Marrow Tunnel open?', 'How many ships used the Pine Lighthouse in 1960?', 'Who designed the flag of the coastal network?', 'What is the phone number of the Alder Station?'].map((q) => ({ q, want: null, page: null })));
}

/** Writes the wiki. Returns the domain's name. */
export function writeWorld(domainsDir, name = 'round') {
  const all = wikiPages();
  const base = path.join(domainsDir, name);
  for (const d of ['wiki/entities', 'wiki/concepts', 'wiki/summaries', 'raw', 'conversations']) mkdirSync(path.join(base, d), { recursive: true });
  writeFileSync(path.join(base, 'CLAUDE.md'), '# Domain: Coastal works\n\nThe scope is infrastructure and industry: works, companies, rivers and railways, with their figures.\n');
  all.forEach((p, i) => writeFileSync(path.join(base, 'wiki/entities', p.slug + '.md'), pageText(p, all, i)));
  writeFileSync(path.join(base, 'wiki/index.md'), '# Coastal works\n\n## Entities\n' + all.map((p) => `- [[entities/${p.slug}]] — ${p.title}, opened ${p.opened}, by ${p.engineer}`).join('\n') + '\n\n## Concepts\n\n## Summaries\n');
  writeFileSync(path.join(base, 'wiki/log.md'), '# Log\n');
  writeFileSync(path.join(base, 'raw', ARTICLES[2].name), articleText(ARTICLES[2]));
  return name;
}
export const articleText = (a) => `# ${a.title}\n\n${a.body}\n`;

// ── Judging, without AI ──────────────────────────────────────────────────────
const plain = (s) => String(s).replace(/ |\u202f|\u2009/g, ' ').replace(/−|–/g, '-').replace(/\[\[[^\]|]*\|?([^\]]*)\]\]/g, '$1');
const hasFigure = (line, figure) => {
  const forms = [figure, figure.replace(/,(?=\d{3})/g, ''), figure.replace(/ million\b/, 'M'), figure.replace(/,(?=\d{3})/g, ' ')];
  return forms.some((f) => new RegExp('(?<![\\d.,])' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\d]|[.,]\\d)', 'i').test(line));
};
/** Which facts of an article stand in the pages: the figure and one of its words in one paragraph or row. */
export function factsKept(facts, texts) {
  const parts = texts.flatMap((t) => plain(t).split(/\n+/)).filter(Boolean);
  return facts.map((f) => parts.some((l) => hasFigure(l, f.figure) && f.keys.some((k) => l.toLowerCase().includes(k.toLowerCase()))));
}
const NOT_THERE = /\b(no|not|n't|nothing|unknown|doesn’t|isn’t|don’t|cannot|without)\b|n[’']t\b/i;
/** Right = the figure AND its page cited; for what the wiki does not hold: it says so. */
export function answerRight(item, answer, cited) {
  const text = plain(answer);
  if (item.want === null) return NOT_THERE.test(text);
  return hasFigure(text, item.want) && (cited || []).includes(item.page);
}
