import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { card, closeScreens, openScreen, roomState } from '../kit/screen'

afterEach(() => {
    closeScreens()
    vi.useRealTimers()
})

const myTurn = { teamsLocked: true, phase: 2, currentPlayer: 0 }
const HAND = [card('ognemet'), card('topor'), card('zarajenie', { zNumber: 3 }), card('uups', { type: 'panika' })]

describe('Рука игрока', () => {
    it('в руке свои карты, у каждой своя картинка и название', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        expect(screen.handIds()).toEqual(['ognemet', 'topor', 'z3', 'panika'])
        expect(screen.wrapper.findAll('.hand .game-card .name').map((name) => name.text())).toEqual(['ОГНЕМЁТ', 'ТОПОР', 'ЗАРАЖЕНИЕ', 'УУПС'])
    })

    it('картинка «Заражения» — файл z<номер>.png с номером, который поставил сервер: номер может быть любым (z999)', async () => {
        const screen = await openScreen()
        await screen.state({ ...myTurn, infectionPictures: [0, 999] })
        await screen.own({ cards: [card('zarajenie', { zNumber: 999 })] })
        expect(screen.handIds()).toEqual(['z999'])
    })

    it('партия, сохранённая с номером картинки, которой в папке больше нет, показывает запасную картинку из списка сервера', async () => {
        const screen = await openScreen()
        await screen.state({ ...myTurn, infectionPictures: [0, 1, 2, 3, 4, 5, 6, 7] })
        // до сокращения набора картинок номера были до 18: таких файлов больше нет; запасная для каждого номера своя
        await screen.own({ cards: [card('zarajenie', { zNumber: 15 }), card('zarajenie', { zNumber: 8 }), card('zarajenie', { zNumber: 7 })] })
        expect(screen.handIds()).toEqual(['z7', 'z0', 'z7'])
    })

    it('карты, показанные на столе, в руку не попадают', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND.slice(0, 2), chekCards: [card('analiz'), card('viski')] })
        expect(screen.handIds()).toEqual(['ognemet', 'topor'])
        expect(screen.shownIds()).toEqual(['analiz', 'viski'])
    })

    it('клик выделяет карту и показывает её описание, повторный клик снимает выделение', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        await screen.clickCard(1)
        expect(screen.wrapper.findAll('.hand .game-card')[1].classes()).toContain('picked')
        expect(screen.wrapper.findAll('.hand .game-card')[1].find('.description').exists()).toBe(true)
        await screen.clickCard(1)
        expect(screen.wrapper.findAll('.hand .game-card')[1].classes()).not.toContain('picked')
    })

    it('долгое нажатие приближает карту, отпускание возвращает', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        const picture = screen.wrapper.findAll('.hand .game-card')[0]
        await picture.trigger('mousedown')
        await new Promise((resolve) => setTimeout(resolve, 150))
        expect(picture.classes()).not.toContain('zoomed')
        await new Promise((resolve) => setTimeout(resolve, 200))
        expect(picture.classes()).toContain('zoomed')
        window.dispatchEvent(new Event('mouseup'))
        await nextTick()
        expect(picture.classes()).not.toContain('zoomed')
    })

    it('у выбывшего карты не показываются', async () => {
        const screen = await openScreen()
        await screen.state({ ...myTurn, umerSlots: [0] })
        await screen.own({ cards: HAND })
        expect(screen.wrapper.findAll('.hand .game-card')).toHaveLength(0)
    })

    it('выделение сбрасывается, когда пришла новая рука или началась фаза взятия', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        await screen.clickCard(1)
        await screen.own({ cards: [...HAND] })
        expect(screen.wrapper.findAll('.hand .game-card.picked')).toHaveLength(0)
        await screen.clickCard(2)
        await screen.state({ phase: 1 })
        expect(screen.wrapper.findAll('.hand .game-card.picked')).toHaveLength(0)
    })

    it('карту нельзя выбрать, когда не твой ход', async () => {
        const screen = await openScreen('p2')
        await screen.state({ ...myTurn, currentPlayer: 0 })
        await screen.own({ cards: HAND })
        await screen.clickCard(1)
        expect(screen.wrapper.findAll('.hand .game-card.picked')).toHaveLength(0)
    })
})

