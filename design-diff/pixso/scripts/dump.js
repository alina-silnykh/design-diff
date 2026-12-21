// Выгрузка дерева слоёв фрейма в текст: тип, имя, id, размер, позиция от корня,
// автолейаут (направление, gap, паддинги), стиль заливки, компонент, а для текстов —
// стиль текста, размер/интерлиньяж, цветовой стиль и сам текст.
//
// Использование в eval_script (Pixso MCP): вставьте код целиком и в конце вызовите
//   return await dump('<node id>', 6);
// Второй аргумент — глубина обхода. Для больших фреймов начинайте с 3–4.
// Пустой стиль текста (undefined) = стиль не привязан — это ошибка макета.

const _styleCache = {};
async function styleName(id) {
  if (!id || typeof id !== 'string') return undefined;
  if (!(id in _styleCache)) {
    try { const s = await pixso.getStyleByIdAsync(id); _styleCache[id] = s && s.name; }
    catch (e) { _styleCache[id] = undefined; }
  }
  return _styleCache[id];
}

async function dump(id, maxDepth = 6) {
  const root = pixso.getNodeById(id);
  if (!root) throw new Error('Нет узла ' + id);
  const rb = root.absoluteBoundingBox;
  const lines = [];

  async function walk(n, d) {
    if (n.visible === false) return;
    const b = n.absoluteBoundingBox;
    if (!b) return;
    let s = '  '.repeat(d) + '[' + n.type[0] + '] ' + n.name.slice(0, 40) + ' (' + n.id + ') '
      + Math.round(b.width) + 'x' + Math.round(b.height)
      + ' @' + Math.round(b.x - rb.x) + ',' + Math.round(b.y - rb.y);
    if (n.layoutMode && n.layoutMode !== 'NONE')
      s += ' al=' + n.layoutMode[0] + ' g' + n.itemSpacing + ' p'
        + [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft].join('/');
    if (n.type !== 'TEXT') { const fs = await styleName(n.fillStyleId); if (fs) s += ' fill=' + fs; }
    if (n.type === 'INSTANCE') {
      try {
        const m = await n.getMainComponentAsync();
        if (m) s += ' comp=' + ((m.parent && m.parent.type === 'COMPONENT_SET') ? m.parent.name + ' / ' : '') + m.name;
      } catch (e) {}
    }
    if (n.type === 'TEXT') {
      s += ' | ' + (await styleName(n.textStyleId)) + ' ' + n.fontSize + '/' + (n.lineHeight && n.lineHeight.value)
        + ' ' + (await styleName(n.fillStyleId)) + ' :: ' + JSON.stringify(n.characters.slice(0, 220));
      lines.push(s);
      return;
    }
    lines.push(s);
    if (d < maxDepth && n.children) for (const k of n.children) await walk(k, d + 1);
  }

  await walk(root, 0);
  return lines.join('\n');
}
