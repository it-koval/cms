# Отчет группы theme: П1 тема, П6 локаль, П7 размеры, иконки 13.2

Исполнитель группы theme, этап Э0 шаг 4. Файлы: `admin/src/proto/theme/**` и `admin/src/proto/preset.js`. Общие файлы (router, groups.js, installProto.js, testing.js, flush.js, scaffold) не менялись.

`make lint-admin` зелёный (eslint, check:i18n 0 ошибок). `make test-admin`: 116 файлов, 1263 теста, все зелёные (в том числе тесты соседних групп на момент последнего запуска). В моей группе 8 тестовых файлов, 220 тестов. `make admin-build` не запускался.

## Как проверялось: два уровня доказательства

1. **vitest в jsdom, на настоящих компонентах PrimeVue.** jsdom не рисует, а его `getComputedStyle` подставляет `var()` не по правилам браузера (в пробе он вернул цвет черновика там, где настоящий браузер вернул бы цвет сохранённой темы). Поэтому тесты не используют `getComputedStyle`: `cssResolve.js` читает CSS, который PrimeVue реально вставил в `<style data-primevue-style-id>`, и разрешает свойства по правилам CSS (переменная разрешается там, где объявлена, и наследуется уже разрешённой; `color-mix(in srgb)` считается в premultiplied sRGB).
2. **Живая панель в браузере** `#/__proto/theme`, кнопка «Run all checks»: сравнивает вычисленные стили настоящего браузера с тем, во что те же переменные сайта вычисляются на пробном элементе. Я прогнал её во встроенном Chromium (окно 1024 px, мышь, пять брендов, три радиуса): **364 из 373 проверок проходят, 9 не проходят** (3 о контрасте на `--ground`, 6 о размерах «как в ТЗ»; ниже), 5 пропущены (фокус, окно без клавиатурного фокуса). Окно 375 и 320 px встроенный браузер не даёт: ширина окна не опускается ниже 521 px (эмуляция телефона даёт `pointer: coarse`, `innerWidth` 521). На 521 px (<768, тач) 370 из 373, 3 несовпадения, все контраст на `--ground` (F2); размеры 44 px проходят и для правил ТЗ, и для варианта с правкой. Значения 375 и 320 проверены тестом по media-блокам.

Бренды прогона: `default #0B5D80`, `dark #1A237E`, `purple #7a1fa2` (пример п. 3.4.2), `orange #E8590C` (белый текст не читается, побеждает тёмный), `light #F2C94C`. Набор переменных бренда делает заменитель сервера (`siteTheme.js`): те же имена и те же обещания (`--brand-ink` лучший из белого и `#14181C`; `--brand-text` затемняется до 4.5:1 на белом и на `--brand-50`; `--cy-d` держит 4.5:1 с чернилами; `--cy-dd` читается 7:1 на `--brand-50`), числа лестницы не серверные (OKLCH). Для бренда по умолчанию берутся ручные значения `tokens.css`. Серверный PHP не запускался.

## П1. Тема (пресет п. 3.1, проверки п. 3.4.1-4, превью, У6)

