import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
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
// Компонент игры: имя, шаблон, скрипт и стили.
type Component = { name: string; template: string; script: string; styles: { css: string; scoped: boolean }[] }
function components(): Component[] {
    return vueFiles(SRC).map((file) => {
        const { descriptor } = parse(read(file), { filename: file })
        return {
            name: basename(file, '.vue'),
            template: descriptor.template?.content ?? '',
            script: [descriptor.script?.content, descriptor.scriptSetup?.content].filter(Boolean).join('\n'),
            styles: descriptor.styles.map((style) => ({ css: style.content, scoped: style.scoped })),
        }
    })
}
// Каждый стиль игры — текстом: стили компонентов, общие таблицы клиента и таблица страницы.
function styleSources(): { file: string; css: string }[] {
    const own = components().map((component) => ({ file: `${component.name}.vue`, css: component.styles.map((style) => style.css).join('\n') }))
    const shared = [...clientTables(), PAGE].map((file) => ({ file: basename(file), css: read(file) }))
    return [...own, ...shared]
}
// Имена переменных, на которые ссылается текст: в таблице, во встроенном стиле разметки, в строке кода.
function variableUses(text: string): string[] {
    return [...text.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1])
}
// Классы, которые селекторы стиля ожидают на элементах: из предысловий правил, без комментариев.
function selectorClasses(css: string): string[] {
    return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].flatMap((match) =>
        [...match[1].matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((part) => part[1]),
    )
}
// Слова, которые разметка или код могут поставить классами: слова-идентификаторы из всего, что стоит в кавычках, —
// значений class, условий (`:class="{ 'can-hide': on }"`), свойств компонента (`:class="position"`), шаблонных строк
// (`slot-color-${…}`). Набор взят с запасом: в него попадают и слова выражений внутри условий.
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
        // класс в середине статической строки, ключ объекта в кавычках и начало шаблонной строки в вычисляемом ключе
        expect(game.has('host-button')).toBe(true)
        expect(game.has('can-hide')).toBe(true)
        expect(game.has('slot-color-')).toBe(true)
        expect(game.size).toBeGreaterThan(100)
        expect(unknown).toEqual([])
    })
})

describe('Переменные стилей', () => {
    it('на каждую переменную, на которую что-то ссылается, есть определение', () => {
        // Ссылка на несуществующую переменную не ошибка ни для сборщика, ни для браузера: правило перестаёт
        // действовать целиком. Ссылки собраны из стилей, разметки и кода клиента — строкой стиля бывает и шаблон.
        const code = allFiles(SRC)
            .filter((path) => /\.(ts|vue)$/.test(path))
            .map(read)
            .join('\n')
        const css = styleSources().map((style) => style.css).join('\n')
        const defined = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]))
        const unknown = [...new Set(variableUses(css + code))].filter((name) => !defined.has(name))
        // поиск умеет находить неизвестное: иначе пустой список ниже ничего не доказывал бы
        expect(variableUses('.a { color: var(--no-such-one) }').filter((name) => !defined.has(name))).toEqual(['--no-such-one'])
        expect(variableUses(css + code).length).toBeGreaterThan(0)
        expect(unknown).toEqual([])
    })
})
