export const sections = { reading: 'Reading', listening: 'Listening', full: 'Full mock (Listening + Reading)' };
export const bookSources = {
  15: 'https://assets.cambridge.org/97811087/81619/frontmatter/9781108781619_frontmatter.pdf',
  16: 'https://www.cambridgebookshop.co.uk/products/ielts-16-academic-students-book-with-answers-with-audio-with-resource-bank',
  17: 'https://www.cambridgebookshop.co.uk/products/ielts-17',
  18: 'https://www.cambridgebookshop.co.uk/products/ielts-18-academic-students-book-with-answers-with-audio-with-resource-bank-authentic-practice-tests',
  19: 'https://shop.cambridge.org/english/product/2700241558',
  20: 'https://shop.cambridge.org/english/product/2700250101',
  21: 'https://shop.cambridge.org/english/product/2700255600'
};
export function validBook(book, test) {
  return Number.isInteger(book) && book >= 15 && book <= 21 && Number.isInteger(test) && test >= 1 && test <= 4;
}
export const partLabel = (skill, part) => (skill === 'reading' ? 'Passage ' : 'Part ') + part;
export const bookName = (book, test) => 'Cambridge ' + book + ' · Test ' + test;
export const bookPath = (book, test, skill) => 'cambridge/' + book + '/' + test + (skill ? '/' + skill : '');
export const itemKey = (skill, n) => skill + '-' + n;
export const slotKey = (skill, part) => skill + '-' + part;
export function segment(skill, part) {
  const ends = skill === 'reading' ? [0, 13, 26, 40] : [0, 10, 20, 30, 40];
  return {skill, part, first: ends[part - 1] + 1, last: ends[part], id: slotKey(skill, part)};
}
export function segments(kind, part = 0) {
  const skills = kind === 'full' ? ['listening', 'reading'] : [kind];
  return skills.flatMap(skill => Array.from({length: skill === 'reading' ? 3 : 4}, (_, i) => segment(skill, i + 1)))
    .filter(s => !part || s.part === part);
}
export const readingMinutes = part => part ? 20 : 60;
export function numberedQuestions(raw, first, last) {
  const prompts = {}, intro = [];
  let at = 0;
  for (const line of String(raw || '').split(/\r?\n/)) {
    const hit = line.match(/^\s*(\d{1,2})[.)\s:–-]+\s*(.*)$/);
    const n = hit ? Number(hit[1]) : 0;
    if (hit && n >= first && n <= last) {at = n; prompts[at] = hit[2];}
    else if (at) prompts[at] += '\n' + line;
    else intro.push(line);
  }
  return {intro: intro.join('\n').trim(), prompts};
}
const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[‘’ʼ]/g,"'").replace(/[‐‑‒–—]/g,'-').trim().replace(/\s+/g,' ');
export function parseKey(raw, first, last) {
  const answers = {}, groups = [];
  let next = first;
  for (const line of String(raw || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean)) {
    const m = line.match(/^(\d{1,2})(?:\s*[-–—]\s*(\d{1,2}))?(?:\s*[.):]\s*|\t+)(.+)$/);
    const start = m ? Number(m[1]) : next, end = m?.[2] ? Number(m[2]) : start;
    const value = m ? m[3] : line;
    const choices = end > start ? value.split(/\s*;\s*/) : [value];
    if (start < first || end > last || end < start || choices.length !== end-start+1)
      throw new Error('Kalitdagi savol raqamlari yoki guruh javoblarini tekshiring: ' + line);
    const group = [];
    for (let n = start; n <= end; n++) {
      const options = choices[n-start].split(/\s*[|/]\s*/).map(s=>s.trim()).filter(Boolean);
      if (!options.length || answers[n]) throw new Error(n + '-savol kaliti takrorlangan yoki bo‘sh.');
      answers[n] = options; group.push(n);
    }
    if (group.length > 1) groups.push(group);
    next = end + 1;
  }
  return {answers, groups};
}
export function scoreCambridge(attempt, materials) {
  const c = attempt.cambridge, rows = [];
  for (const s of segments(c.kind, c.part)) {
    const material = materials[s.id] || {};
    const key = parseKey(material.keyText, s.first, s.last);
    const groups = new Map(), used = new Set();
    for (const g of key.groups) for (const n of g) groups.set(n,g);
    for (let n = s.first; n <= s.last; n++) {
      const answer = String(attempt.answers[itemKey(s.skill,n)] || '').trim();
      const group = groups.get(n), accepted = key.answers[n] || [];
      let status = !accepted.length ? 'unknown' : !answer ? 'empty' : 'wrong';
      if (answer && accepted.length) {
        const hit = (group || [n]).find(i => !used.has(i) && key.answers[i].some(v=>normalize(v) === normalize(answer)));
        if (hit !== undefined) {status='right'; used.add(hit);}
      }
      rows.push({skill:s.skill,part:s.part,slot:s.id,n,answer,status,
        correct:group ? group.map(i=>key.answers[i].join(' / ')).join(' + ') : accepted.join(' / ')});
    }
  }
  return {rows, right:rows.filter(x=>x.status==='right').length, graded:rows.filter(x=>x.status!=='unknown').length,
    answered:rows.filter(x=>x.answer).length, total:rows.length};
}
export function advanceReading(attempt, start) {
  if (attempt.cambridge.kind !== 'full' || attempt.cambridge.stage !== 'listening') return;
  attempt.cambridge.stage = 'reading';
  attempt.cambridge.listeningEnded = start;
  attempt.part = 0; attempt.current = 1;
  if (attempt.cambridge.mode === 'timed') {
    if (attempt.since) attempt.spent += Math.max(0, start - attempt.since);
    attempt.since = null;
    attempt.timedStarted = start;
    attempt.minutes = readingMinutes(0);
    attempt.deadline = start + attempt.minutes * 60000;
  }
}
export function passageFrom(c, slot, material, titles) {
  const text = (material?.text || '').trim();
  const paragraphs = text.split(/\n\s*\n/).map(s => ({text:s.trim()})).filter(p => p.text);
  return {id:'cambridge-'+c.book+'-'+c.test+'-reading-'+slot.part, part:slot.part,
    title:titles?.reading?.[slot.part-1] || partLabel(slot.skill,slot.part), paragraphs};
}
