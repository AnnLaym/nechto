import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'vue/compiler-sfc'

// Исходники игры: в экранных тестах стили не собираются, правило ищется в тексте стиля компонента.
const CARD = join(__dirname, '..', '..', '..', 'src', 'components', 'Card.vue')

describe('Картинка карты', () => {
    it('не совпадающая по пропорциям с картой, обрезается по центру — с двух сторон поровну, а не с одного края', () => {
        const css = parse(readFileSync(CARD, 'utf8')).descriptor.styles.map((style) => style.content).join('\n')
        // правило, которым картинка заполняет карту целиком
        const covering = [...css.matchAll(/([^{}]+)\{([^}]*background-size:\s*cover[^}]*)\}/g)]
        expect(covering.length).toBeGreaterThan(0)
        for (const [, selector, declarations] of covering) {
            expect(declarations, selector).toMatch(/background-position:\s*(center|50%(\s+50%)?)/)
        }
    })
})
