import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileStyle, parse } from 'vue/compiler-sfc'

// Исходники игры: стили экрана в экранных тестах не собираются, поэтому проходят через тот же сборщик отдельно.
const SRC = join(__dirname, '..', '..', '..', 'src')
const ROOT = join(SRC, '..')
// Общие таблицы клиента: правила, не принадлежащие одному компоненту.
const SHARED = join(SRC, 'styles')
// Таблица страницы: тело страницы и то, что рисует оболочка платформы.
const PAGE = join(ROOT, 'public', 'style.css')
// Классы, которые на элементы страницы ставит оболочка платформы: панели комнаты, её окна, значок говорящего.
// Код оболочки в репозиторий не входит, поэтому её классы перечислены здесь.
const SHELL_CLASSES = ['panel', 'panel-accent', 'popup_modals', 'modal_buttons', 'btn', 'btn_pmry', 'btn_sdry', 'user-audio-marker', 'speaking']

function allFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) return allFiles(path)
        return [path]
    })
}
function vueFiles(dir: string): string[] {
    return allFiles(dir).filter((path) => path.endsWith('.vue'))
}
function read(file: string): string {
    return readFileSync(file, 'utf8')
}
function clientTables(): string[] {
    return existsSync(SHARED)
        ? allFiles(SHARED)
              .filter((path) => path.endsWith('.css'))
              .sort()
        : []
}
// Компонент игры: имя, папка, шаблон, скрипт и стили.
type Component = { name: string; dir: string; template: string; script: string; styles: { css: string; scoped: boolean }[] }
function components(): Component[] {
    return vueFiles(SRC).map((file) => {
        const { descriptor } = parse(read(file), { filename: file })
        return {
            name: basename(file, '.vue'),
            dir: dirname(file),
            template: descriptor.template?.content ?? '',
            script: [descriptor.script?.content, descriptor.scriptSetup?.content].filter(Boolean).join('\n'),
            styles: descriptor.styles.map((style) => ({ css: style.content, scoped: style.scoped })),
        }
    })
}
// Каждый стиль игры — текстом: стили компонентов, общие таблицы клиента и таблица страницы.
// Папка нужна адресам картинок и шрифтов: относительный адрес считается от неё.
function styleSources(): { file: string; css: string; dir: string }[] {
    const own = components().map((component) => ({
        file: `${component.name}.vue`,
        dir: component.dir,
        css: component.styles.map((style) => style.css).join('\n'),
    }))
    const shared = [...clientTables(), PAGE].map((file) => ({ file: basename(file), dir: dirname(file), css: read(file) }))
    return [...own, ...shared]
}
// Ссылка на переменную в тексте: имя — целое либо начало семейства, номер которому дописывает шаблонная строка.
type VariableUse = { name: string; family: boolean }
// Переменные, на которые ссылается текст: в таблице, во встроенном стиле разметки, в строке кода.
function variableUses(text: string): VariableUse[] {
    return [...text.matchAll(/var\(\s*(--[\w-]+)(\$\{)?/g)].map((match) => ({ name: match[1], family: match[2] !== undefined }))
}
// Ссылка разрешается определением: целая — с тем же именем, семейство — хоть с одной переменной такого начала.
function isUsed(name: string, uses: VariableUse[]): boolean {
    return uses.some((use) => (use.family ? name.startsWith(use.name) : use.name === name))
}
// Серия правил: селекторы, отличающиеся только номером. Первое правило серии — образец, каждое следующее названо с ним.
function ruleSeries(css: string, file: string): string[] {
    const root = compileStyle({ source: css, filename: file, id: 'data-v-check' }).rawResult?.root
    const series: string[] = []
    const model = new Map<string, string>()
    root?.walkRules((rule) => {
        if (!/-\d+(?![\w%])/.test(rule.selector)) return
        const shape = rule.selector.replace(/-?\d+(?![\w%])/g, '-N')
        const first = model.get(shape)
        if (first) series.push(`${file}: правило "${rule.selector}" повторяет "${first}" с другим номером`)
        else model.set(shape, rule.selector)
    })
    return series
}
// Классы, которые селекторы стиля ожидают на элементах: из предысловий правил, без комментариев.
function selectorClasses(css: string): string[] {
    return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].flatMap((match) =>
        [...match[1].matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((part) => part[1]),
    )
}
// Адреса картинок и шрифтов в стиле: без данных data: и без комментариев.
function styleUrls(css: string): string[] {
    const found = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/url\(\s*['"]?([^'")]+?)['"]?\s*\)/g)]
    return found.map((match) => match[1]).filter((url) => !url.startsWith('data:'))
}
// Файл, куда ведёт адрес в стиле: относительный считается от папки таблицы, с «/nechto/» — от public (так раздаёт
// его платформа), прочий с «/» — от корня проекта (так его понимает сборщик клиента).
function styleFile(dir: string, url: string): string {
    if (!url.startsWith('/')) return resolve(dir, url)
    return join(ROOT, url.slice(1).replace(/^nechto\//, 'public/'))
}
// Слова, которые разметка или код могут поставить классами: слова-идентификаторы из всего, что стоит в кавычках, —
// значений class, условий (`:class="{ 'can-hide': on }"`), свойств компонента (`:class="position"`), шаблонных строк
// (`a-${…}` даёт начало имени). Набор взят с запасом: в него попадают и слова выражений внутри условий.
// Лишнее слово оставит лишнее правило, а пропущенное выбросило бы действующее.
function quotedWords(text: string): Set<string> {
    const names = new Set<string>()
    for (const match of text.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) {
        for (const word of (match[1] ?? match[2] ?? match[3]).matchAll(/[\w-]+/g)) names.add(word[0])
    }
    return names
}
// Открывающий тег корня шаблона — без комментариев перед ним.
function rootTag(template: string): string {
    const markup = template.replace(/<!--[\s\S]*?-->/g, '')
    return markup
        .slice(markup.search(/<[A-Za-z]/))
        .match(/<[A-Za-z][\w.:-]*(?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>=`]+))?)*\s*\/?>/)?.[0]
}
// Слова разметки и кода всей игры: компоненты, код клиента, разметка страницы и его оболочка.
function gameWords(): Set<string> {
    const files = [...allFiles(SRC).filter((path) => /\.ts$/.test(path)), join(ROOT, 'public', 'index.html'), join(ROOT, 'public', 'app.jsx')]
    const markup = components().map((component) => `${component.template}\n${component.script}`)
    return quotedWords([...markup, ...files.map(read)].join('\n'))
}

describe('Стили компонентов', () => {
    it('стили всех компонентов собираются без ошибок', () => {
        const files = vueFiles(SRC)
        const broken = files.flatMap((file) => {
            const { descriptor, errors } = parse(read(file), { filename: file })
            const styles = descriptor.styles.map((style, index) =>
                compileStyle({ source: style.content, filename: file, id: 'data-v-check', scoped: style.scoped }).errors.map(
                    (error) => `${file}, стиль №${index + 1}: ${error.message}`,
                ),
            )
            return [...errors.map((error) => `${file}: ${error.message}`), ...styles.flat()]
        })
        // компонентов в игре больше десятка: пустой список означал бы, что поиск ничего не нашёл
        expect(files.length).toBeGreaterThan(10)
        expect(broken).toEqual([])
    })

    it('стиль компонента действует только на его разметку', () => {
        // Глобальный блок в компоненте стилизует чужие элементы — тело страницы или другого компонента, — и его
        // правила ищут не там, где они лежат. Правила всей страницы лежат в таблице страницы и общих таблицах клиента.
        const list = components()
        const global = list
            .filter((component) => component.styles.some((style) => !style.scoped))
            .map((component) => `${component.name}: блок без scoped`)
        // Внутри scoped-блока правило выходит за разметку компонента только через :global или глубокий селектор.
        const ESCAPE = /:global\(|>>>|\/deep\//
        const escaped = list.flatMap((component) =>
            component.styles
                .filter((style) => style.scoped)
                .map((style) => style.css.match(ESCAPE)?.[0])
                .filter(Boolean)
                .map((hole) => `${component.name}: ${hole}`),
        )
        // стили есть у многих компонентов, и обход найдётся: иначе пустые списки ниже ничего не доказывали бы
        expect(list.filter((component) => component.styles.length > 0).length).toBeGreaterThan(10)
        expect('.a :global(.b) {}'.match(ESCAPE)?.[0]).toBe(':global(')
        expect(global).toEqual([])
        expect(escaped).toEqual([])
    })

    it('нет правил для классов, которых никто не ставит', () => {
        const list = components().map((component) => {
            const kebab = component.name.replace(/[A-Z]/g, (cap, at) => (at ? `-${cap}` : cap).toLowerCase())
            return {
                component,
                markup: `${component.template}\n${component.script}`,
                tag: new RegExp(`<(${component.name}|${kebab})(?=[\\s/>])`),
            }
        })
        const game = gameWords()
        const dead: string[] = []
        for (const { component, markup, tag } of list) {
            // Стиль компонента помечает только его разметку, глобальный — всю страницу. Родитель ставит классы
            // на корень компонента — прямо или через его свойство (`:class="position"`), — а корень дочернего
            // компонента получает метку стиля родителя: их разметка и код — тоже источник классов.
            const near = [
                markup,
                ...list.filter((other) => tag.test(other.component.template)).map((other) => other.markup),
                ...list
                    .filter((other) => other.component.name !== component.name && other.tag.test(component.template))
                    .map((other) => rootTag(other.component.template)),
            ]
            for (const style of component.styles) {
                const known = style.scoped ? quotedWords(near.join('\n')) : game
                const isKnown = (name: string) =>
                    [...known].some((word) => word === name || (word.endsWith('-') && name.startsWith(word)))
                for (const name of new Set(selectorClasses(style.css))) {
                    if (!isKnown(name) && !SHELL_CLASSES.includes(name)) dead.push(`${component.name}: .${name}`)
                }
            }
        }
        // разбор находит и мёртвое, и живое: иначе пустой список выше ничего не доказывал бы
        const sample = quotedWords('<i class="material-icons host-button" :class="{ \'can-hide\': on }"></i>')
        expect(sample.has('host-button') && sample.has('can-hide')).toBe(true)
        const root = quotedWords(rootTag('<!-- комментарий --><div class="a" :class="{ b: on }"><i class="c" /></div>'))
        // корень шаблона — только первый тег: вложенные элементы метку родителя не получают
        expect(root.has('a') && root.has('b') && !root.has('c')).toBe(true)
        expect(dead).toEqual([])
    })

    it('нет пустых правил', () => {
        // Пустое правило ничего не делает: остаётся от удалённого класса или от заготовки.
        const empty = styleSources()
            .filter((style) => /\{\s*\}/.test(style.css.replace(/\/\*[\s\S]*?\*\//g, '')))
            .map((style) => style.file)
        expect(empty).toEqual([])
    })

    it('свойство не повторяется в правиле, а селектор — на своём уровне', () => {
        // Второе объявление перекрывает первое, и первое ничего не делает. Правило с повторным селектором рядом
        // ничего не добавляет: объявления можно свести в одно правило.
        const doubled: string[] = []
        for (const { file, css } of styleSources()) {
            const root = compileStyle({ source: css, filename: file, id: 'data-v-check' }).rawResult?.root
            root?.walkRules((rule) => {
                const props: string[] = []
                rule.walkDecls((decl) => {
                    if (decl.parent === rule) props.push(decl.prop)
                })
                const again = props.filter((name, at) => props.indexOf(name) !== at)
                for (const prop of again) doubled.push(`${file}: в правиле "${rule.selector}" дважды ${prop}`)
            })
            const siblings = new Map<object, Map<string, number>>()
            root?.walkRules((rule) => {
                const parent = rule.parent
                if (!parent) return
                const counts = siblings.get(parent) ?? new Map<string, number>()
                counts.set(rule.selector, (counts.get(rule.selector) ?? 0) + 1)
                siblings.set(parent, counts)
            })
            for (const [selector, times] of [...siblings.values()].flatMap((counts) => [...counts])) {
                if (times > 1) doubled.push(`${file}: селектор "${selector}" ×${times}`)
            }
        }
        expect(doubled).toEqual([])
    })

    it('нет правил, повторяющих другое правило с другим номером', () => {
        // Серия правил «класс с номером» — таблица значений, записанная правилами: каждое повторяет соседнее, меняя
        // только номер и значение. Значения такой серии — переменные с номером, а правило одно на все номера.
        const series = styleSources().flatMap(({ file, css }) => ruleSeries(css, file))
        // разбор находит серию и не трогает одиночное правило с номером: иначе пустой список ниже ничего не доказывал бы
        expect(ruleSeries('/* .a-9 {} */ .b-1 { top: 1px } .b-2 { top: 2px } .b-1.c {} .c-7 { left: 0 }', 'x.css')).toEqual([
            'x.css: правило ".b-2" повторяет ".b-1" с другим номером',
        ])
        expect(series).toEqual([])
    })
})

describe('Общие таблицы', () => {
    it('каждая таблица клиента подключена в main.ts', () => {
        const main = read(join(SRC, 'main.ts'))
        const tables = clientTables()
        // таблиц в игре больше одной: пустой список означал бы, что поиск ничего не нашёл
        expect(tables.length).toBeGreaterThan(1)
        const missing = tables.filter((path) => !main.includes(`'./styles/${relative(SHARED, path).replace(/\\/g, '/')}'`))
        expect(missing).toEqual([])
    })

    it('таблица страницы подключена в index.html', () => {
        expect(read(join(ROOT, 'public', 'index.html'))).toContain('/nechto/style.css')
    })

    it('собираются без ошибок', () => {
        const broken = [...clientTables(), PAGE].flatMap((file) =>
            compileStyle({ source: read(file), filename: file, id: 'data-v-check' }).errors.map((error) => `${file}: ${error.message}`),
        )
        expect(broken).toEqual([])
    })

    it('вне src/styles общих таблиц нет', () => {
        // Таблица, лежащая где-нибудь ещё, действует на страницу, но две проверки выше её не видят.
        const loose = allFiles(SRC).filter((path) => /\.(css|scss)$/.test(path) && relative(SHARED, path).startsWith('..'))
        expect(loose).toEqual([])
    })

    it('в таблице страницы нет правил для классов, которых никто не ставит', () => {
        // Правило, класс которого не появляется ни на одном элементе, не действует никогда: таблица страницы
        // пришла из другой игры. Классы ставит игра (разметка и код) или оболочка платформы.
        const game = gameWords()
        const unknown = [...new Set(selectorClasses(read(PAGE)))].filter((name) => !game.has(name) && !SHELL_CLASSES.includes(name))
        // разбор находит и мёртвое, и живое: иначе пустой список ниже ничего не доказывал бы
        expect(selectorClasses('/* .вКомментарии */ .a, .b:hover > .c-d {} @media (max-width: 900px) { .e { width: 0.5px } }')).toEqual([
            'a',
            'b',
            'c-d',
            'e',
        ])
        // класс в середине статической строки и ключ объекта в кавычках
        expect(game.has('host-button')).toBe(true)
        expect(game.has('can-hide')).toBe(true)
        // класс с номером из шаблонной строки узнаётся по началу имени до номера
        expect(quotedWords('<i :class="{ [`a-${n}`]: on }"></i>').has('a-')).toBe(true)
        expect(game.size).toBeGreaterThan(100)
        expect(unknown).toEqual([])
    })

    it('за каждым адресом картинки или шрифта в стилях — файл проекта', () => {
        // Сборщик стилей адрес не проверяет, браузер тоже: неверный путь даёт пустой фон или запасной шрифт.
        const sources = styleSources()
        const missing = sources.flatMap(({ file, dir, css }) =>
            styleUrls(css).filter((url) => !existsSync(styleFile(dir, url))).map((url) => `${file}: ${url}`),
        )
        // разбор находит адреса и понимает, откуда их считать: иначе пустой список ниже ничего не доказывал бы
        const sample = "a { background: url('img/a.png') url( \"img/b.png\" ) } /* url(img/c.png) */"
        expect(styleUrls(sample)).toEqual(['img/a.png', 'img/b.png'])
        // данные внутри адреса — не файл
        expect(styleUrls('i { mask: url(data:image/png;base64,AA) }')).toEqual([])
        expect(sources.flatMap((style) => styleUrls(style.css)).length).toBeGreaterThan(5)
        const shown = (file: string) => relative(ROOT, file).replace(/\\/g, '/')
        expect(shown(styleFile(SHARED, '../img/a.png'))).toBe('src/img/a.png')
        expect(shown(styleFile(SHARED, '/nechto/img/a.png'))).toBe('public/img/a.png')
        expect(shown(styleFile(SHARED, '/src/fonts/a.ttf'))).toBe('src/fonts/a.ttf')
        expect(missing).toEqual([])
    })
})

// Объявления со знаком важности: файл, селектор и свойство.
function forcedDecls(css: string, file: string): string[] {
    const root = compileStyle({ source: css, filename: file, id: 'data-v-check' }).rawResult?.root
    const found: string[] = []
    root?.walkDecls((decl) => {
        const selector = (decl.parent as { selector?: string }).selector ?? ''
        if (decl.important) found.push(`${file}: ${selector} { ${decl.prop} }`)
    })
    return found
}

describe('Знак важности', () => {
    it('со знаком важности — только то, что перебивает знак или встроенный стиль оболочки', () => {
        // Знак важности выводит объявление из каскада: любую следующую правку оно встречает не порядком таблиц и
        // специфичностью, а молчаливой победой там, где правило должно было уступить. Внутри игры споры решает
        // каскад; знак нужен лишь там, где игра перебивает оболочку платформы — её собственный знак или её
        // встроенный стиль.
        const forced = styleSources().flatMap((style) => forcedDecls(style.css, style.file))
        // разбор находит знак в объявлении и внутри условия, а слово в комментарии не считает: иначе пустой список
        // ниже ничего не доказывал бы
        expect(forcedDecls('/* top: 0 !important */ .a { top: 1px !important; left: 0 } @media print { .b { color: red !important } }', 'x.css')).toEqual([
            'x.css: .a { top }',
            'x.css: .b { color }',
        ])
        // четыре объявления перебивают оболочку платформы: ореол говорящего — её собственный знак; цвет фона тела —
        // фоновую картинку комнаты, уровни окна и подложки — встроенные уровни её библиотеки окон
        expect(forced).toEqual([
            'platform.css: .popup_modals { z-index }',
            'platform.css: .modal_backdrop { z-index }',
            'style.css: body.dark-theme { background-color }',
            'style.css: .user-audio-marker.speaking { box-shadow }',
        ])
    })
})

// Таблица шрифтов: описания шрифтов, которые игра загружает сама.
const FONTS = join(SHARED, 'fonts.css')
// Семейства, которые игра не загружает: системная строка базы (Inter — если установлен, дальше запасные) и inherit.
const OUTSIDE_FONTS = ['Inter', 'system-ui', 'Avenir', 'Helvetica', 'Arial', 'sans-serif', 'inherit']
// Таблица шрифтов текстом; пока её нет — пусто, и проверки ниже сообщают о недостающем, а не падают на чтении.
const fontTable = () => (existsSync(FONTS) ? read(FONTS) : '')
// Описания шрифтов таблицы: семейство и адреса файлов.
function fontFaces(css: string): { family: string; urls: string[] }[] {
    return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@font-face\s*\{([^}]*)\}/g)].map((match) => ({
        family: match[1].match(/font-family\s*:\s*['"]?([^;'"]+)['"]?\s*;/)?.[1] ?? '',
        urls: styleUrls(match[1]),
    }))
}
// Семейства, на которые ссылается текст: значения font-family — в таблице и во встроенном стиле разметки.
// Значение кончается концом объявления или блока, знаком важности либо закрывающей кавычкой атрибута style.
function fontFamilies(text: string): string[] {
    const used = [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/font-[Ff]amily\s*[:=]\s*([^;}!]+?)(?=[;}!]|">|$)/gm)]
    return used
        .flatMap((match) => match[1].replace(/['"]/g, '').split(','))
        .map((name) => name.trim())
        .filter(Boolean)
}

describe('Шрифты', () => {
    it('шрифты описаны только в таблице шрифтов', () => {
        // Описание в стиле компонента достаётся всей странице, а дубли одного семейства молча конкурируют:
        // рисуется тот файл, чья таблица в странице последняя.
        const elsewhere = styleSources()
            .filter((style) => style.file !== basename(FONTS) && /@font-face/.test(style.css.replace(/\/\*[\s\S]*?\*\//g, '')))
            .map((style) => style.file)
        expect(elsewhere).toEqual([])
    })

    it('в таблице шрифтов каждое семейство описано один раз, и за каждым адресом — файл', () => {
        // Кроме описаний в таблице ничего нет: это таблица шрифтов, а не место для правил.
        const faces = fontFaces(fontTable())
        const families = faces.map((face) => face.family)
        const doubled = families.filter((family, at) => families.indexOf(family) !== at)
        const missing = faces.flatMap((face) => face.urls.filter((url) => !existsSync(styleFile(SHARED, url))).map((url) => `${face.family}: ${url}`))
        const rest = fontTable()
            .replace(/\/\*[\s\S]*?\*\//g, '')
            .replace(/@font-face\s*\{[^}]*\}/g, '')
            .trim()
        // разбор находит и семейство, и адреса: иначе пустые списки ниже ничего не доказывали бы
        expect(fontFaces("/* x */ @font-face { font-family: 'A B'; src: url('../fonts/a.woff2') format('woff2'), url('../fonts/a.woff'); }")).toEqual([
            { family: 'A B', urls: ['../fonts/a.woff2', '../fonts/a.woff'] },
        ])
        expect(faces.length).toBeGreaterThan(2)
        expect(doubled).toEqual([])
        expect(missing).toEqual([])
        expect(rest).toBe('')
    })

    it('каждый описанный шрифт используется, а каждый шрифт, на который ссылается игра, описан или приходит извне', () => {
        // Ссылка на незагруженное семейство не ошибка ни для сборщика, ни для браузера: текст рисуется запасным.
        const markup = components()
            .map((component) => `${component.template}\n${component.script}`)
            .join('\n')
        const used = fontFamilies([...styleSources().map((style) => style.css), markup, read(join(ROOT, 'public', 'app.jsx'))].join('\n'))
        const declared = fontFaces(fontTable()).map((face) => face.family)
        const unused = declared.filter((family) => !used.includes(family))
        const unknown = [...new Set(used)].filter((family) => !declared.includes(family) && !OUTSIDE_FONTS.includes(family))
        // поиск находит и лишнее, и неизвестное: иначе пустые списки ниже ничего не доказывали бы
        expect(fontFamilies('.a { font-family: \'X\', serif } .b { font-family: Y !important } <i style="font-family: \'Z\'">')).toEqual(['X', 'serif', 'Y', 'Z'])
        expect(used.length).toBeGreaterThan(5)
        expect(unused).toEqual([])
        expect(unknown).toEqual([])
    })
})

describe('Переменные стилей', () => {
    // Определения — в таблицах и во встроенных стилях разметки (`:style="{ '--прогресс: 1 }"`); ссылки — там же и в коде.
    const picture = () => {
        const code = allFiles(SRC)
            .filter((path) => /\.(ts|vue)$/.test(path))
            .map(read)
            .join('\n')
        const css = styleSources().map((style) => style.css).join('\n')
        const declared = [...css.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1])
        const inline = [...(css + code).matchAll(/['"](--[\w-]+)['"]\s*:/g)].map((match) => match[1])
        const defined = new Set([...declared, ...inline])
        return { defined, uses: variableUses(css + code) }
    }

    it('на каждую переменную, на которую что-то ссылается, есть определение', () => {
        // Ссылка на несуществующую переменную не ошибка ни для сборщика, ни для браузера: правило перестаёт
        // действовать целиком. Ссылки собраны из стилей, разметки и кода клиента — строкой стиля бывает и шаблон.
        const { defined, uses } = picture()
        const unknown = [
            ...new Set(
                uses
                    .filter((use) => !(use.family ? [...defined].some((name) => name.startsWith(use.name)) : defined.has(use.name)))
                    .map((use) => use.name),
            ),
        ]
        // поиск умеет находить неизвестное и узнаёт семейство: иначе пустой список ниже ничего не доказывал бы
        expect(variableUses('.a { color: var(--no-such-one) }').filter((use) => !defined.has(use.name)).map((use) => use.name)).toEqual(['--no-such-one'])
        expect(variableUses('.a { color: var(--part-${n}) }').filter((use) => use.family).map((use) => use.name)).toEqual(['--part-'])
        expect(uses.length).toBeGreaterThan(0)
        expect(unknown).toEqual([])
    })

    it('каждая объявленная переменная используется', () => {
        // Переменная, на которую ничто не ссылается, — остаток удалённого правила: её значение нигде не действует.
        const { defined, uses } = picture()
        const unused = [...defined].filter((name) => !isUsed(name, uses))
        // проверка находит лишнее и отпускает переменную семейства: иначе пустой список ниже ничего не доказывал бы
        expect(['--a', '--b-1', '--b-2', '--c'].filter((name) => !isUsed(name, variableUses('x { p: var(--a) q: var(--b-${n}) }')))).toEqual(['--c'])
        expect(defined.size).toBeGreaterThan(0)
        expect(unused).toEqual([])
    })
})
