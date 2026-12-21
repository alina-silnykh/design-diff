// [Figma] Чтение фрейма документации AS IS → TO BE в структурированный JSON.
// Для разработчика: агент получает точный список изменений без разбора скриншота.
//
// Использование в use_figma (Figma MCP): вставьте код целиком и в конце вызовите
//   return await readDoc('<id корневого фрейма документации>');
// id берётся из ссылки: параметр node-id, дефис заменить на двоеточие (716-118 → 716:118).
// Скрипт сам переключается на страницу фрейма.
//
// Результат:
// {
//   title, intro,                                   // шапка документа
//   screens: [{ asis, tobe, tobeUrl, what }],       // карта экранов
//   blocks: [{
//     number, title, why, frames,                   // блок (секция)
//     changes: [{
//       marker, element,                            // номер на макете и название элемента
//       props: [{ property, before, after, kind }]  // kind: changed | added | removed | moved
//     }]
//   }],
//   warnings: [...]                                 // что не удалось распознать
// }
//
// Работает и с фреймами из шаблона (экземпляры doc/table/*), и с фреймами,
// собранными figma/scripts/doclib.js (фреймы element / row / cell).

async function readDoc(rootId) {
  const root = await figma.getNodeByIdAsync(rootId);
  if (!root) throw new Error('Нет узла ' + rootId);
  let pg = root; while (pg && pg.type !== 'PAGE') pg = pg.parent;
  if (pg && figma.currentPage.id !== pg.id) await figma.setCurrentPageAsync(pg);
  const mainName = async n => { if (n.type !== 'INSTANCE') return ''; try { const m = await n.getMainComponentAsync(); return m ? m.name : ''; } catch (e) { return ''; } };
  const warnings = [];
  const texts = n => (n.type === 'TEXT' ? [n] : (n.findAll ? n.findAll(x => x.type === 'TEXT' && x.visible !== false) : []))
    .map(t => t.characters.trim()).filter(Boolean);
  const byName = (n, name) => { const t = n.findOne && n.findOne(x => x.type === 'TEXT' && x.name === name); return t ? t.characters.trim() : undefined; };
  const isDash = v => v === '—' || v === '-' || v === '–';
  const hl = t => { try { const h = t.hyperlink; if (h && h !== figma.mixed && h.type === 'URL') return h.value; const segs = t.getStyledTextSegments(['hyperlink']); const s = segs.find(x => x.hyperlink && x.hyperlink.type === 'URL'); return s ? s.hyperlink.value : null; } catch (e) { return null; } };
  const linksIn = n => (n.findAll ? n.findAll(x => x.type === 'TEXT') : []).map(hl)
    .concat(texts(n).flatMap(t => t.match(/https?:\/\/\S+/g) || [])).filter(Boolean);

  // Шапка
  const titleFrame = root.findOne(n => n.name === 'Title');
  let title, intro;
  if (titleFrame) { const t = texts(titleFrame); title = t[1]; intro = t[2]; } else warnings.push('Не найдена шапка (фрейм Title)');

  // Карта экранов
  const screens = [];
  const mapFrame = root.findOne(n => n.type === 'FRAME' && n.name.startsWith('Карта экранов'));
  if (mapFrame) {
    const tbl = mapFrame.findOne(n => n.name === 'table');
    const rows = tbl ? tbl.children.filter(r => r.name === 'row').slice(1) : [];
    for (const r of rows) {
      const cells = r.children.map(c => texts(c).join('\n'));
      const tobeCell = cells[2] || '';
      // 1) гиперссылка, поставленная вручную в редакторе; 2) адрес, написанный видимым текстом
      const linked = r.children[2] ? r.children[2].findAll(x => x.type === 'TEXT') : [];
      let tobeUrl;
      for (const t of linked) { const v = hl(t); if (v) { tobeUrl = v; break; } }
      const urlMatch = tobeCell.match(/https?:\/\/\S+/);
      if (!tobeUrl && urlMatch) tobeUrl = urlMatch[0];
      if (!tobeUrl) warnings.push('Карта экранов: нет ссылки у «' + tobeCell.split(/[\r\n\u2028\u2029]/)[0].trim() + '»');
      const tobeName = tobeCell.replace(/https?:\/\/\S+/, '').split(/[\r\n\u2028\u2029]/)[0].trim();
      screens.push({ asis: cells[0], tobe: tobeName, tobeUrl, tobeNodeId: tobeUrl && /node-id=([^&]+)/.test(tobeUrl) ? decodeURIComponent(tobeUrl.match(/node-id=([^&]+)/)[1]).replace('-', ':') : undefined, what: cells[3] });
    }
  } else warnings.push('Не найдена карта экранов');

  // Блоки
  const blocks = [];
  const sections = root.findAll(n => n.type === 'FRAME' && /^Блок \d+/.test(n.name));
  for (const s of sections) {
    const m = s.name.match(/^Блок (\d+)\s*·\s*(.*)$/);
    const header = s.findOne(n => n.name === 'header');
    const whyF = s.findOne(n => n.name === 'why');
    const why = whyF ? texts(whyF).slice(1).join(' ') : undefined;
    const frames = header ? texts(header).find(t => t.startsWith('AS IS:') || t.startsWith('TO BE:')) : undefined;
    const table = s.findOne(n => n.name === 'changes');
    const changes = [];
    if (!table) { warnings.push('Блок ' + (m ? m[1] : s.name) + ': нет таблицы changes'); }
    else {
      let cur = null;
      for (const row of table.children) {
        if (row.visible === false || row.name === 'separator' || row.type === 'RECTANGLE') continue;
        const main = await mainName(row);
        const kindName = main || row.name;
        if (/header/.test(kindName)) continue;
        if (/element/.test(kindName)) {
          const num = byName(row, 'number') || texts(row).find(t => /^\d+$/.test(t));
          const name = byName(row, 'title') || texts(row).filter(t => !/^\d+$/.test(t)).join(' ');
          cur = { marker: num ? Number(num) : null, element: name, props: [] };
          changes.push(cur); continue;
        }
        // строка свойства
        let property, before, after;
        if (row.type === 'INSTANCE') {
          property = byName(row, 'property');
          before = byName(row, 'before'); after = byName(row, 'after');
          if (before === undefined || after === undefined) { // row-color: токены в ячейках 2 и 3
            const toks = row.findAll(x => x.type === 'TEXT' && x.name === 'token').map(t => t.characters.trim());
            before = before ?? toks[0]; after = after ?? toks[1];
          }
        } else {
          const cells = row.children.filter(c => c.name === 'cell');
          [property, before, after] = cells.map(c => texts(c).join('\n'));
        }
        if (!cur) { cur = { marker: null, element: '(без заголовка)', props: [] }; changes.push(cur); warnings.push('Блок ' + (m ? m[1] : '') + ': строка без заголовка элемента'); }
        const kind = /расположение|где/i.test(property || '') ? 'moved' : isDash(before) ? 'added' : isDash(after) ? 'removed' : 'changed';
        const links = [...new Set(linksIn(row))];
        cur.props.push(Object.assign({ property, before, after, kind }, links.length ? { links } : {}));
      }
    }
    blocks.push({ number: m ? Number(m[1]) : null, title: m ? m[2] : s.name, why, frames, changes });
  }
  if (!blocks.length) warnings.push('Не найдено ни одного блока (фреймы «Блок N · …»)');

  // Маркеры на холстах без строки в таблице и наоборот
  for (const s of sections) {
    const onCanvas = new Set(s.findAll(n => /^marker \d+$/.test(n.name) || (n.type === 'INSTANCE' && n.name === 'doc/marker' && n.parent && !/element/.test(n.parent.name)))
      .map(n => Number(n.name.match(/\d+/) ? n.name.match(/\d+/)[0] : (n.findOne(x => x.type === 'TEXT') || {}).characters)));
    const b = blocks.find(x => x.title && s.name.endsWith(x.title));
    const inTable = new Set((b ? b.changes : []).map(c => c.marker).filter(x => x != null));
    for (const k of onCanvas) if (!inTable.has(k) && !Number.isNaN(k)) warnings.push(s.name + ': маркер ' + k + ' есть на макете, но нет в таблице');
  }

  return { title, intro, screens, blocks, warnings };
}
