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
// Правила стиля: список селекторов и объявления. Селекторы одного правила перечислены через запятую. Правила из медиа-блоков
// читаются как обычные: условие блока к селектору первого правила внутри не приклеивается.
const rules = (css: string) => {
    const found: { selectors: string[]; body: string }[] = []
    const walk = (text: string) => {
        for (let at = 0; at < text.length; ) {
            const open = text.indexOf('{', at)
            if (open < 0) break
            const head = text.slice(at, open).trim()
            let depth = 1
            let close = open + 1
            for (; depth > 0 && close < text.length; close += 1) {
                if (text[close] === '{') depth += 1
                if (text[close] === '}') depth -= 1
            }
            if (head.startsWith('@media')) walk(text.slice(open + 1, close - 1))
            else found.push({ selectors: head.split(',').map((part) => part.trim()), body: text.slice(open + 1, close - 1) })
            at = close
        }
    }
    walk(css)
    return found
}
// Объявления правила, где этот селектор — единственный: общее правило нескольких селекторов несёт только общее.
const declarations = (css: string, selector: string) => rules(css).find((rule) => rule.selectors.length === 1 && rule.selectors[0] === selector)?.body ?? ''
// Объявления последнего из таких правил: общее правило — первое, за ним правило для телефона.
const phone = (css: string, selector: string) => rules(css).filter((rule) => rule.selectors.length === 1 && rule.selectors[0] === selector).at(-1)?.body ?? ''
const value = (rule: string, property: string) => rule.match(new RegExp(`(?:^|[;\\s])${property}\\s*:\\s*([^;]+)`))?.[1]?.trim()
// Светлота краски: доля яркости от белой (0 — чёрная, 1 — белая). Краска не цветом — чёрная.
const lightness = (color: string) => {
    const [red, green, blue] = color.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i)?.slice(1).map((hex) => parseInt(hex, 16)) ?? [0, 0, 0]
    return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255
}

describe('Рамка рубашек на столе: закрытые карты, колода, сброс', () => {
    const table = stylesOf('Table.vue')
    const card = stylesOf('Card.vue')
    // Вид рамки и обрезку рубашки даёт одно общее правило. Толщину и краску каждое берёт из своего правила: закрытая карта —
    // как карты на столе, колода и сброс — тонкая и тёмно-серая.
    const shared = rules(table).filter((rule) => rule.selectors.includes('.face-down-card') && rule.selectors.includes('.pile'))
    const frame = shared[0]?.body ?? ''
    const faceDown = declarations(table, '.face-down-card')
    const pile = declarations(table, '.pile')

    it('закрытой карте, колоде и сбросу рамку даёт одно общее правило', () => {
        expect(shared).toHaveLength(1)
    })

    it('рамка сплошная: закрытая карта — той же толщины, что у карт на столе, колода и сброс — тонкая, в пиксель', () => {
        // у карты рамка — это фон под отступом вокруг картинки
        const thickness = value(declarations(card, '.table-card:not(.zoomed)'), 'padding')
        expect(thickness).toBe('3px')
        expect(value(frame, 'border-style')).toBe('solid')
        expect(value(faceDown, 'border-width')).toBe(thickness)
        expect(value(pile, 'border-width')).toBe('1px')
    })

    it('рамка — бордер, а не цвет под отступом: цвет срезался бы вместе с рубашкой', () => {
        // Рубашка — фон самого элемента, и обрезка фона по внутреннему краю рамки обрезает заодно и цвет фона.
        // Так уже было: цвет рамки стоял в правилах, на экране рамки не было.
        expect([frame, faceDown, pile].map((rule) => value(rule, 'background-color'))).toEqual([undefined, undefined, undefined])
    })

    it('рамка не заходит на картинку: рубашка обрезается по внутреннему краю рамки', () => {
        expect(value(frame, 'background-clip')).toBe('padding-box')
    })

    it('рубашка, не совпадающая по пропорциям с местом, обрезается по центру, а не с одного края', () => {
        expect(value(frame, 'background-position')).toBe('center')
    })

    it('закрытая карта — в чёрной рамке, как карты на столе', () => {
        // у карты рамка — это фон под отступом вокруг картинки
        const paint = value(declarations(card, '.game-card'), 'background-color')
        expect(paint).toBe('black')
        expect(value(faceDown, 'border-color')).toBe(paint)
    })

    it('колода и сброс — в тёмно-серой рамке: темнее трети, но светлее тёмного стола', () => {
        // тёмно-серой считается светлота от 0.15 до 0.3: темнее рамка сольётся со столом (#1e1e1e — 0.12), светлее — заметная
        const paint = lightness(value(pile, 'border-color'))
        expect(paint).toBeGreaterThan(0.15)
        expect(paint).toBeLessThan(0.3)
    })

    it('на телефоне закрытые карты меньше и равны картам на столе: рамка той же толщины, размер тот же', () => {
        // у карты рамка — это фон под отступом вокруг картинки
        const faceDownOnPhone = phone(table, '.face-down-card')
        const tableCardOnPhone = phone(card, '.table-card:not(.zoomed)')
        expect(faceDownOnPhone).not.toBe(faceDown)
        expect(value(faceDownOnPhone, 'width')).toBe(value(tableCardOnPhone, 'width'))
        expect(value(faceDownOnPhone, 'height')).toBe(value(tableCardOnPhone, 'height'))
        expect(value(faceDownOnPhone, 'border-width')).toBe(value(tableCardOnPhone, 'padding'))
    })

    it('на самом узком столе четыре закрытые карты помещаются в ряд: стол не растёт под них вторым рядом', () => {
        // длина в пикселях из объявления; другого вида длины здесь нет
        const pixels = (rule: string, property: string) => Number(value(rule, property)?.replace('px', ''))
        // место для ряда карт — ширина стола без его полей
        const room = pixels(phone(table, '.table'), 'width') - 2 * pixels(declarations(table, '.table'), 'padding')
        const faceDown = phone(table, '.face-down-card')
        const row = 4 * (pixels(faceDown, 'width') + 2 * pixels(faceDown, 'margin')) + 3 * pixels(phone(table, '.shown-row'), 'gap')
        expect(row).toBeLessThanOrEqual(room)
    })
})
