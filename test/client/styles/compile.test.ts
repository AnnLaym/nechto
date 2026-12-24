import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compileStyle, parse } from 'vue/compiler-sfc'

// Исходники игры: стили экрана в экранных тестах не собираются, поэтому проходят через тот же сборщик отдельно.
const SRC = join(__dirname, '..', '..', '..', 'src')

function vueFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) return vueFiles(path)
        return entry.name.endsWith('.vue') ? [path] : []
    })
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