| Требование | Результат | Доказательство |
|---|---|---|
| Пресет равен таблицам п. 3.1 (примитивы, семантика, компоненты) | да | `preset.test.js`: 134 теста, каждая строка таблицы из `specTable.js` (выписана из SPEC, не из preset.js) равна значению в `ItkPreset`; тест «нет ничего нашего вне таблицы» |
| Нет литеральных цветов темы; значение цвета только `var(--имя)`, `{токен}`, `color-mix(in srgb, var() N%, var())`; радиус одной из трёх форм | да | `preset.test.js` «no literal theme colors»: проверена каждая строка, которую пресет меняет против чистой Aura; hex и `rgb(` не найдены |
| Каждое `--имя` из пресета объявлено в tokens.css или в блоке п. 3.1 или в лестнице бренда | да | `preset.test.js`; используется больше 30 имён |
| 3.4.1: каждый токен таблицы п. 3.1 доходит до переменной `--p-*` и вычисляется в то же значение, что наша переменная | да, для всех пяти брендов | `colors.test.js` «SPEC 3.4.1»: 5 тестов по ~140 строк; `--p-button-danger-hover-background` равен `color-mix(#C62828 85%, #14181C)` |
| 3.4.1: цвета и рамки Button primary, outlined secondary, danger, text, link; Input, Select (выделенный пункт), Message error, Tag, Badge, маска Dialog, ToggleSwitch в браузере равны нашим переменным | да, 5 брендов | живая панель: группы button (110 проверок), input, select, message, tag, badge, switch, dialog; в сводке 0 несовпадений кроме перечисленных ниже. Выделенный пункт открытого Select имеет фокус, поэтому Aura берёт `highlight.focus.*` (`--cy-100` / `--cy-dd`), не `highlight.*`; проверка ждёт именно это |
| 3.4.1: контраст текста Button >= 4.5:1 при тёмном и светлом `--brand` (нормальное состояние) | да, 5 брендов | `colors.test.js` (jsdom, все состояния) и панель (браузер, нормальное состояние: 75 строк контраста, ниже 4.5 только три строки F2) |
| 3.4.1: danger = белый на `--red` 5.6:1 | да | `colors.test.js` «danger is white on --red» (больше 5.5) |
| 3.4.1: контраст Tag, Badge, Message, Toast >= 4.5:1 | да, 5 брендов | `colors.test.js` «Tag, Badge, Message, Toast» |
| Контраст в состояниях hover и pressed | **частично, см. F3** | `colors.test.js`: hover проходит у всех; pressed ниже 4.5:1 у mid/light брендов (список в KNOWN_WEAK) |
| 3.4.2: после смены `--brand` и остальных переменных на `documentElement` (как `applyTheme`) цвета меняются без перезагрузки, в том числе у панели в `body` | да | `colors.test.js` «SPEC 3.4.2»: 12 токенов меняются и в странице, и в Dialog, выведенном в body; панель: пять брендов подряд без перезагрузки |
| 3.4.3: радиусы следуют `--r` (0, 6, 16) | да | `colors.test.js` «SPEC 3.4.3»: xs/sm/md/lg/xl и радиусы Button, поля, Card, Dialog, Popover, Tag = ожидаемые; панель: Button и InputText на 0, 6, 16 px |
| 3.4.4: ни одна JS-функция `@primeuix/themes/dist/aura/*` и `@primeuix/styled` не читает значение токена как hex | да, с оговоркой F4 | `noHex.test.js`: в `styled` есть функции `palette`, `mix`, `shade`, `tint`, читающие `#rrggbb`; вызова `palette` нет нигде, `mix`, `shade`, `tint` достижимы только через него; ни один файл primevue, @primevue/*, themes, styles, utils их не импортирует; в `dist/aura/*` нет вызовов цветовых функций |
| Превью темы через `dt` показывает черновик (условие У6) | **да, У6 не включается** | `previewDt.test.js` (19 тестов): Button primary/secondary/text, Tag, Badge, InputText, Message внутри контейнера с черновиком (purple, радиус 16) берут черновик; контрольная Button без `dt` показывает сохранённую тему. Панель: 45 проверок «preview dt», все проходят; визуально: фиолетовые кнопки и скругление 16 px в рамке, контроль бирюзовый |
| Значения пресета для превью строятся из той же таблицы | да | `previewTokens.js` берёт Button secondary/text, Tag, Badge, Message из `ItkPreset.components` |
| Токены Aura, ссылающиеся на встроенные палитры у используемых компонентов, переопределены | **нет: осталось 47** | `gaps.test.js`: после таблицы п. 3.1 остаются 47 токенов (Button 3, Message 28, Toast 16), список ниже; предложение `gapFix.js` закрывает все 47 |

### F1. Правила размеров п. 3.1 «как написано» не дают 34 и 28 px на десктопе (проверено в браузере)

Правило `.p-button{min-height:var(--itk-btn-h)}` только поднимает высоту, опустить её не может: у Button с текстом 15 px и `line-height` страницы 1.5 высота содержимого плюс `padding .5rem` плюс рамка уже 40.5 px (small 33.5 px). Окно 1024 px, мышь:

| Элемент | Ожидание п. 3.1 | Правила как в ТЗ | С правкой `padding-block:0` |
|---|---|---|---|
| Button | 34 | **40.5** | 34 |
| Button small | 28 | **33.5** | 28 |
| Button icon-only (высота) | 34 | **40.5** | 34 |
| Button small icon-only (высота) | 28 | **33.5** | 28 |
| Select | 36 | **42.0** | 36 (нужно ещё `.p-select-label{padding-block:0}`) |
| MultiSelect | 36 | **40.5** | 36 (с `.p-multiselect-label{padding-block:0}`) |
| InputText, DatePicker, Password, AutoComplete (поле) | 36 | 36, проходят | 36 |

Ширина icon-only (34 и 28) проходит. На телефоне (<768, тач) 44 px проходят и так, потому что `min-height` выше содержимого. **Предложение (не в ТЗ, решение Claude):** добавить в `prime.css` `padding-block:0` для `.p-button`, `.p-select-label`, `.p-multiselect-label` (кнопка и поле это `inline-flex`, содержимое центруется в `min-height`). Правила варианта лежат в `protoCss.js` под классом `.th-fix`, на странице секции 5 и 5b стоят рядом.

### F2. Контраст `--brand-text` на `--ground` ниже 4.5:1 у светлых брендов

Сервер затемняет `--brand-text` до 4.5:1 на белом и на `--brand-50`, но не на `--ground` (`#F2F4F5`), на котором стоят text- и link-кнопки вне карточек. У светлого бренда `#F2C94C` получается 4.28:1 (панель: 3 строки; `colors.test.js` фиксирует это как находку). **Предложение:** добавить `--ground` в список фонов `Palette::textOn` для `--brand-text`, либо принять и не ставить text-кнопки на `--ground`.

### F3. Нажатое состояние (pressed) у mid и светлых брендов

Только jsdom-расчёт (заменитель сервера): `Button primary` pressed (`--brand-ink` на `--cy-dd`), `text` pressed и `outlined primary` pressed (`--brand-text` на `--cy-100`) ниже 4.5:1 у `orange` и `light`: primary pressed 2.29 и 2.35, text pressed 4.08 и 4.34 (у default, dark, purple все pressed не ниже 5.6). Причина: сервер делает `--cy-dd` как текст, читаемый на `--brand-50` (тёмный цвет), а `--brand-ink` у светлого бренда тёмный; `--brand-text` проверяется на белом и `--brand-50`, не на `--brand-100`. Hover проходит у всех. Это состояние нажатия, оно кратко; в п. 3.4.1 ТЗ явно требует нормальное состояние. **Предложение:** принять и записать в известные пределы, либо для `primary.activeBackground` взять `color-mix(in srgb, var(--cy-d) 85%, var(--brand-ink))`. Нужен серверный контроль на реальных значениях (PHP не запускался).

### F4. `palette()` из `@primeuix/styled` на `var(--x)` молча даёт мусор

`palette('var(--brand)')` возвращает лестницу `#00000a...` без ошибки (`noHex.test.js`). Сейчас вызова нет, но при запасном плане из п. 3.4 (`updatePrimaryPalette` со значениями из `getComputedStyle`) нужно подавать готовые hex, а не строки `var()`. В Э1 это стоит зафиксировать в комментарии `install.js`.

### Список 47 токенов на встроенных палитрах (`gaps.test.js`)

После таблицы п. 3.1 остаются: Button `root.danger.activeBorderColor` (`{red.700}`), `root.danger.focusRing.color` (`{red.500}`), `text.danger.activeBackground` (`{red.100}`); Message и Toast для каждой из `error`, `success`, `warn`, `info`: `borderColor`, `shadow` (с `color-mix` по палитре), `closeButton.hoverBackground`, `closeButton.focusRing.color`, и для Message ещё `outlined.color`, `outlined.borderColor`, `simple.color` (по палитрам `red`, `green`, `yellow`, `blue`). Видимое: рамки Message и Toast светло-красные, светло-зелёные, светло-синие, жёлтые рядом с нашими `--red-50` и т. п., ховер кнопки закрытия. Tag, Badge, ToggleButton, ToggleSwitch, ProgressBar остатков не имеют. `gapFix.js` (предложение, к пресету не применён): рамка `color-mix(in srgb, var(--red) 22%, var(--red-50))`, тень и ховер так же из наших переменных; тест доказывает, что список после него пуст и формы значений допустимы по п. 3.1. `gapFix.js` и таблицу ТЗ Claude решает, переносить ли в Э1 (для `info` взяты `--cy`/`--cy-50`, для `warn` `--amber`).

Не задействованные нами варианты Button (`success`, `info`, `warn`, `help`, `contrast`) и Tag `contrast` остаются на палитрах Aura; в списке 47 их нет.

### Прочее по П1

- В ТЗ п. 3.1 нет токенов `message.*.borderColor` и других из списка выше (вывод F-списка).
- `darkModeSelector: false` даёт только `:root{color-scheme:light}`, правил тёмной схемы нет. «Тёмный `--brand`» в ТЗ означает тёмный цвет бренда, не тёмный режим; проверено.
- Фокусное кольцо поля (`--cy` рамка и `0 0 0 3px --cy-100`) и `:focus-visible` в браузере не проверены автоматически: встроенное окно не имеет клавиатурного фокуса (5 пропусков). Проверить рукой: Tab в поле, кольцо 3 px цвета `--cy-100` плюс рамка `--cy`. В jsdom токены `--p-form-field-focus-border-color` и `--p-form-field-focus-ring-shadow` проверены (строки таблицы п. 3.1).
- Слои CSS п. 3.3 в прототипе не включены (страница живёт в основной оболочке без `@layer`, `cssLayer` не включён в `installProto.js`). Чтобы правила размеров побеждали Aura без слоёв, у каждого селектора префикс `:root ` (комментарий в `protoCss.js`). Слои проверяет Э1.

## П6. Локаль

| Требование | Результат | Доказательство |
|---|---|---|
| `primeLocale('kk')` возвращает объект с `aria` и `monthNames` | да | `locale.test.js`: 12 месяцев, 7 дней, `firstDayOfWeek 1`, `dateFormat dd.mm.yy`; экспорт только именованный (`default` нет) |
| 72 ключа и 60 ключей `aria`, одинаковые имена в en, ru, kk | да | `locale.test.js` |
| `import()` с литеральными путями, без шаблонной строки | да | `locale.test.js` читает `primeLocale.js` |
| Таблица переопределений п. 5.4: 28 ключей, каждый путь существует в en, ru, kk | да | `locale.test.js`, `OVERRIDES` в `primeLocale.js` |
| Плейсхолдеры `{0}` (selectionMessage, searchMessage) и `{page}` (aria.pageLabel) есть в текстах primelocale на всех трёх языках | да | `locale.test.js` |
| `t()` без параметров возвращает `{0}` и `{page}` нетронутыми | да | `locale.test.js` «placeholders survive t()»: через `addMessages` и `t(key)`. С параметрами `t(key, { page: 3 })` плейсхолдер съедается: вызывать без параметров |
| Переопределение: наш текст заменяет primelocale, остальное остаётся, общий объект модуля не мутируется, отсутствующий ключ оставляет текст primelocale | да | `locale.test.js` `withOverrides` |
| Настоящие компоненты подставляют плейсхолдеры (kk) | да | MultiSelect (`{0}` = 3 в подписи), Paginator (`aria-label` страниц с `{page}`), DatePicker inline (название месяца, дни недели, неделя с понедельника) в `locale.test.js`; с нашим текстом число подставляется в наш текст |
| Каталоги `primevue.json` и вызовы `t('primevue.*')` | не делались | Э1 (в каталоги не добавлял, как велено); текст ключей в тестах держится в константах, иначе `check:i18n` считает их ключами каталогов |

Заметки: тексты kk проверялись только на структуру (ключи, плейсхолдеры), перевод не оценивался. Живая панель (секция 6 страницы) переключает en/ru/kk без перезагрузки, там же MultiSelect, Paginator, DatePicker.

## П7. Размеры

| Требование | Результат | Доказательство |
|---|---|---|
| Переменные: кнопка 44/44, поле 44, шрифт поля 16 px на телефоне (<768, тач) | да | `sizes.test.js`: 11 окружений (375 тач, 320 тач, 700 мышь, 767, 768, 820 тач, 1024 тач, 1199, 1200, 1280); ожидания написаны по фразам ТЗ «в обратную сторону» (через `max-width`), чтобы проверить блоки на `min-width` |
| Переменные: кнопка 34, малая 28, поле 36 на десктопе | да | `sizes.test.js` «the four headline figures» |
| Правила `.p-button`, `.p-button-sm`, `.p-button-icon-only`, поля, `.p-textarea` точно как в п. 3.1 | да | `sizes.test.js` «the rules are the ones of SPEC 3.1» |
| Реальные высоты в браузере: десктоп | **нет для кнопок и Select/MultiSelect, да для остальных полей** | панель, секции 5 и 5b: см. F1 (40.5 / 33.5 / 42 / 40.5 px вместо 34 / 28 / 36 / 36) |
| Реальные высоты в браузере: телефон (<768, тач, окно 521 px) | да | панель: 44 px у Button, Button small, icon-only (ширина и высота), InputText, Select, MultiSelect, DatePicker, Password, AutoComplete; шрифт поля 16 px |
| Шрифт 16 px на телефоне, 15 px на десктопе | да | панель (`font-size` Input, Select, Textarea) |
| Селекторы корней: Button, InputText, Textarea, Select, MultiSelect, DatePicker (`.p-datepicker-input`), Password (`.p-password-input`), AutoComplete (`.p-autocomplete-input`) | да | `sizes.test.js` «root selectors on the real DOM»; icon-only: `.p-button-icon-only` на самом `<button>` |
| Поля, закрытые через `.p-inputtext`: InputNumber (`.p-inputnumber-input`), InputOtp | да | `sizes.test.js` |
| Корни, которых список п. 3.1 не покрывает | найдено | `.p-treeselect` и `.p-cascadeselect` не попадают в список полей. Добавить в правило, если TreeSelect и CascadeSelect окажутся в экранах (в ТЗ п. 4.5 их сейчас нет, проверить при переписи) |
| Чекбокс, радио, переключатель | не часть П7 | корни `.p-checkbox`, `.p-radiobutton`, `.p-toggleswitch` отдельные (`sizes.test.js`), зона 44x44 это правило Э1 |

### F5. Тач-планшет: поля 36 px и шрифт 15 px (находка по п. 3.1)

На тач-планшете (768-1199, `pointer: coarse`) кнопки 44 px, а поля 36 px со шрифтом 15 px (`--itk-field-h` и `--itk-field-fs` меняются только по ширине). iOS Safari увеличивает страницу при фокусе в поле со шрифтом меньше 16 px при любой ширине, и поле ниже 44 px хуже под палец. Тест `sizes.test.js` фиксирует эту строку как находку. **Предложение:** включить блок размеров полей по тому же условию, что у кнопок: `(max-width:767px), (max-width:1199px) and (pointer:coarse)`.

## Иконки (13.2)

| Требование | Результат | Доказательство |
|---|---|---|
| Таблица «имя из `icons.js` -> класс pi-*» полная и верная | да | `iconMap.test.js`: в таблице ровно 82 имени из `icons.js`, каждый класс есть в `primeicons.css` |
| CSS и шрифты primeicons подключаются из node_modules и отдаются с того же адреса | да в dev; сборку не запускал | браузер (dev-сервер): `/node_modules/primeicons/primeicons.css` и `/node_modules/primeicons/fonts/primeicons.woff2` с того же origin, `document.fonts` статус `loaded`, `document.fonts.check('16px primeicons')` истинно. `iconMap.test.js`: в `@font-face` пять локальных адресов (eot, woff2, woff, ttf, svg), внешних `http` нет. «Из бандла» (хэшированные файлы в `packages/cms/public/admin`) проверит `make admin-build` финального шага |
| Размер шрифтов в сборке | **находка F6** | см. ниже |

### F6. Vite положит в сборку все пять файлов шрифта (около 630 КБ), нужен один woff2

В `primeicons.css` `@font-face` перечисляет пять форматов; Vite выпускает каждый `url()` как отдельный файл (все больше `assetsInlineLimit` 4 КиБ, тест это проверяет): eot 85 156, svg 342 525, ttf 84 980, woff 85 056, woff2 35 148 байт, всего 632 865 байт (браузеры загружают только woff2). Файлы сборки лежат в Git (`packages/cms/public/admin`, `admin-build-check`), то есть +630 КБ в пакете без пользы. Это следует из исходников и поведения Vite, сборку я не запускал. **Предложения для Э1:** (а) собственный CSS с одним `@font-face` на `primeicons.woff2` плюс классы `.pi-*` (CSS 17 КБ, нужно переписать глифы), (б) Vite-плагин или хук `generateBundle`, который выпускает только woff2 и переписывает `src` в CSS; (в) принять размер. Прошу решить до Э1; на `make admin-size` шрифты не влияют («шрифты считаются отдельно», п. 2.6).

### Таблица «наше имя -> класс PrimeIcons»

Нет аналога в PrimeIcons 7.0.0: **11 имён** из 82: `layers`, `panelL`, `redo`, `grip`, `crop`, `enter`, `bold`, `italic`, `listOl`, `unlink`, `rows`. Они остаются SVG (исключение И2′). Три из них имеют приблизительную замену, которую решает владелец, не замена один в один: `layers` (`pi-clone`), `panelL` (`pi-objects-column`), `rows` (`pi-align-justify`); `redo` можно получить зеркалом `pi-undo` (`transform: scaleX(-1)`), `grip` грубо `pi-ellipsis-v` (2 точки вместо 6), `unlink` рисуется поверх `pi-link`. Одинаковые картинки у наших имён дублей: `menu` и `more2` дают `pi-bars`, `pages` и `doc` дают `pi-file`, `external` и `external2` дают `pi-external-link`. Визуальное сравнение SVG и глифа рядом: секция 7 страницы.

| Our name | PrimeIcons class | Note |
|---|---|---|
| `today` | `pi-list-check` | |
| `pages` | `pi-file` | |
| `layers` | NONE | nearest: pi-clone |
| `panelL` | NONE | nearest: pi-objects-column |
| `expand` | `pi-arrow-up-right-and-arrow-down-left-from-center` | |
| `shrink` | `pi-arrow-down-left-and-arrow-up-right-to-center` | |
| `inbox` | `pi-inbox` | |
| `image` | `pi-image` | |
| `sliders` | `pi-sliders-h` | |
| `external` | `pi-external-link` | |
| `chevR` | `pi-chevron-right` | |
| `chevD` | `pi-chevron-down` | |
| `chevL` | `pi-chevron-left` | |
| `menu` | `pi-bars` | |
| `plus` | `pi-plus` | |
| `x` | `pi-times` | |
| `search` | `pi-search` | |
| `more` | `pi-ellipsis-h` | |
| `up` | `pi-arrow-up` | |
| `down` | `pi-arrow-down` | |
| `copy` | `pi-copy` | |
| `eye` | `pi-eye` | |
| `eyeOff` | `pi-eye-slash` | |
| `trash` | `pi-trash` | |
| `undo` | `pi-undo` | |
| `redo` | NONE | nearest: pi-undo mirrored with transform: scaleX(-1) |
| `link` | `pi-link` | |
| `grip` | NONE | nearest: pi-ellipsis-v (2 dots instead of 6) |
| `upload` | `pi-upload` | |
| `phone` | `pi-phone` | |
| `check` | `pi-check` | |
| `warn` | `pi-exclamation-triangle` | |
| `alert` | `pi-exclamation-circle` | |
| `info` | `pi-info-circle` | |
| `sparkle` | `pi-sparkles` | |
| `clock` | `pi-clock` | |
| `send` | `pi-send` | |
| `refresh` | `pi-refresh` | |
| `filter` | `pi-filter` | |
| `crop` | NONE | no similar icon |
| `swap` | `pi-arrow-right-arrow-left` | |
| `globe` | `pi-globe` | |
| `monitor` | `pi-desktop` | |
| `phone2` | `pi-mobile` | |
| `users` | `pi-users` | |
| `lock` | `pi-lock` | |
| `doc` | `pi-file` | |
| `table` | `pi-table` | |
| `more2` | `pi-bars` | |
| `save` | `pi-save` | |
| `edit` | `pi-pencil` | |
| `logout` | `pi-sign-out` | |
| `cart` | `pi-shopping-cart` | |
| `tag` | `pi-tag` | |
| `star` | `pi-star` | |
| `enter` | NONE | no similar icon |
| `bold` | NONE | no similar icon |
| `italic` | NONE | no similar icon |
| `listUl` | `pi-list` | |
| `listOl` | NONE | no similar icon |
| `eraser` | `pi-eraser` | |
| `unlink` | NONE | nearest: pi-link with a slash drawn over it |
| `folder` | `pi-folder` | |
| `external2` | `pi-external-link` | |
| `list` | `pi-list` | |
| `map` | `pi-map` | |
| `box` | `pi-box` | |
| `chart` | `pi-chart-bar` | |
| `calendar` | `pi-calendar` | |
| `bell` | `pi-bell` | |
| `user` | `pi-user` | |
| `mail` | `pi-envelope` | |
| `heart` | `pi-heart` | |
| `bookmark` | `pi-bookmark` | |
| `grid` | `pi-th-large` | |
| `home` | `pi-home` | |
| `key` | `pi-key` | |
| `shield` | `pi-shield` | |
| `download` | `pi-download` | |
| `play` | `pi-play` | |
| `board` | `pi-objects-column` | |
| `rows` | NONE | nearest: pi-align-justify |

## Итоговые предложения по решениям ТЗ для группы theme

1. **П1: идём (основной вариант, `var()` в токенах), запасной план не нужен.** `var()` работает во всех проверенных токенах (Button, Input, Select, Message, Tag, Badge, Dialog mask, ToggleSwitch), смена темы без перезагрузки работает в том числе для панелей в `body`, радиусы следуют `--r`, функций, читающих hex, в пути генерации нет. Пункт 3.4.4: вызовов hex-функций нет. Условие для Э1: переопределить ещё 47 токенов (`gapFix.js`) или принять их как есть; решить F2 и F3 (контраст на `--ground`, pressed).
2. **У6: не включать.** `dt` показывает черновик (jsdom и браузер); превью собирается из настоящих компонентов. Для каждого компонента превью `dt` должен содержать var-ссылки на все токены, которые Aura по умолчанию берёт через корневую семантику (`--p-primary-color`, `--p-form-field-*`), иначе компонент покажет сохранённую тему: список токенов в `previewTokens.js`. Контрольная Button без `dt` на странице показывает эту разницу.
3. **П7: размеры из п. 3.1 как написано не выполняются в браузере** (F1): добавить `padding-block:0` для `.p-button`, `.p-select-label`, `.p-multiselect-label`. Блок размеров полей для тач-планшета (F5). Корни `.p-treeselect`, `.p-cascadeselect` не в списке.
4. **П6: механизм п. 5 работает.** Переопределения и плейсхолдеры безопасны при вызове `t()` без параметров. Остаётся работа Э1: каталоги, перевод, тексты kk на проверку носителю.
5. **Иконки:** 71 из 82 имён имеют точный аналог, 11 остаются SVG; решить F6 (размер шрифтов).

## Что смотреть в браузере (`#/__proto/theme`)

Адрес: `http://127.0.0.1:<порт dev-сервера>/bundles/itkcms/admin/#/__proto/theme` (запуск `make admin-mock`, порт из `ADMIN_PORT`, по умолчанию 18023).

1. **Окно 1280 (мышь).** Нажать «Run all checks» (около 30 с, не двигать мышь): внизу «N of 373 checks pass». Ожидается 9 несовпадений: 3 строки контраста `light #F2C94C` («text on page ground», F2) и 6 строк группы «sizes as in SPEC» (F1). Группа «sizes + padding fix» должна быть без несовпадений. Для строк focus пропуски («skipped») нормальны, если окно без клавиатурного фокуса: кликнуть в страницу и запустить заново, тогда проверится кольцо поля.
2. **Окно 375 и 320 (тач, мобильный user agent).** Те же кнопки: в секциях 5 и 5b все высоты 44 px, шрифт поля 16 px. Ожидается 3 несовпадения, только контраст на `--ground` (F2). Глазами: нет горизонтальной прокрутки страницы, кнопки и поля не меньше 44 px по высоте, таблица иконок прокручивается вместе со страницей.
3. **Бренды и радиусы.** Кнопки «default, dark, purple, orange, light» и «r 0, r 6, r 16» наверху страницы, либо выбор цвета. Смотреть секции 2 и 3: цвета меняются сразу, Dialog из секции 3 («Open dialog») берёт цвет маски `--itk-mask-background`, кнопки внутри берут новый бренд.
4. **Превью с `dt` (секция 4).** Рамка с фиолетовым черновиком и радиусом 16 px, при любом бренде на странице. Кнопка «No dt (control)» в ней остаётся цветом сохранённой темы, остальные фиолетовые.
5. **Секция 6 «Locale».** Переключатель en/ru/kk без перезагрузки: подпись MultiSelect, названия страниц Paginator (наведением, через `aria-label` в DevTools), месяц и дни DatePicker меняются.
6. **Секция 7 «Icons».** Колонки SVG и глиф рядом; красные строки это 11 имён без аналога.
7. **Клавиатура.** Tab на кнопки: кольцо фокуса 2 px `--cy` со сдвигом 2 px; Tab в поле: рамка `--cy` и кольцо 3 px `--cy-100`.

## Решения и отклонения от ТЗ

- Решений вне ТЗ не принималось. Предложения F1 (padding), F5 (тач-планшет), F6 (шрифты), `gapFix.js` описаны как предложения и к пресету не применены. В `preset.js` добавлен только блок `components` по таблице п. 3.1.
- Файл `admin/src/proto/theme/protoCss.js` содержит CSS п. 3.1 строкой: vitest не читает `.css` (даже с `?raw`), поэтому текст хранится в `.js`. `tokens.css` в тестах читается через fs (`testSite.js`), на странице через `?raw`.
- Заглушка `matchMedia` для jsdom (`matchMedia.js`) нужна, потому что `Select` вызывает `matchMedia` при монтировании; браузеру она не нужна. Страница подключает её, чтобы `scaffold.test.js` (монтирует страницу) проходил.
- Вне моей папки ничего не менялось. Нужна правка общего файла: нет. Замечание для общего `testing.js` (не менял): jsdom без `matchMedia` ломает любой `Select`; другие группы могут подключить `theme/matchMedia.js` или завести свою заглушку.

## Файлы группы

- Страница и панели: `Page.vue`, `ButtonMatrix.vue`, `FieldMatrix.vue`, `DtPreview.vue`, `SizesPanel.vue`, `LocalePanel.vue`, `IconsPanel.vue`, `ChecksPanel.vue`.
- Данные и помощники: `siteTheme.js` (переменные темы и заменитель сервера), `protoCss.js` (CSS п. 3.1), `previewTokens.js`, `primeLocale.js`, `iconMap.js`, `gapFix.js`, `cssResolve.js` (разбор CSS и цвета), `browserChecks.js` (проверки живой панели), `matchMedia.js`, `mountAll.js`, `specTable.js`, `testSite.js`.
- Тесты: `preset.test.js` (134), `colors.test.js` (23), `previewDt.test.js` (19), `sizes.test.js` (19), `locale.test.js` (11), `noHex.test.js` (4), `gaps.test.js` (2), `iconMap.test.js` (8).
- Общий файл, который я менял по заданию: `admin/src/proto/preset.js` (блок `components`).

## Исправления по ревью

Код группы в этом круге не менялся: два замечания по группе отнесены к Claude, а не к исполнителю.

- **Доказательства 3.4.1-3.4.3 (самописный разборщик `cssResolve.js`, лестница бренда из заменителя `siteTheme.js`, «364 из 373» только со слов исполнителя, 375 и 320 px в браузере не прогонялись, контраст светлых брендов на значениях серверной Palette не проверен).** Вывод «П1: идём» правдоподобен, но независимо не подтверждён. Что остаётся сделать Claude: «Run all checks» на `#/__proto/theme` в Chromium на 1280 px и с эмуляцией телефона, смена `--brand` в DevTools, сверка с 9 заявленными несовпадениями (3 контраста `light #F2C94C`, F2, и 6 строк «sizes as in SPEC», F1); контраст светлых брендов на значениях серверной Palette (PHP, отдельной правкой).
- **П7 в формулировке ТЗ не выполняется** (Button 40.5 px вместо 34, small 33.5 вместо 28, Select 42 вместо 36). Правило `padding-block:0` (F1), блок для тач-планшета (F5), шрифты иконок (F6) и `gapFix.js` (47 токенов) придуманы исполнителем и вне ТЗ. Claude проверяет F1 в Chromium и до Э1 вносит решение в п. 3.1; без решения Э1 перенесёт неверные размеры.
- Отдельно, найдено попутно при проверке `--vvh` (группа overlays): Dialog и Drawer пишут `position`, `height`, `top`, `align-items` в `style` своей маски, поэтому правила размеров и `--vvh` для них должны быть с `!important` и стоять на маске, см. `overlays/REPORT.md`, пункт 4 «Divergences». Для `prime.css` Э1 это важнее, чем размеры полей.
