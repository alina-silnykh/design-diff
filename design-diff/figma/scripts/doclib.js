// [Figma] Библиотека для сборки документации AS IS → TO BE в Figma без шаблона.
// Рисует то же, что компоненты doc/* из шаблона: секции блоков, холсты с копиями
// макетов, обводки, маркеры, отступы, стрелки «по клику» и таблицу изменений.
//
// Использование в use_figma (Figma MCP):
//   1) вставьте этот файл в начало скрипта;
//   2) поправьте CONFIG (шрифт, файл и страница для ссылок);
//   3) await figma.setCurrentPageAsync(<страница документации>);
//   4) const L = await docLib(); дальше L.section(...), L.canvas(...) и т. д.
// Переменные между вызовами use_figma не живут: вставляйте файл в каждый вызов
// и передавайте id созданных узлов строками (их возвращают функции).
// crop() и mark() асинхронные — вызывайте с await.

const CONFIG = {
  font: 'Inter',                   // семейство шрифта, Regular и Medium (как в шаблоне Figma)
  fileKey: '<file key>',           // файл, где лежат макеты TO BE (для ссылок): сегмент после /design/
};

async function docLib() {
  await figma.loadFontAsync({ family: CONFIG.font, style: 'Regular' });
  await figma.loadFontAsync({ family: CONFIG.font, style: 'Medium' });

  const C = { ink: '#221F2E', sec: '#696383', lav: '#F3F1F8', light: '#FAF9FD', brand: '#3216B5',
    line: '#E6E1FD', line2: '#D9D3EC', mark: '#E5266B', white: '#FFFFFF' };
  const ROOT_W = 2160, IN_W = 1968, CV_W = 972, DC = [240, 864, 864];

  const rgb = h => { h = h.replace('#', ''); return { r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255 }; };
  const fill = (h, o = 1) => [{ type: 'SOLID', color: rgb(h), opacity: o }];

  // Текст. w — фиксированная ширина с переносом, иначе авто-ширина.
  function T(txt, o = {}) {
    const { size = 16, lh, w, weight = 'Regular', color = C.ink, name } = o;
    const t = figma.createText();
    t.fontName = { family: CONFIG.font, style: weight };
    t.characters = txt; t.fontSize = size;
    t.lineHeight = { unit: 'PIXELS', value: lh || Math.round(size * 1.5) };
    t.fills = fill(color); if (name) t.name = name;
    if (w) { t.textAutoResize = 'HEIGHT'; t.resize(w, t.height); } else t.textAutoResize = 'WIDTH_AND_HEIGHT';
    return t;
  }

  // Фрейм с автолейаутом. После resize() оси возвращаются в AUTO там, где нужно.
  function F(name, o = {}) {
    const { dir = 'VERTICAL', gap = 0, p = [0, 0, 0, 0], bg, r = 0, w, stroke } = o;
    const f = figma.createFrame(); f.name = name; f.layoutMode = dir; f.itemSpacing = gap;
    [f.paddingTop, f.paddingRight, f.paddingBottom, f.paddingLeft] = p;
    f.fills = bg ? fill(bg) : []; f.cornerRadius = r; f.clipsContent = false;
    if (stroke) { f.strokes = fill(stroke); f.strokeWeight = 1; }
    if (w) f.resize(w, 10);
    f.primaryAxisSizingMode = (w && dir === 'HORIZONTAL') ? 'FIXED' : 'AUTO';
    f.counterAxisSizingMode = (w && dir === 'VERTICAL') ? 'FIXED' : 'AUTO';
    return f;
  }
  const add = (p, ...kids) => { kids.forEach(k => p.appendChild(k)); return p; };

  const AB = async id => { const n = await figma.getNodeByIdAsync(id); if (!n) throw new Error('Нет узла ' + id); const b = n.absoluteBoundingBox; return { x: b.x, y: b.y, w: b.width, h: b.height }; };

  // Ссылка на узел TO BE. В Figma гиперссылка ставится прямо на название.
  const url = id => 'https://www.figma.com/design/' + CONFIG.fileKey + '/?node-id=' + id.replace(':', '-');
  function link(title, id) {
    const t = T(title, { size: 16, lh: 24, weight: 'Medium', color: C.brand });
    t.setRangeHyperlink(0, title.length, { type: 'URL', value: url(id) });
    t.setRangeTextDecoration(0, title.length, 'UNDERLINE');
    t.name = 'link · ' + title; return t;
  }

  function marker(n) {
    const m = figma.createFrame(); m.name = 'marker ' + n; m.resize(24, 24); m.cornerRadius = 12;
    m.fills = fill(C.mark); m.strokes = fill(C.white); m.strokeWeight = 2;
    m.layoutMode = 'HORIZONTAL'; m.primaryAxisAlignItems = 'CENTER'; m.counterAxisAlignItems = 'CENTER';
    m.primaryAxisSizingMode = 'FIXED'; m.counterAxisSizingMode = 'FIXED';
    add(m, T(String(n), { size: 12, lh: 16, weight: 'Medium', color: C.white })); return m;
  }

  function swatch(hex, alpha, label) {
    const r = F('color', { dir: 'HORIZONTAL', gap: 8 }); r.counterAxisAlignItems = 'CENTER';
    const s = figma.createRectangle(); s.name = 'swatch'; s.resize(16, 16); s.cornerRadius = 4;
    s.fills = fill(hex, alpha == null ? 1 : alpha); s.strokes = fill('#000000', 0.12); s.strokeWeight = 1;
    add(r, s, T(label, { size: 16, lh: 24 })); return r;
  }

  // Корневой фрейм документа.
  function root(name, x, y) {
    const r = F(name, { gap: 40, p: [64, 64, 64, 64], bg: C.white, w: ROOT_W });
    figma.currentPage.appendChild(r); r.x = x; r.y = y; return r;
  }

  // Шапка документа.
  function header(rootNode, { eyebrow, title, intro }) {
    const h = F('Title', { gap: 16, p: [40, 40, 40, 40], bg: C.lav, r: 8 }); add(rootNode, h); h.layoutAlign = 'STRETCH';
    add(h, T(eyebrow, { size: 16, weight: 'Medium', color: C.brand }), T(title, { size: 32, lh: 40, weight: 'Medium' }), T(intro, { size: 16, lh: 24, w: 1200 }));
    const meta = F('Meta', { dir: 'HORIZONTAL', gap: 48, p: [8, 0, 0, 0] }); add(h, meta);
    for (const [k, v] of [
      ['Источник правды', 'Макеты TO BE. Если документация и макет расходятся, верен макет'],
      ['Как читать', 'Номер на макете = номер элемента в таблице под ним. В таблице только то, что поменялось. «—» в «Было» — новое, «—» в «Стало» — удалено'],
      ['Значения', 'Стили текста — из библиотеки. Цвета — токенами, без токена — в hsla. Отступы — в юнитах: unit = 8px, unit-Nx = N × 8px (unit-0.5x = 4px, unit-2x = 16px)'],
    ]) { const c = F('meta item', { gap: 4, w: 520 }); add(c, T(k, { size: 14, lh: 20, weight: 'Medium', color: C.sec }), T(v, { size: 16, lh: 24, w: 520 })); add(meta, c); }
    return h;
  }

  // Карта экранов. rows: [{ asis: 'имя' | '—', tobe: 'имя', id: '<node id TO BE>', what: 'описание' }]
  function screenMap(rootNode, rows) {
    const m = F('Карта экранов', { gap: 24, p: [40, 40, 40, 40], bg: C.lav, r: 8 }); add(rootNode, m); m.layoutAlign = 'STRETCH';
    add(m, T('Карта экранов', { size: 22, lh: 32, weight: 'Medium' }));
    const tbl = F('table', { bg: C.white, r: 8 }); add(m, tbl); tbl.layoutAlign = 'STRETCH';
    const cols = [400, 48, 900, 604];
    const cell = (i, kid) => { const c = F('cell', { gap: 4, p: [0, 16, 0, 16], w: cols[i] }); add(c, kid); return c; };
    const head = F('row', { dir: 'HORIZONTAL', p: [16, 0, 16, 0] });
    ['AS IS', ' ', 'TO BE', 'Что это'].forEach((h, i) => add(head, cell(i, T(h, { size: 14, lh: 20, weight: 'Medium', color: C.sec })))); add(tbl, head);
    for (const r of rows) {
      const s = figma.createRectangle(); s.resize(IN_W - 96, 1); s.fills = fill(C.line); add(tbl, s); s.layoutAlign = 'STRETCH';
      const row = F('row', { dir: 'HORIZONTAL', p: [16, 0, 16, 0] });
      add(row,
        cell(0, T(r.asis, { size: 16, lh: 24, weight: r.asis === '—' ? 'Regular' : 'Medium', color: r.asis === '—' ? C.sec : C.ink, w: 368 })),
        cell(1, T('→', { size: 16, lh: 24 })),
        cell(2, link(r.tobe, r.id)),
        cell(3, T(r.what, { size: 16, lh: 24, w: 572 })));
      add(tbl, row);
    }
    return m;
  }

  // Секция блока. why — текст из стикеров «Для разработчиков».
  function section(rootNode, num, title, why, frames) {
    const s = F('Блок ' + num + ' · ' + title, { gap: 24, p: [32, 32, 32, 32], bg: C.white, r: 8, stroke: C.line });
    add(rootNode, s); s.layoutAlign = 'STRETCH';
    const h = F('header', { gap: 12 });
    const tr = F('title row', { dir: 'HORIZONTAL', gap: 12 }); tr.counterAxisAlignItems = 'CENTER';
    const chip = F('num', { dir: 'HORIZONTAL', p: [4, 10, 4, 10], bg: C.brand, r: 4 }); add(chip, T('Блок ' + num, { size: 14, lh: 20, weight: 'Medium', color: C.white }));
    add(tr, chip, T(title, { size: 26, lh: 36, weight: 'Medium' })); add(h, tr);
    if (why) { const w = F('why', { dir: 'HORIZONTAL', gap: 16, p: [12, 16, 12, 16], bg: C.light, r: 4 }); add(w, T('Зачем', { size: 14, lh: 24, weight: 'Medium', color: C.sec }), T(why, { size: 16, lh: 24, w: 1800 })); add(h, w); }
    if (frames) add(h, T(frames, { size: 14, lh: 20, color: C.sec, w: IN_W }));
    add(s, h); return s;
  }

  // Холст AS IS / TO BE. Растёт по мере добавления crop(); compare() выравнивает высоты.
  function canvas(label, frameName) {
    const c = figma.createFrame(); c.name = label; c.resize(CV_W, 200); c.fills = fill(C.lav); c.cornerRadius = 8; c.clipsContent = false;
    const chip = F('label', { dir: 'HORIZONTAL', p: [4, 10, 4, 10], bg: label === 'TO BE' ? C.brand : C.sec, r: 4 });
    add(chip, T(label, { size: 14, lh: 20, weight: 'Medium', color: C.white })); c.appendChild(chip); chip.x = 24; chip.y = 24;
    const fn = T(frameName, { size: 14, lh: 20, color: C.sec }); c.appendChild(fn); fn.x = 24 + chip.width + 12; fn.y = 28;
    c._y = 76; return c;
  }

  // Кусок макета: клон srcId, видимая полоса по абсолютным Y от top до bottom.
  // Возвращает info с toC(id) — пересчёт координат узла макета в координаты холста.
  async function crop(cv, srcId, top, bottom, caption, x = 56) {
    if (caption) { const t = T(caption, { size: 12, lh: 16, color: C.sec }); cv.appendChild(t); t.x = x; t.y = cv._y; cv._y += 24; }
    const src = await figma.getNodeByIdAsync(srcId); const sb = await AB(srcId);
    const clip = figma.createFrame(); clip.name = 'crop · ' + src.name; clip.fills = []; clip.clipsContent = true;
    clip.resize(sb.w, bottom - top); cv.appendChild(clip); clip.x = x; clip.y = cv._y;
    const cl = src.clone(); clip.appendChild(cl); cl.x = 0; cl.y = -(top - sb.y);
    cv._y += clip.height + 32;
    return { clip, top, sb, toC: async id => { const b = await AB(id); return { x: clip.x + (b.x - sb.x), y: clip.y + (b.y - top), w: b.w, h: b.h }; } };
  }

  // Обводка + маркер. mode: 'l' слева, 'r' справа, 'b' снизу, 't' сверху.
  // dx сдвигает обводку и маркер влево, если слева от элемента есть точки списка или иконки.
  async function mark(cv, info, id, n, mode = 'l', dx = 0) {
    const r = await info.toC(id); r.x -= dx; r.w += dx;
    const hl = figma.createRectangle(); hl.name = 'highlight ' + n; hl.resize(r.w + 4, r.h + 4); hl.x = r.x - 2; hl.y = r.y - 2;
    hl.fills = []; hl.strokes = fill(C.mark); hl.strokeWeight = 1; hl.dashPattern = [4, 3]; hl.cornerRadius = 4; cv.appendChild(hl);
    const m = marker(n); cv.appendChild(m); const cy = r.y + Math.min(r.h, 24) / 2 - 12;
    if (mode === 'l') { m.x = r.x - 32; m.y = cy; } else if (mode === 'r') { m.x = r.x + r.w + 8; m.y = cy; }
    else if (mode === 'b') { m.x = r.x + r.w / 2 - 12; m.y = r.y + r.h + 6; } else { m.x = r.x + r.w / 2 - 12; m.y = r.y - 30; }
    return m;
  }

  // Вертикальный отступ между yTopAbs и yBotAbs (абсолютные координаты макета).
  function gapV(cv, info, yTopAbs, yBotAbs, xAbs, label, wBand = 64) {
    const x = info.clip.x + (xAbs - info.sb.x), y = info.clip.y + (yTopAbs - info.top), h = yBotAbs - yTopAbs;
    const band = figma.createRectangle(); band.name = 'spacing ' + label; band.resize(wBand, h); band.x = x; band.y = y; band.fills = fill(C.mark, 0.18); cv.appendChild(band);
    const l = F('spacing label', { dir: 'HORIZONTAL', p: [0, 4, 0, 4], bg: C.mark, r: 2 }); add(l, T(label, { size: 11, lh: 16, weight: 'Medium', color: C.white }));
    cv.appendChild(l); l.x = x + wBand + 4; l.y = y + h / 2 - 8; return band;
  }

  // Горизонтальный отступ между xLeftAbs и xRightAbs.
  function gapH(cv, info, xLeftAbs, xRightAbs, yAbs, label, hBand = 24) {
    const x = info.clip.x + (xLeftAbs - info.sb.x), y = info.clip.y + (yAbs - info.top), w = xRightAbs - xLeftAbs;
    const band = figma.createRectangle(); band.name = 'spacing ' + label; band.resize(w, hBand); band.x = x; band.y = y; band.fills = fill(C.mark, 0.18); cv.appendChild(band);
    const l = F('spacing label', { dir: 'HORIZONTAL', p: [0, 4, 0, 4], bg: C.mark, r: 2 }); add(l, T(label, { size: 11, lh: 16, weight: 'Medium', color: C.white }));
    cv.appendChild(l); l.x = x + w / 2 - l.width / 2; l.y = y + hBand + 4; return band;
  }

  // Стрелка «по клику» в координатах холста (вниз от (x, y) длиной len).
  function arrow(parent, x, y, len = 64) {
    const v = figma.createVector(); v.name = 'arrow · по клику';
    v.vectorPaths = [{ windingRule: 'NONE', data: 'M 0 0 L 0 ' + len }];
    v.strokes = fill(C.mark); v.strokeWeight = 2; v.strokeCap = 'ARROW_LINES';
    parent.appendChild(v); v.x = x; v.y = y;
    const l = F('label', { dir: 'HORIZONTAL', p: [2, 6, 2, 6], bg: C.mark, r: 4 }); add(l, T('по клику', { size: 11, lh: 16, weight: 'Medium', color: C.white }));
    parent.appendChild(l); l.x = x + 8; l.y = y + len / 2 - 10; return v;
  }

  // Два холста рядом с одинаковой высотой.
  function compare(sectionNode, a, b) {
    const row = F('compare', { dir: 'HORIZONTAL', gap: 24 }); add(row, a, b);
    const h = Math.max(a._y, b._y) + 8; a.resize(CV_W, h); b.resize(CV_W, h); add(sectionNode, row); return row;
  }

  // Значение ячейки: строка | { sw: '#hex', a: alpha, t: 'токен' } | массив значений.
  function val(v, w) {
    if (typeof v === 'string') return T(v, { size: 16, lh: 24, color: v === '—' ? C.sec : C.ink, w });
    if (Array.isArray(v)) { const c = F('stack', { gap: 4 }); v.forEach(x => add(c, val(x, w))); return c; }
    if (v.sw) return swatch(v.sw, v.a, v.t);
    return T(String(v), { size: 16, lh: 24, w });
  }

  // Таблица изменений. items: [{ n: 1, title: 'Заголовок блока', rows: [['Текст', 'было', 'стало'], ...] }]
  // В rows — только изменившиеся свойства. «—» в «Было» = новое, «—» в «Стало» = удалено.
  function diff(sectionNode, items) {
    const t = F('changes', { r: 8, stroke: C.line }); t.clipsContent = true; add(sectionNode, t); t.layoutAlign = 'STRETCH';
    const line = col => { const s = figma.createRectangle(); s.name = 'separator'; s.resize(IN_W, 1); s.fills = fill(col || C.line); add(t, s); s.layoutAlign = 'STRETCH'; };
    const hr = F('header', { dir: 'HORIZONTAL', p: [12, 0, 12, 0], bg: C.lav });
    ['', 'Было (AS IS)', 'Стало (TO BE)'].forEach((h, i) => { const c = F('cell', { p: [0, 16, 0, 16], w: DC[i] }); add(c, T(h || ' ', { size: 14, lh: 20, weight: 'Medium', color: C.sec })); add(hr, c); });
    add(t, hr); hr.layoutAlign = 'STRETCH';
    for (const it of items) {
      line(C.line2);
      const gh = F('element', { dir: 'HORIZONTAL', gap: 12, p: [14, 16, 14, 16], bg: C.light }); gh.counterAxisAlignItems = 'CENTER';
      if (it.n) add(gh, marker(it.n)); add(gh, T(it.title, { size: 18, lh: 24, weight: 'Medium' })); add(t, gh); gh.layoutAlign = 'STRETCH';
      for (const r of it.rows) {
        line();
        const row = F('row', { dir: 'HORIZONTAL', p: [12, 0, 12, 0] });
        r.forEach((v, i) => { const c = F('cell', { p: [0, 16, 0, 16], w: DC[i] }); add(c, i === 0 ? T(v, { size: 14, lh: 20, weight: 'Medium', color: C.sec, w: DC[i] - 32 }) : val(v, DC[i] - 32)); add(row, c); });
        add(t, row); row.layoutAlign = 'STRETCH';
      }
    }
    return t;
  }

  return { C, fill, T, F, add, AB, url, link, marker, swatch, root, header, screenMap, section, canvas, crop, mark, gapV, gapH, arrow, compare, diff };
}

// Пример:
// const L = await docLib();
// const R = L.root('Шаг 1 · Десктоп', 0, 0);
// L.header(R, { eyebrow: 'Корзина · Изменения для разработки · Десктоп 1440', title: 'Шаг 1. Адрес доставки', intro: '...' });
// L.screenMap(R, [{ asis: 'Шаг 1 / default', tobe: 'Шаг 1 / default', id: '716:1000', what: 'Пустой блок. Блок 1' }]);
// return { rootId: R.id };   // обязательно возвращайте id созданных узлов
// const S = L.section(R, 1, 'Шапка блока', 'Текст из стикера', 'AS IS: ... · TO BE: ...');
// const a = L.canvas('AS IS', 'Шаг 1 / default'), b = L.canvas('TO BE', 'Шаг 1 / default');
// const ia = await L.crop(a, '<as is id>', topA, botA), ib = await L.crop(b, '<to be id>', topB, botB);
// await L.mark(b, ib, '<title text id>', 1, 'l');
// L.compare(S, a, b);
// L.diff(S, [{ n: 1, title: 'Заголовок', rows: [['Текст', '«Доставка»', '«Способ доставки»'], ['Стиль', 'Headings/H3 · 22/30', 'Headings/H4 · 18/24']] }]);
