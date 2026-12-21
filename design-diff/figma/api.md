# Figma Plugin API: что важно для этого скилла

Полные правила — в скилле `figma-use` из Figma MCP. Здесь — то, на чём ломаются скрипты этого скилла.

## Запуск

- Скрипты выполняются через `use_figma`, глобальный объект — `figma`. Верхнеуровневые `await` и `return` работают; не оборачивайте код в async IIFE.
- Если у `use_figma` есть параметр `skillNames`, укажите в нём используемые скиллы (например `figma-use`).
- `console.log` не возвращается — только `return`. `figma.notify()` не работает.
- Состояние между вызовами не сохраняется: возвращайте id созданных узлов и передавайте их в следующие вызовы строками.
- Ошибка в вызове: смотрите `safeToRetryWithoutCanvasRead`. `true` — исправить и повторить; `false` — сначала прочитать холст.

## Узлы и страницы

- `figma.getNodeById` в файлах с динамической загрузкой страниц недоступен — используйте `await figma.getNodeByIdAsync(id)`.
- Главный компонент экземпляра: `await instance.getMainComponentAsync()`, а не `instance.mainComponent`.
- Страницы загружаются по требованию. Переключение — только `await figma.setCurrentPageAsync(page)`, не чаще одного раза за вызов. Каждый вызов начинается с первой страницы.
- Новые фреймы верхнего уровня ставьте не в (0, 0): справа от самого правого узла страницы.

## Текст

- Перед созданием или правкой текста: `await figma.loadFontAsync({ family, style })` для каждого начертания. Названия начертаний проверяйте через `figma.listAvailableFontsAsync()` — `SemiBold` и `Semi Bold` разные.
- `lineHeight` — объект `{ unit: 'PIXELS', value }`.
- Текст с переносом: `textAutoResize = 'HEIGHT'` и фиксированная ширина через `resize()`.

## Автолейаут

- `resize()` переводит оси в `FIXED`. После него верните `primaryAxisSizingMode` / `counterAxisSizingMode` в `'AUTO'`, где фрейм должен расти по контенту.
- `layoutSizingHorizontal/Vertical` принимают `FIXED | HUG | FILL`, а `*AxisSizingMode` — `FIXED | AUTO`; не путайте.
- `FILL` и `layoutAlign = 'STRETCH'` задавайте после `appendChild` в автолейаут-родителя.

## Цвета

- Каналы 0–1, а не 0–255. В `color` нет `a`: прозрачность — `opacity` у заливки.
- `fills` / `strokes` — неизменяемые массивы: собирайте новый массив и присваивайте.

## Ссылки

- Поставить гиперссылку: `text.setRangeHyperlink(start, end, { type: 'URL', value: url })`.
- Прочитать: `text.hyperlink` (если ссылка на весь текст) или `text.getStyledTextSegments(['hyperlink'])` (если на часть). Для смешанных значений `hyperlink` вернёт `figma.mixed`.
- Адрес узла: `https://www.figma.com/design/<file key>/?node-id=<id с дефисом вместо двоеточия>`.

## Стили и переменные

- Имя стиля: `(await figma.getStyleByIdAsync(node.textStyleId))?.name`. Пустой `textStyleId` — стиль не привязан, это ошибка макета.
- Цвет в Figma часто привязан к переменной, а не к стилю: `node.boundVariables?.fills` → `await figma.variables.getVariableByIdAsync(id)` → `name`. Если ни стиля, ни переменной нет — цвет захардкожен, сообщите дизайнеру.

## Копии макетов на холстах

- `node.clone()` исходного фрейма во фрейм с `clipsContent = true`, клон смещается отрицательным `y` — видна нужная полоса. Макет остаётся живым.
- Позиции пометок считайте от `absoluteBoundingBox` и пересчитывайте в координаты холста (`crop()` / `toC()` в `figma/scripts/doclib.js` — асинхронные).
- Если исходник на другой странице, клонируйте в отдельном вызове: сначала переключитесь на страницу исходника, клонируйте и перенесите клон на страницу документации.

## Проверка

- После каждого блока — скриншот (`get_screenshot` или `await node.screenshot()` внутри скрипта): ничего не обрезано, маркеры не закрывают контент, высоты строк таблицы адекватные.
