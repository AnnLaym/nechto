import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileStyle, parse } from 'vue/compiler-sfc'

// Исходники игры: стили экрана в экранных тестах не собираются, поэтому проходят через тот же сборщик отдельно.
const SRC = join(__dirname, '..', '..', '..', 'src')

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
// Каждый стиль игры — текстом: стили компонентов и общие таблицы (страницы и клиента).
function styleSources(): { file: string; css: string }[] {
    const components = vueFiles(SRC).flatMap((file) =>
        parse(readFileSync(file, 'utf8'), { filename: file }).descriptor.styles.map((style) => ({ file, css: style.content })),
    )
    const shared = allFiles(join(SRC, 'style'))
        .concat(join(SRC, 'style.css'), join(SRC, '..', 'public', 'style.css'))
        .filter((path) => /\.(css|scss)$/.test(path))
        .map((file) => ({ file, css: readFileSync(file, 'utf8') }))
    return [...components, ...shared]
}
// Имена переменных, на которые ссылается текст: в таблице, во встроенном стиле разметки, в строке кода.
function variableUses(text: string): string[] {
    return [...text.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1])
}

describe('Стили компонентов', () => {
    it('стили всех компонентов собираются без ошибок', () => {
        const files = vueFiles(SRC)
        const broken = files.flatMap((file) => {
            const { descriptor, errors } = parse(readFileSync(file, 'utf8'), { filename: file })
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

describe('Переменные стилей', () => {
    it('на каждую переменную, на которую что-то ссылается, есть определение', () => {
        // Ссылка на несуществующую переменную не ошибка ни для сборщика, ни для браузера: правило перестаёт
        // действовать целиком. Ссылки собраны из стилей, разметки и кода клиента — строкой стиля бывает и шаблон.
        const code = allFiles(SRC)
            .filter((path) => /\.(ts|vue)$/.test(path))
            .map((path) => readFileSync(path, 'utf8'))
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
