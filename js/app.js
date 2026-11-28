import {audioItems, makePlayer} from './audio.js';

const app = document.querySelector('#app');
const status = document.querySelector('#notice');
const storageKey = 'saigon-learning-v1';
const routes = {
  home: ['学习首页'], sounds: ['发音训练', '从字母、元音和韵尾开始，再练声调与整句语调。'],
  dialogues: ['日常会话', '逐句跟读，完成情境理解题，再试着替换人物、时间或地点。'],
  words: ['词汇与短语', '按主题学词，搜索越南语或中文，把想复习的表达加入词卡。'],
  reading: ['越南语阅读', '先读越南语原文并答题，再展开中文译文核对。'],
  grammar: ['句型与表达', '从 A1 基础句式练到 A2 的比较、条件、改约和短消息。'],
  practice: ['复习词卡', '先回忆意思，再翻开词卡核对。']
};
const modules = [
  ['sounds', 'á', '', '字母 · 声调 · 语调'],
  ['dialogues', '↔', 'gold', '点单、问路、租房等日常场景'],
  ['words', 'Aa', 'rose', '主题词汇与常用短语'],
  ['reading', '¶', 'blue', '从简短公告读到生活故事'],
  ['grammar', '句', '', '20 节句型课与口语、写作任务']
];
let progress;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
  progress = {finished: Array.isArray(saved.finished) ? saved.finished : [], cards: Array.isArray(saved.cards) ? saved.cards : []};
} catch {
  progress = {finished: [], cards: []};
}
let level = 'all';
let cardIndex = 0;
let noticeTimer;
function notice(message) {
  status.textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { status.textContent = ''; }, 5500);
}
function save() {
  document.querySelector('#saved').textContent = progress.cards.length || '';
  try { localStorage.setItem(storageKey, JSON.stringify(progress)); }
  catch { notice('无法长期保存进度，本次打开网页期间仍可使用。'); }
}
function el(tag, cls, value) {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (value !== undefined) element.textContent = value;
  return element;
}
function vi(text, tag = 'p') {
  const item = el(tag, 'vi', text);
  item.lang = 'vi';
  return item;
}
function button(label, callback, cls = '') {
  const item = el('button', cls, label);
  item.type = 'button';
  item.addEventListener('click', callback);
  return item;
}
function link(label, route, cls) {
  const item = el('a', cls, label);
  item.href = '#' + route;
  return item;
}
function panel(title) {
  const item = el('section', 'panel');
  item.append(el('h2', '', title));
  return item;
}
async function json(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error(path);
  return response.json();
}
function strip(text) {
  return text.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
}
function scramble(options) {
  const indexed = options.map((option, index) => [option, index]);
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
  }
  return indexed;
}

