import { afterEach, describe, expect, it } from 'vitest'
import { card, closeScreens, openScreen } from '../kit/screen'

// Тесты меняют язык через хранилище браузера: после каждого теста оно чистое, чтобы падение одного не меняло соседние.
afterEach(() => {
    closeScreens()
    delete localStorage.userLang
})

describe('Стол: колода и сброс', () => {
    it('показывает остаток колоды и сброса', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 1, deckSize: 12, discardSize: 3 })
        expect(screen.wrapper.get('[title="Колода"]').text()).toBe('12')
        expect(screen.wrapper.get('[title="Сброс"]').text()).toBe('3')
    })

    it('подсказки колоды и сброса следуют за языком интерфейса', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 1, deckSize: 12, discardSize: 3 })
        await screen.clickIcon('language')
        expect(screen.wrapper.get('[title="Deck"]').text()).toBe('12')
        expect(screen.wrapper.get('[title="Discard"]').text()).toBe('3')
        await screen.clickIcon('language')
        expect(screen.wrapper.get('[title="Колода"]').text()).toBe('12')
        expect(screen.wrapper.get('[title="Скидання"]').text()).toBe('3')
    })

    it('«Заражения» и «Нечто» стоят в составе колоды первыми: окно списка вмещает около десяти строк', async () => {
        const screen = await openScreen()
        // Порядок как в составе, который присылает сервер: события, в конце «Заражения» и «Нечто».
        await screen.state({
            phase: 1,
            deckList: [{ ognemet: 2 }, { topor: 1 }, { analiz: 1 }, { podozrenie: 4 }, { zarajenie: 8 }, { nechto: 1 }, { strah: 1 }],
        })
        await screen.wrapper.findAll('.deka')[0].trigger('click')
        expect(screen.wrapper.get('.card-list-popup').findAll('li').map((row) => row.text())).toEqual([
            'Заражение: 8',
            'Нечто: 1',
            'Огнемёт: 2',
            'Топор: 1',
            'Анализ: 1',
            'Подозрение: 4',
            'Страх: 1',
            '18',
        ])
    })

    it('значок «Паника» на колоде, только когда следующая карта — «Паника»', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 1, isNextCardPanika: true })
        expect(screen.wrapper.findAll('.deka')[0].attributes('style')).toContain('panika.png')
        await screen.state({ phase: 1, isNextCardPanika: false })
        expect(screen.wrapper.findAll('.deka')[0].attributes('style')).toContain('cards/cardBack.png')
    })

    it('значок «Паника» на сбросе, только когда последняя карта была «Паникой»', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 1, isPrevCardPanika: true })
        expect(screen.wrapper.findAll('.deka')[1].attributes('style')).toContain('panika.png')
        await screen.state({ phase: 1, isPrevCardPanika: null })
        expect(screen.wrapper.findAll('.deka')[1].attributes('style')).toContain('cards/cardBack.png')
    })

    it('клик по колоде открывает список карт партии и закрывает его', async () => {
        const screen = await openScreen()
        await screen.state({
            phase: 1,
            deckList: [{ ognemet: 2 }, { topor: 1 }],
        })
        expect(screen.wrapper.find('.card-list-popup').exists()).toBe(false)
        await screen.wrapper.findAll('.deka')[0].trigger('click')
        expect(screen.wrapper.get('.card-list-popup').text()).toContain('Огнемёт: 2')
        expect(screen.wrapper.get('.card-list-popup').text()).toContain('Топор: 1')
        expect(screen.wrapper.get('.card-list-popup').text()).toContain('3')
        await screen.wrapper.get('.card-list-popup').trigger('click')
        expect(screen.wrapper.find('.card-list-popup').exists()).toBe(false)
    })

    it('в лобби список карт по клику не открывается', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 0, deckList: [{ ognemet: 2 }] })
        await screen.wrapper.findAll('.deka')[0].trigger('click')
        expect(screen.wrapper.find('.card-list-popup').exists()).toBe(false)
    })

    it('текущая «Паника» лежит на столе с названием', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 2, currentPlayer: 0, currentPanika: card('triChetyre', { type: 'panika' }) })
        expect(screen.wrapper.get('.action .card').text()).toContain('ТРИ, ЧЕТЫРЕ')
    })

    it('на экране есть плашка о бета-версии', async () => {
        const screen = await openScreen()
        await screen.state()
        expect(screen.text).toContain('Бета-версия игры Нечто')
    })
})
