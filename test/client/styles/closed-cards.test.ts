import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'vue/compiler-sfc'

// Исходники игры: в экранных тестах стили не собираются, правила ищутся в тексте стиля компонента.
const COMPONENTS = join(__dirname, '..', '..', '..', 'src', 'components')
// Стили файла целиком, без комментариев: правило ищется по селектору, а перед ним может стоять пояснение.
const stylesOf = (file: string) =>
    parse(readFileSync(join(COMPONENTS, file), 'utf8'))
        .descriptor.styles.map((style) => style.content)
        .join('\n')
        .replace(/\/\*[\s\S]*?\*\//g, '')
// Объявления правила с таким селектором.
const declarations = (css: string, selector: string) =>
    css.match(new RegExp(`(?:^|\\})\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? ''
const value = (rule: string, property: string) => rule.match(new RegExp(`(?:^|[;\\s])${property}\\s*:\\s*([^;]+)`))?.[1]?.trim()

describe('Закрытые карты на столе', () => {
    const table = stylesOf('Table.vue')
    const card = stylesOf('Card.vue')
    const closed = declarations(table, '.face-down-card')

    it('рамка той же краски и той же толщины, что у карт, лежащих на столе', () => {
        // у карты рамка — это чёрный фон под отступом вокруг картинки
        const paint = value(declarations(card, '.game-card'), 'background-color')
        const thickness = value(declarations(card, '.table-card:not(.zoomed)'), 'padding')
        expect(paint).toBe('black')
        expect(thickness).toBe('3px')
        expect(value(closed, 'background-color')).toBe(paint)
        expect(value(closed, 'padding')).toBe(thickness)
    })

    it('рамка не заходит на картинку: рубашка обрезается по внутреннему краю рамки', () => {
        expect(value(closed, 'background-clip')).toBe('padding-box')
    })

    it('рубашка, не совпадающая по пропорциям с картой, обрезается по центру, а не с одного края', () => {
        expect(value(closed, 'background-position')).toBe('center')
    })
})