async function start() {
  const [sounds, dialogues, words, reading, grammar, manifest] = await Promise.all(
    ['sounds', 'dialogues', 'words', 'reading', 'grammar'].map(name => json('../data/' + name + '.json'))
      .concat(json('../audio/manifest.json').catch(() => ({})))
  );
  const corpus = {sounds, dialogues, words, reading, grammar};
  const player = makePlayer(manifest, notice);
  const audioCount = audioItems(corpus).filter(text => Object.hasOwn(manifest, text)).length;

  function audioButtons(text) {
    const group = el('div', 'actions');
    group.append(button('播放', () => player.play(text)), button('慢速', () => player.play(text, true)));
    return group;
  }

  function row([text, meaning, pos, example, translation], vocabulary = false) {
    const item = el('div', 'row');
    const content = el('div');
    const actions = audioButtons(text);
    content.append(vi(text), el('p', 'muted', meaning));
    if (vocabulary && pos && example) {
      const tag = el('span', 'pill', pos);
      content.insertBefore(tag, content.children[1]);
      const exampleBox = el('div');
      exampleBox.append(el('p', 'muted', '例句'), vi(example), el('p', 'muted', translation), audioButtons(example));
      content.append(exampleBox);
    }
    if (vocabulary) {
      const add = button(progress.cards.some(card => card[0] === text) ? '已收藏' : '收藏', () => {
        const existing = progress.cards.findIndex(card => card[0] === text);
        if (existing < 0) progress.cards.push([text, meaning]);
        else progress.cards.splice(existing, 1);
        const included = existing < 0;
        add.textContent = included ? '已收藏' : '收藏';
        add.setAttribute('aria-pressed', String(included));
        save();
      });
      add.setAttribute('aria-pressed', String(progress.cards.some(card => card[0] === text)));
      actions.append(add);
    }
    item.append(content, actions);
    return item;
  }

  function questions(unit, id) {
    const area = el('div', 'quiz');
    area.append(el('h3', '', '随堂练习'));
    let solved = new Set();
    let blocks = [];
    const reset = button('再做一次', draw);
    reset.hidden = true;
    function draw() {
      blocks.forEach(block => block.remove());
      solved = new Set();
      reset.hidden = true;
      blocks = unit.map(([prompt, options, answer, explanation], questionIndex) => {
        const block = el('div', 'quiz-question');
        const answers = el('div', 'actions');
        const feedback = el('p', 'muted');
        feedback.setAttribute('aria-live', 'polite');
        for (const [option, index] of scramble(options)) {
          const choice = button(option, () => {
            if (index !== answer) {
              feedback.className = 'incorrect';
              feedback.textContent = '再试一次。';
              choice.disabled = true;
              return;
            }
            choice.classList.add('chosen');
            for (const control of answers.children) control.disabled = true;
            solved.add(questionIndex);
            feedback.className = 'correct';
            feedback.textContent = '答对了。' + explanation;
            if (solved.size === unit.length) {
              if (!progress.finished.includes(id)) progress.finished.push(id);
              save();
              reset.hidden = false;
            }
          });
          answers.append(choice);
        }
        block.append(el('p', '', prompt), answers, feedback);
        area.insertBefore(block, reset);
        return block;
      });
    }
    area.append(reset);
    draw();
    return area;
  }

  function home() {
    const hero = el('section', 'hero');
    const copy = el('div', 'hero-copy');
    const actions = el('div', 'actions');
    actions.append(link('从零开始 →', 'sounds', 'button primary'), link('浏览日常会话', 'dialogues', 'button secondary'));
    copy.append(el('p', 'kicker', '南部口音 · A1–A2'), el('h1', '', '西贡越南语'), el('p', '', '从第一个声调学起，练习点单、问路和约时间，读懂生活里的越南语。'), actions);
    const art = el('div', 'hero-art');
    art.setAttribute('aria-hidden', 'true');
    hero.append(copy, art);
    const section = el('section', 'section');
    const cards = el('div', 'grid four');
    for (const [route, glyph, color, description] of modules) {
      const card = link('', route, 'card link');
      card.append(el('span', 'glyph ' + color, glyph), el('h3', '', routes[route][0]), el('p', 'muted', description));
      cards.append(card);
    }
    const head = el('div', 'section-head');
    head.append(el('h2', '', '选择学习内容'), el('span', 'muted', '已完成 ' + progress.finished.length + ' 组随堂题'));
    section.append(head, cards);
    const path = el('div', 'section');
    path.append(el('h2', '', '学习路线'));
    const levels = el('div', 'path');
    for (const [stage, title, description] of [
      ['A1', '从字母到开口', '认读字母和声调，练习自我介绍、点单和问路。'],
      ['A2', '应对更多日常情境', '练习改约、租房和换货，读懂带有时间、原因和条件的短文。']
    ]) {
      const card = link('', 'dialogues/' + stage, 'card link');
      const content = el('div');
      content.append(el('h3', '', title), el('p', 'muted', description));
      card.append(el('span', 'pill', stage), content);
      levels.append(card);
    }
    path.append(levels);
    const checkpoints = panel('完成 A1–A2 后自测');
    checkpoints.append(
      el('p', '', 'A1：在没有中文提示时，用越南语自我介绍、完成点单、问路，并读懂时刻或价格。'),
      el('p', '', 'A2：听一遍改约或配送对话，复述时间、地点和条件；读一条公告并说明变动；写一条 5–7 句消息解释情况并提出安排。'),
      link('练习句型与口语 →', 'grammar', 'button')
    );
    path.append(checkpoints);
    app.append(hero, section, path);
  }

  function phonetics() {
    const info = el('div', 'panel');
    info.append(el('p', 'muted', audioCount
      ? '已配置 ' + audioCount + ' 条预生成语音。其余条目可在线合成。'
      : '点击播放即可在线合成南部示范语音。首次合成可能需要几秒。'));
    info.append(button('停止播放', () => player.stop()));
    app.append(info);
    const alphabet = panel('29 个字母');
    alphabet.append(el('p', 'muted', '点击听字母名称。学习元音的实际读法时，请听下方的分组例词。'));
    const letters = el('div', 'alphabet');
    for (const [letter, name] of sounds.alphabet) {
      const key = button('', () => player.play(name));
      key.append(vi(letter, 'span'), el('span', 'muted', name));
      letters.append(key);
    }
    alphabet.append(letters);
    const tones = panel('六种声调拼写');
    tones.append(el('p', 'muted', '先用同一组音节比较。胡志明市常见说法中，hỏi 和 ngã 合流。'));
    const grid = el('div', 'grid');
    for (const [tone, example, meaning, contour, note] of sounds.tones) {
      const card = el('div', 'card');
      card.append(vi(tone, 'span'), el('p', 'tone', example), el('p', '', meaning + ' · ' + contour), el('p', 'muted', note), audioButtons(example));
      grid.append(card);
    }
    tones.append(grid);
    const spelling = panel('听音辨调');
    spelling.append(el('p', 'muted', '本练习使用南部示范音频。hỏi 与 ngã 归为一组选项。'));
    const targets = sounds.tones;
    const task = el('div');
    const previous = {value: null};
    function next() {
      task.replaceChildren();
      const available = targets.filter(tone => tone !== previous.value);
      const target = available[Math.floor(Math.random() * available.length)];
      previous.value = target;
      const controls = el('div', 'actions');
      controls.append(button('听题', () => player.play(target[1], false, true)), button('换一题', next));
      const options = ['ngang', 'huyền', 'sắc', 'hỏi / ngã', 'nặng'];
      const answer = ['hỏi', 'ngã'].includes(target[0]) ? 'hỏi / ngã' : target[0];
      task.append(controls, questions([['听到的是哪种声调？', options, options.indexOf(answer), '例词为 ' + target[1] + '。']], 'tone-listening'));
    }
    next();
    spelling.append(task);
    app.append(alphabet, tones, spelling);
    for (const topic of sounds.topics) {
      const section = panel(topic.title);
      section.append(el('p', 'muted', topic.note));
      topic.examples.forEach(example => section.append(row(example)));
      app.append(section);
    }
    const review = panel('发音知识检查');
    review.append(questions(sounds.quiz, 'sounds'));
    app.append(review);
  }

  function course(kind) {
    const toolbar = el('div', 'toolbar');
    const listing = el('div');
    const query = el('input');
    query.type = 'search';
    query.placeholder = '搜索越南语或中文';
    query.setAttribute('aria-label', '搜索越南语或中文');
    const controls = ['all', 'A1', 'A2'].map(stage => button(stage === 'all' ? '全部级别' : stage, () => {
      level = stage;
      history.replaceState(null, '', '#' + kind + (stage === 'all' ? '' : '/' + stage));
      draw();
    }));
    toolbar.append(...controls);
    if (kind === 'words') toolbar.append(query);
    query.addEventListener('input', draw);
    draw();
    app.append(toolbar, listing);

    function draw() {
      controls.forEach((control, index) => control.setAttribute('aria-pressed', String(['all', 'A1', 'A2'][index] === level)));
      listing.replaceChildren();
      const typed = strip(query.value.trim());
      for (const item of corpus[kind]) {
        if (level !== 'all' && item.level !== level) continue;
        const rows = item.rows.filter(pair => !typed || strip(item.title + ' ' + pair.join(' ')).includes(typed));
        if (!rows.length) continue;
        const section = el('article', 'panel');
        section.append(el('span', 'pill', item.level), el('h2', '', item.title));
        if (item.tip) section.append(el('p', 'muted', item.tip));
        if (kind !== 'words' && kind !== 'grammar') {
          const actions = el('div', 'actions');
          actions.append(button('播放全文', () => player.play(rows.map(pair => pair[0]).join(' '))), button('停止播放', () => player.stop()));
          section.append(actions);
        }
        if (kind === 'reading') {
          for (const pair of rows) {
            const paragraph = el('div', 'row');
            paragraph.append(vi(pair[0]), audioButtons(pair[0]));
            section.append(paragraph);
          }
          const translation = el('details', 'translation');
          translation.append(el('summary', '', '展开中文译文'), ...rows.map(pair => el('p', '', pair[1])));
          section.append(translation);
        } else rows.forEach(pair => section.append(row(pair, kind === 'words')));
        if (item.task) {
          const practice = el('div', 'quiz');
          practice.append(el('h3', '', '开口或写作'), el('p', '', item.task));
          section.append(practice);
        }
        if (item.quiz) section.append(questions(item.quiz, item.id));
        listing.append(section);
      }
      if (!listing.childElementCount) listing.append(el('p', 'muted', '没有找到匹配的词汇。'));
    }
  }

  function flashcards() {
    const section = panel('已收藏的词汇');
    app.append(section);
    if (!progress.cards.length) {
      section.append(el('p', '', '收藏词汇或短语后，就能在这里翻卡复习。'), link('打开词汇课', 'words', 'button primary'));
      return;
    }
    const card = el('div', 'card');
    section.append(card);
    function draw() {
      card.replaceChildren();
      cardIndex = (cardIndex + progress.cards.length) % progress.cards.length;
      const [text, meaning] = progress.cards[cardIndex];
      const answer = el('details', 'translation');
      answer.append(el('summary', '', '显示中文'), el('p', '', meaning));
      const controls = el('div', 'actions');
      controls.append(button('上一张', () => { cardIndex--; draw(); }), button('下一张', () => { cardIndex++; draw(); }), button('移出复习', () => {
        progress.cards.splice(cardIndex, 1);
        save();
        section.remove();
        flashcards();
      }));
      card.append(el('p', 'muted', (cardIndex + 1) + ' / ' + progress.cards.length), vi(text, 'h3'), audioButtons(text), answer, controls);
    }
    draw();
  }

  function render() {
    player.stop();
    const [raw, stage] = location.hash.slice(1).split('/');
    const route = Object.hasOwn(routes, raw) ? raw : 'home';
    level = ['A1', 'A2'].includes(stage) ? stage : 'all';
    for (const nav of document.querySelectorAll('nav a')) {
      if (nav.hash === '#' + route) nav.setAttribute('aria-current', 'page');
      else nav.removeAttribute('aria-current');
    }
    app.replaceChildren();
    if (route === 'home') home();
    else {
      const head = el('header', 'pagehead');
      head.append(el('h1', '', routes[route][0]), el('p', 'muted', routes[route][1]));
      app.append(head);
      if (route === 'sounds') phonetics();
      else if (route === 'practice') flashcards();
      else course(route);
    }
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', render);
  window.addEventListener('popstate', () => {
    const [, stage] = location.hash.slice(1).split('/');
    if (level !== (['A1', 'A2'].includes(stage) ? stage : 'all')) render();
  });
  save();
  render();
}

start().catch(error => {
  console.error(error);
  app.replaceChildren(el('p', '', '课程加载失败。请通过 GitHub Pages 或本地 HTTP 服务打开网站。'));
});
