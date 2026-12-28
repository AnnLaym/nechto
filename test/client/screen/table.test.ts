import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'vue/compiler-sfc'
import { afterEach, describe, expect, it } from 'vitest'
import { card, closeScreens, openScreen, Screen } from '../kit/screen'

const IMG = join(__dirname, '..', '..', '..', 'public', 'img')
// Размер картинки из заголовка PNG.
const size = (file: string) => {
    const header = readFileSync(join(IMG, file))
    return [header.readUInt32BE(16), header.readUInt32BE(20)]
}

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

    it('числу из трёх цифр — мелкий кегль: крупное заходит на рамку колоды', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 1, deckSize: 99, discardSize: 100 })
        expect(screen.wrapper.get('[title="Колода"]').classes()).not.toContain('long')
        expect(screen.wrapper.get('[title="Сброс"]').classes()).toContain('long')
        await screen.state({ phase: 1, deckSize: 111 })
        expect(screen.wrapper.get('[title="Колода"]').classes()).toContain('long')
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
        await screen.wrapper.findAll('.pile')[0].trigger('click')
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
        expect(screen.wrapper.findAll('.pile')[0].attributes('style')).toContain('panika.png')
        await screen.state({ phase: 1, isNextCardPanika: false })
        expect(screen.wrapper.findAll('.pile')[0].attributes('style')).toContain('cards/cardBack.png')
    })

    it('значок «Паника» на сбросе, только когда последняя карта была «Паникой»', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 1, isPrevCardPanika: true })
        expect(screen.wrapper.findAll('.pile')[1].attributes('style')).toContain('panika.png')
        await screen.state({ phase: 1, isPrevCardPanika: null })
        expect(screen.wrapper.findAll('.pile')[1].attributes('style')).toContain('cards/cardBack.png')
    })

    it('клик по колоде открывает список карт партии и закрывает его', async () => {
        const screen = await openScreen()
        await screen.state({
            phase: 1,
            deckList: [{ ognemet: 2 }, { topor: 1 }],
        })
        expect(screen.wrapper.find('.card-list-popup').exists()).toBe(false)
        await screen.wrapper.findAll('.pile')[0].trigger('click')
        expect(screen.wrapper.get('.card-list-popup').text()).toContain('Огнемёт: 2')
        expect(screen.wrapper.get('.card-list-popup').text()).toContain('Топор: 1')
        expect(screen.wrapper.get('.card-list-popup').text()).toContain('3')
        await screen.wrapper.get('.card-list-popup').trigger('click')
        expect(screen.wrapper.find('.card-list-popup').exists()).toBe(false)
    })

    it('в лобби список карт по клику не открывается', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 0, deckList: [{ ognemet: 2 }] })
        await screen.wrapper.findAll('.pile')[0].trigger('click')
        expect(screen.wrapper.find('.card-list-popup').exists()).toBe(false)
    })

    it('текущая «Паника» лежит на столе с названием', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 2, currentPlayer: 0, currentPanika: card('triChetyre', { type: 'panika' }) })
        expect(screen.wrapper.get('.panic-card .game-card').text()).toContain('ТРИ, ЧЕТЫРЕ')
    })

    it('на экране есть плашка о бета-версии', async () => {
        const screen = await openScreen()
        await screen.state()
        expect(screen.text).toContain('Бета-версия игры Нечто')
    })
})

