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
// Правила стиля: список селекторов и объявления. Селекторы одного правила перечислены через запятую.
const rules = (css: string) =>
    [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((match) => ({ selectors: match[1].split(',').map((part) => part.trim()), body: match[2] }))
// Объявления правила с таким селектором.
const declarations = (css: string, selector: string) => rules(css).find((rule) => rule.selectors.includes(selector))?.body ?? ''
const value = (rule: string, property: string) => rule.match(new RegExp(`(?:^|[;\\s])${property}\\s*:\\s*([^;]+)`))?.[1]?.trim()

describe('Рамка рубашек на столе: закрытые карты, колода, сброс', () => {
    const table = stylesOf('Table.vue')
    const card = stylesOf('Card.vue')
    // Рамку даёт одно общее правило: у закрытых карт, колоды и сброса она одинаковая.
    const framed = rules(table).filter((rule) => rule.selectors.includes('.face-down-card') && rule.selectors.includes('.pile'))
    const frame = framed[0]?.body ?? ''

    it('закрытой карте, колоде и сбросу рамку даёт одно общее правило', () => {
        expect(framed).toHaveLength(1)
    })

    it('рамка той же краски и той же толщины, что у карт, лежащих на столе', () => {
        // у карты рамка — это чёрный фон под отступом вокруг картинки
        const paint = value(declarations(card, '.game-card'), 'background-color')
        const thickness = value(declarations(card, '.table-card:not(.zoomed)'), 'padding')
        expect(paint).toBe('black')
        expect(thickness).toBe('3px')
        expect(value(frame, 'background-color')).toBe(paint)
        expect(value(frame, 'padding')).toBe(thickness)
    })

    it('рамка не заходит на картинку: рубашка обрезается по внутреннему краю рамки', () => {
        expect(value(frame, 'background-clip')).toBe('padding-box')
    })

    it('рубашка, не совпадающая по пропорциям с картой, обрезается по центру, а не с одного края', () => {
        expect(value(frame, 'background-position')).toBe('center')
    })
})
