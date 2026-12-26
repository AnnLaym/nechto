import { afterEach, describe, expect, it } from 'vitest'
import { card, closeScreens, openScreen } from '../kit/screen'

// Тесты меняют язык через хранилище браузера: после каждого теста оно чистое, чтобы падение одного не меняло соседние.
afterEach(() => {
    closeScreens()
    delete localStorage.userLang
})

describe('Журнал игры', () => {
    it('записи действий и карт появляются с именами игроков и их цветом', async () => {
        const screen = await openScreen()
        await screen.state({
            gameLog: [
                { action: 'grab-card', actors: ['p2'] },
                { card: card('ognemet'), actors: ['p1', 'p3'] },
            ],
        })
        const log = screen.wrapper.get('.log').text()
        expect(log).toContain('p2')
        expect(log).toContain('p1')
        expect(log).toContain('сжигает')
        expect(log).toContain('p3')
        const actors = screen.wrapper.findAll('.log .actor')
        // пока партия не началась и цвета игрока нет, имя берёт цвет места, где сидит сейчас: p1 — место 0, p3 — место 2
        expect(actors[1].attributes('style')).toContain('color: var(--slot-color-0);')
        expect(actors[2].attributes('style')).toContain('color: var(--slot-color-2);')
    })

    it('«Динамит»: в журнале сторона броска — налево или направо, без имени цели', async () => {
        const screen = await openScreen()
        await screen.state({
            gameLog: [
                { card: card('dynamite'), actors: ['p1'], side: 'left' },
                { card: card('dynamite'), actors: ['p2'], side: 'right' },
            ],
        })
        const entries = screen.wrapper.findAll('.log .entry')
        // текст записи без карточки: карточка подписана названием карты
        const words = (index: number) => entries[index].text().replace('ДИНАМИТ', '')
        expect(words(0)).toBe('p1кидает налево')
        expect(words(1)).toBe('p2кидает направо')
        // карточка остаётся в записи: по клику открывается описание промокарты
        expect(entries[0].get('.entry-card').exists()).toBe(true)
    })

    it('сторона броска «Динамита» переводится вместе с языком интерфейса', async () => {
        const screen = await openScreen()
        await screen.state({ gameLog: [{ card: card('dynamite'), actors: ['p1'], side: 'left' }] })
        const entry = () => screen.wrapper.get('.log .entry').text()
        expect(entry()).toContain('кидает налево')
        await screen.clickIcon('language')
        expect(entry()).toContain('throws left')
        await screen.clickIcon('language')
        expect(entry()).toContain('кидає ліворуч')
    })

    it('«Паника» в журнале подписана словом «паника»', async () => {
        const screen = await openScreen()
        await screen.state({ gameLog: [{ card: card('uups', { type: 'panika' }), panika: true }] })
        const entry = screen.wrapper.get('.log .panic')
        expect(entry.text()).toContain('паника')
        expect(entry.text()).toContain('УУПС')
    })

    it('смерть от «Заражений» подписана словами, а не ключом словаря', async () => {
        const screen = await openScreen()
        await screen.state({ gameLog: [{ smetKrinj: 'smetKrinj', actors: ['p3'] }] })
        const entry = screen.wrapper.get('.log .entry')
        expect(entry.text()).toContain('p3')
        expect(entry.text()).toContain('умирает от кринжа')
    })

    it('кнопка сворачивает и разворачивает журнал', async () => {
        const screen = await openScreen()
        await screen.state({ gameLog: [{ action: 'grab-card', actors: ['p2'] }] })
        expect(screen.wrapper.find('.log').exists()).toBe(true)
        expect(screen.wrapper.get('.log-toggle').attributes('title')).toBe('Свернуть журнал')
        await screen.wrapper.get('.log-toggle').trigger('click')
        expect(screen.wrapper.find('.log').exists()).toBe(false)
        expect(screen.wrapper.get('.log-toggle').attributes('title')).toBe('Развернуть журнал')
        await screen.wrapper.get('.log-toggle').trigger('click')
        expect(screen.wrapper.find('.log').exists()).toBe(true)
    })

    it('подсказка кнопки журнала переводится вместе с языком интерфейса', async () => {
        const screen = await openScreen()
        await screen.state()
        await screen.clickIcon('language')
        expect(screen.wrapper.get('.log-toggle').attributes('title')).toBe('Collapse log')
        await screen.clickIcon('language')
        expect(screen.wrapper.get('.log-toggle').attributes('title')).toBe('Згорнути журнал')
    })
})

describe('Язык интерфейса', () => {
    it('кнопка переключает ru → en → ua → ru, тексты меняются, выбор запоминается', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 1, currentPlayer: 0 })
        expect(screen.buttons()).toContain('взять карту')
        await screen.clickIcon('language')
        expect(localStorage.userLang).toBe('en')
        expect(screen.buttons()).not.toContain('взять карту')
        await screen.clickIcon('language')
        expect(localStorage.userLang).toBe('ua')
        await screen.clickIcon('language')
        expect(localStorage.userLang).toBe('ru')
        expect(screen.buttons()).toContain('взять карту')
    })

    it('при новом открытии берётся запомненный язык', async () => {
        const screen = await openScreen()
        await screen.state()
        await screen.clickIcon('language')
        screen.close()
        const again = await openScreen()
        await again.state({ phase: 1, currentPlayer: 0 })
        expect(again.buttons()).not.toContain('взять карту')
    })
})