describe('Стол: стрелка направления хода', () => {
    // Картинки стола приходят двумя переменными стиля: общая картинка и наконечники стрелки поверх неё.
    const style = async (screen: Screen, invertDirection: boolean) => {
        await screen.state({ phase: 1, invertDirection })
        return screen.wrapper.get('.table').attributes('style') ?? ''
    }

    it('при смене направления хода меняются только наконечники стрелки', async () => {
        const screen = await openScreen()
        const clockwise = await style(screen, false)
        expect(clockwise).toContain('--table-picture: url(/nechto/img/table.png)')
        expect(clockwise).toContain('--table-arrows: url(/nechto/img/tableArrowsClockwise.png)')
        const counterclockwise = await style(screen, true)
        expect(counterclockwise).toContain('--table-picture: url(/nechto/img/table.png)')
        expect(counterclockwise).toContain('--table-arrows: url(/nechto/img/tableArrowsCounterclockwise.png)')
    })

    it('картинки стола и наконечников одного размера: наконечники ложатся на стрелку точно', () => {
        expect(size('table.png')).toEqual([946, 500])
        expect(size('tableArrowsClockwise.png')).toEqual([946, 500])
        expect(size('tableArrowsCounterclockwise.png')).toEqual([946, 500])
    })

    // Стили компонента в экранных тестах не собираются: объявления читаются из текста его стиля.
    const rules = parse(readFileSync(join(__dirname, '..', '..', '..', 'src', 'components', 'Table.vue'), 'utf8'))
        .descriptor.styles.map((style) => style.content)
        .join('\n')
        .replace(/\/\*[\s\S]*?\*\//g, '')
    const declarations = (selector: string) =>
        [...rules.matchAll(/([^{}]+)\{([^}]*)\}/g)]
            .filter((match) => match[1].split(',').some((part) => part.trim() === selector))
            .flatMap((match) => match[2].split(';'))
            .map((line) => line.trim())
            .filter(Boolean)

    it('стол и наконечники рисуются слоями под содержимым стола: карты и кнопки поверх них', () => {
        const layer = [
            "content: ''",
            'position: absolute',
            'inset: 0',
            'z-index: -1',
            'background-size: cover',
            'background-repeat: no-repeat',
            'border-radius: inherit',
        ]
        expect(declarations('.table')).toContain('position: relative')
        expect(declarations('.table::before')).toEqual([...layer, 'background-image: var(--table-picture)'])
        expect(declarations('.table::after')).toEqual([...layer, 'background-image: var(--table-arrows)'])
    })
})

describe('Стол: закрытые карты', () => {
    // Карты рубашкой вверх видны тому, кто не играет действие и не цель: сколько их лежит на столе.
    const closed = [
        ['«Подозрение»', { action: 'podozrenie', target: 1 }, 1],
        ['«Страх»', { action: 'strah', target: 1 }, 1],
        ['«Упорство»', { action: 'uporstvo', target: null }, 3],
        ['«Анализ»', { action: 'analiz', target: 1 }, 4],
        ['«Лавкрафт»', { action: 'lovecraft', target: 1 }, 4],
        ['«Только между нами»', { action: null, currentPanika: { type: 'panika', id: 'tolkoMejduNami' }, target: 1 }, 4],
    ]

    it.each(closed)('на %s постороннему игроку они нарисованы рубашкой', async (_, action, count) => {
        const screen = await openScreen('p3')
        await screen.state({ phase: 2, currentPlayer: 0, ...action })
        expect(screen.closedCardPictures()).toEqual(Array(count).fill('cardBack'))
    })

    it.each([
        ['тот, кто играет «Подозрение»', 'p1', { action: 'podozrenie', target: 1 }],
        ['цель «Страха»', 'p2', { action: 'strah', target: 1 }],
    ])('тому, кто карты видит открытыми (%s), закрытые не показываются', async (_, user, action) => {
        const screen = await openScreen(user)
        await screen.state({ phase: 2, currentPlayer: 0, ...action })
        expect(screen.closedCardPictures()).toEqual([])
    })

    it('без действия на столе нет закрытых карт', async () => {
        const screen = await openScreen('p3')
        await screen.state({ phase: 2, currentPlayer: 0 })
        expect(screen.closedCardPictures()).toEqual([])
    })

    it('вставший из-за стола не видит карты, показанные лично ему: на столе остаются только рубашки', async () => {
        // «Только между нами»: p1 показал руку p2. Встав из-за стола, p2 получает от сервера пустое личное состояние.
        const shown = { phase: 2, currentPlayer: 0, currentPanika: { type: 'panika', id: 'tolkoMejduNami' }, target: 1 }
        const screen = await openScreen('p2')
        await screen.state(shown)
        await screen.own({ cards: [card('analiz')], chekCards: [card('topor'), card('viski')] })
        expect(screen.shownIds()).toEqual(['topor', 'viski'])
        expect(screen.closedCardPictures()).toEqual([])
        await screen.state({ ...shown, playerSlots: ['p1', null, 'p3', 'p4', ...Array(8).fill(null)], spectators: ['p2'] })
        await screen.own({ cards: null, chekCards: null, receivedCard: null })
        expect(screen.shownIds()).toEqual([])
        expect(screen.handIds()).toEqual([])
        expect(screen.closedCardPictures()).toEqual(Array(4).fill('cardBack'))
    })
})