describe('Карта, полученная в обмене', () => {
    // p1 обменялся с соседом: «Топор» ушёл, пришёл «Анализ». Сервер отмечает полученную карту — место в руке и номер обмена.
    const exchange = { teamsLocked: true, phase: 3, currentPlayer: 0, target: 1 }
    const RECEIVED = { index: 1, exchange: 1 }
    const AFTER = [card('ognemet'), card('analiz'), card('zarajenie', { zNumber: 3 }), card('uups', { type: 'panika' })]
    // Экран игрока, которому обмен только что пришёл: до обмена рука была своя, после — с полученной картой.
    async function exchanged(user = 'p1', room: object = exchange) {
        const screen = await openScreen(user)
        await screen.state(room)
        await screen.own({ cards: HAND })
        await screen.own({ cards: AFTER, receivedCard: RECEIVED })
        return screen
    }

    it('после обмена полученная карта торчит как нажатая: выделена и с описанием', async () => {
        const screen = await exchanged()
        expect(screen.raisedCards()).toEqual([1])
        expect(screen.wrapper.findAll('.hand .game-card')[1].find('.description').exists()).toBe(true)
    })

    it('подсветка — не выбор: кнопок хода нет и цели не подсвечены, пока карту не выберут кликом', async () => {
        const screen = await openScreen()
        await screen.state({ ...exchange, phase: 2, target: null, normSosed: [1, 3] })
        const hand = [card('analiz'), card('ognemet', { target: 'sosed' }), card('zarajenie', { zNumber: 3 }), card('uups', { type: 'panika' }), card('viski')]
        await screen.own({ cards: hand })
        // «Цепная реакция» только что прошла по всем: у p1 пришедшая карта торчит, а ход — его
        await screen.own({ cards: hand, receivedCard: RECEIVED })
        expect(screen.raisedCards()).toEqual([1])
        expect(screen.buttons()).not.toContain('сыграть')
        expect(screen.buttons()).not.toContain('скинуть')
        for (const name of ['p2', 'p4']) expect(screen.seatClasses(name), name).not.toContain('neighbour')

        // первый клик снимает подсветку, второй выбирает карту — как любую другую
        await screen.clickCard(1)
        expect(screen.raisedCards()).toEqual([])
        await screen.clickCard(1)
        expect(screen.raisedCards()).toEqual([1])
        expect(screen.buttons()).toEqual(expect.arrayContaining(['сыграть', 'скинуть']))
        for (const name of ['p2', 'p4']) expect(screen.seatClasses(name), name).toContain('neighbour')
    })

    it('клик по торчащей карте только снимает подсветку и ничего не шлёт серверу — в свой ход и в чужой', async () => {
        const mine = await exchanged()
        const sent = mine.sent().length
        await mine.clickCard(1)
        expect(mine.raisedCards()).toEqual([])
        expect(mine.sent()).toHaveLength(sent)

        const other = await exchanged('p2', { ...exchange, currentPlayer: 3, target: 2 })
        await other.clickCard(1)
        expect(other.raisedCards()).toEqual([])
        expect(other.sent()).toEqual([])
        // остальные карты вне своего хода по-прежнему не выбираются
        await other.clickCard(2)
        expect(other.raisedCards()).toEqual([])
    })

    it('свой выбор другой карты снимает подсветку: торчит только выбранная', async () => {
        const screen = await exchanged()
        await screen.clickCard(2)
        expect(screen.raisedCards()).toEqual([2])
        await screen.clickButton('положить карту на обмен')
        expect(screen.sent('vilojit-kartu-na-obmen')).toEqual([[2]])
    })

    it('подсветка держится, пока рука та же: та же рука новым сообщением — держится, другая рука — снимается', async () => {
        const screen = await exchanged()
        await screen.own({ cards: [...AFTER], receivedCard: RECEIVED })
        expect(screen.raisedCards()).toEqual([1])
        // в свой ход игрок взял из колоды пятую карту
        await screen.own({ cards: [...AFTER, card('viski')], receivedCard: RECEIVED })
        expect(screen.raisedCards()).toEqual([])
    })

    it('два «Заражения» с разными картинками — разные карты: подмена снимает подсветку', async () => {
        const screen = await openScreen()
        await screen.state(exchange)
        const hand = (zNumber: number) => [card('ognemet'), card('analiz'), card('zarajenie', { zNumber }), card('uups', { type: 'panika' })]
        await screen.own({ cards: hand(3) })
        await screen.own({ cards: hand(5), receivedCard: { index: 2, exchange: 1 } })
        expect(screen.raisedCards()).toEqual([2])
        await screen.own({ cards: hand(3), receivedCard: { index: 2, exchange: 1 } })
        expect(screen.raisedCards()).toEqual([])
    })

    it('подсветка гаснет, когда сервер снял отметку, — даже если рука та же', async () => {
        // так бывает при пересадке (отметка уехала вместе с другим игроком) и с началом нового обмена
        // с игроком: пока обмен идёт, сервер отметку не шлёт — карту для обмена выбирают заново
        const screen = await exchanged()
        await screen.own({ cards: [...AFTER], receivedCard: null })
        expect(screen.raisedCards()).toEqual([])
    })

    it('снятая кликом подсветка не возвращается тем же состоянием — карту выделяет только новый обмен', async () => {
        const screen = await exchanged()
        await screen.clickCard(1)
        await screen.own({ cards: [...AFTER], receivedCard: RECEIVED })
        expect(screen.raisedCards()).toEqual([])
        // новый обмен: другая карта легла на то же место
        await screen.own({ cards: [card('ognemet'), card('viski'), card('zarajenie', { zNumber: 3 }), card('uups', { type: 'panika' })], receivedCard: { index: 1, exchange: 2 } })
        expect(screen.raisedCards()).toEqual([1])
        // следующий обмен — на другое место: подсветка переходит на новую карту
        await screen.own({ cards: [card('ognemet'), card('viski'), card('viski'), card('topor')], receivedCard: { index: 3, exchange: 3 } })
        expect(screen.raisedCards()).toEqual([3])
    })

    it('страница, открытая со старой отметкой, карту не выделяет: подсвечивает только новый обмен', async () => {
        // состояние комнаты приходит вместе со страницей
        ;(window as any).gameState = roomState(exchange)
        try {
            const screen = await openScreen()
            await screen.state(exchange)
            await screen.own({ cards: AFTER, receivedCard: RECEIVED })
            expect(screen.raisedCards()).toEqual([])
            await screen.own({ cards: AFTER, receivedCard: { index: 1, exchange: 2 } })
            expect(screen.raisedCards()).toEqual([1])
        } finally {
            delete (window as any).gameState
        }
    })

    it('свой выбор в «Панике» снимает подсветку: торчат только выбранные карты', async () => {
        // «Время признаний»: ход не у p1, но карты для показа выбирает он
        const confession = { ...exchange, phase: 2, currentPlayer: 3, target: null, currentPanika: card('vremyaPriznaniy', { type: 'panika' }), vremyaPriznaniySlot: 0 }
        const screen = await exchanged('p1', confession)
        await screen.clickCard(2)
        expect(screen.raisedCards()).toEqual([2])
    })
})
