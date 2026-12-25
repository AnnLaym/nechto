import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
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
// Каждый стиль игры — текстом: стили компонентов, общие таблицы клиента и таблица страницы.
function styleSources(): { file: string; css: string }[] {
    const components = vueFiles(SRC).flatMap((file) =>
        parse(read(file), { filename: file }).descriptor.styles.map((style) => ({ file, css: style.content })),
    )
    return [...components, ...clientTables(), PAGE].map((source) =>
        typeof source === 'string' ? { file: source, css: read(source) } : source,
    )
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
// Слова, которые игра может поставить классами: все слова-идентификаторы из значений class и :class (у оболочки —
// className) и из classList в коде. Набор взят с запасом: в него попадают и слова выражений внутри условий.
// Лишнее слово оставит в таблице лишнее правило, а пропущенное выбросило бы действующее.
function gameClassWords(): Set<string> {
    const files = [...allFiles(SRC).filter((path) => /\.(vue|ts)$/.test(path)), join(ROOT, 'public', 'index.html'), join(ROOT, 'public', 'app.jsx')]
    const names = new Set<string>()
    for (const file of files) {
        const text = read(file)
        for (const match of text.matchAll(/[:\s]class(?:Name)?\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
            for (const word of (match[1] ?? match[2]).matchAll(/[\w-]+/g)) names.add(word[0])
        }
        for (const match of text.matchAll(/classList\.(?:add|toggle|remove)\(\s*['"]([\w-]+)['"]/g)) names.add(match[1])
    }
    return names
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
        const game = gameClassWords()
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
