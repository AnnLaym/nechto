import { afterEach, describe, expect, it, vi } from 'vitest'
import { card, closeScreens, openScreen, roomState } from '../kit/screen'

afterEach(() => {
    closeScreens()
    vi.useRealTimers()
})

const myTurn = { teamsLocked: true, phase: 2, currentPlayer: 0 }
const HAND = [card('ognemet', { target: 'sosed' }), card('topor'), card('viski'), card('analiz')]
const PUT = 'положить карту на обмен'

describe('Кнопки хода', () => {
    it('«взять карту» видна текущему игроку в фазе взятия и шлёт grab-card; другим её нет', async () => {
        const me = await openScreen()
        await me.state({ ...myTurn, phase: 1 })
        expect(me.buttons()).toContain('взять карту')
        await me.clickButton('взять карту')
        expect(me.sent('grab-card')).toEqual([[]])
        const other = await openScreen('p2')
        await other.state({ ...myTurn, phase: 1 })
        expect(other.buttons()).not.toContain('взять карту')
    })

    it('в фазе розыгрыша: «скинуть» шлёт drop-card, «сыграть» — play-card с целью и без', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        expect(screen.buttons()).not.toContain('скинуть')
        await screen.clickCard(0)
        expect(screen.buttons()).toEqual(expect.arrayContaining(['сыграть', 'скинуть']))
        await screen.clickButton('скинуть')
        expect(screen.sent('drop-card')).toEqual([[0]])
        await screen.clickCard(1)
        await screen.clickButton('сыграть')
        expect(screen.sent('play-card')).toEqual([[1, null]])
        await screen.clickCard(0)
        const neighbour = screen.seatOf('p2')
        await neighbour.trigger('click')
        await screen.clickButton('сыграть')
        expect(screen.sent('play-card')[1]).toEqual([0, 1])
    })

    it('Нечто не может сыграть или скинуть карту «Нечто»', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ nechto: 0, cards: [card('nechto'), ...HAND] })
        await screen.clickCard(0)
        expect(screen.buttons()).not.toContain('сыграть')
        expect(screen.buttons()).not.toContain('скинуть')
        await screen.clickCard(1)
        expect(screen.buttons()).toContain('скинуть')
    })

    it('заражённый не может скинуть единственную карту «Заражение», человек — может', async () => {
        const infected = await openScreen()
        await infected.state(myTurn)
        await infected.own({ zarajennie: [0], cards: [card('zarajenie', { zNumber: 1 }), ...HAND] })
        await infected.clickCard(0)
        expect(infected.buttons()).not.toContain('скинуть')
        const human = await openScreen()
        await human.state(myTurn)
        await human.own({ cards: [card('zarajenie', { zNumber: 1 }), ...HAND] })
        await human.clickCard(0)
        expect(human.buttons()).toContain('скинуть')
    })

    it('на карантине сыграть карту нельзя, скинуть можно', async () => {
        const screen = await openScreen()
        await screen.state({ ...myTurn, karantin: { 0: 2 } })
        await screen.own({ cards: HAND })
        await screen.clickCard(0)
        expect(screen.buttons()).not.toContain('сыграть')
        expect(screen.buttons()).toContain('скинуть')
    })

    // Сыгранная карта уже ушла из руки, и рука неполная, пока по ней что-то не решится. Сыграть или сбросить другую
    // карту сервер в это время не примет — кнопок быть не должно, какое бы действие ни ждало.
    it.each([
        ['«Упорство» — ходящий выбирает карту из трёх', { action: 'uporstvo', target: null }],
        ['«Виски» — остальные смотрят его руку', { action: 'viski', target: null }],
        ['«Огнемёт» — цель отвечает', { action: 'ognemet', target: 1 }],
        ['«Анализ» — цель подтверждает показ', { action: 'analiz', target: 1 }],
        ['«Подозрение» — цель подтверждает показ', { action: 'podozrenie', target: 1 }],
        ['«Меняемся местами» — цель отвечает', { action: 'menyaemsyaMestami', target: 1 }],
        ['«Смывай удочки» — цель отвечает', { action: 'smativayUdochki', target: 1 }],
        ['«Соблазн» — ходящий предлагает карту', { action: 'soblazn', target: 1 }],
        ['«Некрономикон» — цель отвечает', { action: 'necronomicon', target: 1 }],
        ['«Лавкрафт» — цель смотрит его руку', { action: 'lovecraft', target: 1 }],
        ['«Динамит» — ходящий выбирает путь', { action: 'dynamite', target: 2, dynamiteChoice: { left: 1, right: 3 } }],
    ])('%s: в руке ходящего нет кнопок «сыграть» и «скинуть»', async (_, pending) => {
        const screen = await openScreen()
        await screen.state({ ...myTurn, ...pending })
        await screen.own({ cards: HAND })
        await screen.clickCard(0)
        expect(screen.buttons()).not.toContain('сыграть')
        expect(screen.buttons()).not.toContain('скинуть')
    })

    it('«Упорство»: карта из трёх выбрана, рука снова полная — кнопки руки возвращаются', async () => {
        const screen = await openScreen()
        await screen.state({ ...myTurn, action: 'uporstvo' })
        await screen.own({ cards: HAND, chekCards: [card('strah'), card('mimo'), card('uups')] })
        await screen.clickCard(0)
        expect(screen.buttons()).not.toContain('сыграть')
        expect(screen.buttons()).not.toContain('скинуть')
        // выбор сделан: карта пришла в руку, показ закрыт, ход продолжается
        await screen.state({ ...myTurn, action: null })
        await screen.own({ cards: [...HAND, card('mimo')], chekCards: null })
        await screen.clickCard(4)
        expect(screen.buttons()).toEqual(expect.arrayContaining(['сыграть', 'скинуть']))
        await screen.clickButton('сыграть')
        expect(screen.sent('play-card')).toEqual([[4, null]])
    })
})

describe('Кнопки обмена', () => {
    it('инициатор кладёт карту на обмен, сосед отвечает своей', async () => {
        const me = await openScreen()
        await me.state({ ...myTurn, phase: 3, currentPlayer: 0, target: 1 })
        await me.own({ cards: HAND })
        await me.clickCard(2)
        await me.clickButton(PUT)
        expect(me.sent('vilojit-kartu-na-obmen')).toEqual([[2]])

        const neighbour = await openScreen('p2')
        await neighbour.state({ ...myTurn, phase: 3, currentPlayer: 0, target: 1, isObmenReady: true })
        await neighbour.own({ cards: HAND })
        expect(neighbour.buttons()).toContain(PUT)
        expect(neighbour.buttons()).not.toContain('сыграть')
        await neighbour.clickCard(3)
        await neighbour.clickButton(PUT)
        expect(neighbour.sent('resolve-obmen')).toEqual([[3]])
    })

    it('сосед с защитной картой может сыграть её вместо обмена', async () => {
        const neighbour = await openScreen('p2')
        await neighbour.state({ ...myTurn, phase: 3, currentPlayer: 0, target: 1, isObmenReady: true })
        await neighbour.own({ cards: [card('mimo'), card('strah'), card('netUjSpasibo'), card('viski')] })
        expect(neighbour.buttons()).toContain('сыграть')
        await neighbour.clickCard(0)
        await neighbour.clickButton('сыграть')
        expect(neighbour.sent('resolve-action')).toEqual([[0]])
    })
})

describe('Кнопки-ответы', () => {
    it('цель «Огнемёта»: сыграть «Никакого шашлыка!» или пас', async () => {
        const target = await openScreen('p2')
        await target.state({ ...myTurn, currentPlayer: 0, target: 1, action: 'ognemet' })
        await target.own({ cards: [card('nikakogoShahlika'), ...HAND.slice(1)] })
        await target.clickCard(0)
        await target.clickButton('сыграть')
        expect(target.sent('resolve-action')).toEqual([[0]])
        expect(target.buttons()).toContain('пас')
        await target.clickButton('пас')
        expect(target.sent('resolve-pass-action')).toEqual([[]])
    })

    it('цель пересадки: пас или «Мне и здесь неплохо»', async () => {
        const target = await openScreen('p2')
        await target.state({ ...myTurn, currentPlayer: 0, target: 1, action: 'menyaemsyaMestami' })
        await target.own({ cards: [card('mneIZdesNePloha'), ...HAND.slice(1)] })
        expect(target.buttons()).toContain('сыграть')
        await target.clickCard(0)
        await target.clickButton('сыграть')
        expect(target.sent('resolve-action')).toEqual([[0]])
        await target.clickButton('пас')
        expect(target.sent('resolve-pass-action')).toEqual([[]])
    })

    it('после просмотра чужой руки кнопка «ок» появляется через секунду и закрывает показ', async () => {
        vi.useFakeTimers()
        const screen = await openScreen()
        await screen.state({ ...myTurn, target: 1, action: 'analiz' })
        await screen.own({ cards: HAND, chekCards: [card('mimo'), card('strah')] })
        expect(screen.shownIds()).toEqual(['mimo', 'strah'])
        expect(screen.buttons()).not.toContain('ок')
        vi.advanceTimersByTime(1100)
        await vi.advanceTimersByTimeAsync(0)
        expect(screen.buttons()).toContain('ок')
        await screen.clickButton('ок')
        expect(screen.sent('resolve-pass-action')).toEqual([[]])
    })

    it('если показ закончился раньше секунды, кнопка «ок» не появляется позже', async () => {
        vi.useFakeTimers()
        const screen = await openScreen()
        await screen.state({ ...myTurn, target: 1, action: 'analiz' })
        await screen.own({ cards: HAND, chekCards: [card('mimo'), card('strah')] })
        // через полсекунды показ снят
        vi.advanceTimersByTime(500)
        await screen.own({ cards: HAND, chekCards: null })
        await screen.state({ ...myTurn, target: null, action: null })
        vi.advanceTimersByTime(1100)
        await vi.advanceTimersByTimeAsync(0)
        expect(screen.buttons()).not.toContain('ок')
    })

    // Показ руки всем: p1 сыграл «Виски» или вытянул «Уупс» — его руку видят все, «ок» нажимают остальные живые.
    it('на «Виски» кнопка «ок» у остальных живых, у показавшего её нет: появляется через секунду, шлёт confirm-view и пропадает у нажавшего', async () => {
        vi.useFakeTimers()
        const shown = { ...myTurn, action: 'viski', showAllHand: HAND }
        const me = await openScreen()
        await me.state(shown)
        const other = await openScreen('p2')
        await other.state(shown)
        expect(other.shownIds()).toEqual(['ognemet', 'topor', 'viski', 'analiz'])
        expect(me.shownIds()).toEqual(['ognemet', 'topor', 'viski', 'analiz'])
        expect(me.buttons()).not.toContain('ок')
        expect(other.buttons()).not.toContain('ок')
        vi.advanceTimersByTime(1100)
        await vi.advanceTimersByTimeAsync(0)
        // p1 показывает свою руку: подтверждать ему нечего, он ждёт остальных
        expect(me.buttons()).not.toContain('ок')
        expect(other.buttons()).toContain('ок')

        await other.clickButton('ок')
        expect(other.sent('confirm-view')).toEqual([[]])
        expect(other.sent('resolve-pass-action')).toEqual([])
        // сервер запомнил нажатие: у нажавшего кнопки больше нет
        await other.state({ readyPlayers: { 1: true } })
        await me.state({ readyPlayers: { 1: true } })
        expect(other.buttons()).not.toContain('ок')
        expect(me.buttons()).not.toContain('ок')
        vi.advanceTimersByTime(1100)
        await vi.advanceTimersByTimeAsync(0)
        expect(me.buttons()).not.toContain('ок')

        // показ закрыт — кнопки нет ни у кого
        await other.state({ action: null, showAllHand: null, phase: 3 })
        expect(other.buttons()).not.toContain('ок')
    })

    it('на «Уупс» кнопка «ок» у остальных живых, у показавшего её нет: появляется через секунду, шлёт confirm-view и пропадает у нажавшего', async () => {
        vi.useFakeTimers()
        const shown = { ...myTurn, currentPanika: card('uups', { type: 'panika' }), showAllHand: HAND, readyPlayers: {} }
        const me = await openScreen()
        const other = await openScreen('p2')
        await me.state(shown)
        await other.state(shown)
        expect(other.shownIds()).toEqual(['ognemet', 'topor', 'viski', 'analiz'])
        expect(me.shownIds()).toEqual(['ognemet', 'topor', 'viski', 'analiz'])
        expect(me.buttons()).not.toContain('ок')
        expect(other.buttons()).not.toContain('ок')
        vi.advanceTimersByTime(1100)
        await vi.advanceTimersByTimeAsync(0)
        // p1 показывает свою руку: подтверждать ему нечего, он ждёт остальных
        expect(me.buttons()).not.toContain('ок')
        expect(other.buttons()).toContain('ок')

        await other.clickButton('ок')
        expect(other.sent('confirm-view')).toEqual([[]])
        expect(other.sent('resolve-pass-action')).toEqual([])
        // сервер запомнил нажатие: у нажавшего кнопки больше нет
        await other.state({ readyPlayers: { 1: true } })
        await me.state({ readyPlayers: { 1: true } })
        expect(other.buttons()).not.toContain('ок')
        expect(me.buttons()).not.toContain('ок')
        vi.advanceTimersByTime(1100)
        await vi.advanceTimersByTimeAsync(0)
        expect(me.buttons()).not.toContain('ок')

        // показ закрыт — кнопки нет ни у кого
        await other.state({ currentPanika: null, showAllHand: null, phase: 3 })
        expect(other.buttons()).not.toContain('ок')
    })

    // «Время признаний»: карты показывает не ходящий, а тот, чей круг, — и не всю руку. «Ок» так же у остальных.
    it('на «Времени признаний» после показа кнопка «ок» у остальных живых, у показавшего её нет: шлёт confirm-view и пропадает у нажавшего', async () => {
        vi.useFakeTimers()
        const shown = {
            ...myTurn,
            currentPlayer: 3,
            currentPanika: card('vremyaPriznaniy', { type: 'panika' }),
            vremyaPriznaniySlot: 0,
            waitMoveSlot: 0,
            showAllHand: [card('topor'), card('analiz')],
            readyPlayers: {},
        }
        const me = await openScreen()
        const other = await openScreen('p2')
        const third = await openScreen('p4')
        await me.state(shown)
        await other.state(shown)
        await third.state(shown)
        expect(other.shownIds()).toEqual(['topor', 'analiz'])
        expect(third.shownIds()).toEqual(['topor', 'analiz'])
        // p1 показал свои карты: ни «пас», ни «показать карты» — показ закрывают остальные
        expect(me.buttons()).not.toContain('пас')
        expect(me.buttons()).not.toContain('показать карты')
        expect(me.buttons()).not.toContain('ок')
        expect(other.buttons()).not.toContain('ок')
        vi.advanceTimersByTime(1100)
        await vi.advanceTimersByTimeAsync(0)
        // подтверждать показавшему нечего, он ждёт остальных
        expect(me.buttons()).not.toContain('ок')
        expect(other.buttons()).toContain('ок')
        expect(third.buttons()).toContain('ок')

        await other.clickButton('ок')
        expect(other.sent('confirm-view')).toEqual([[]])
        expect(other.sent('resolve-pass-action')).toEqual([])
        // сервер запомнил нажатие: у нажавшего кнопки больше нет, у второго смотрящего — ещё есть
        const seen = { readyPlayers: { 1: true } }
        await me.state(seen)
        await other.state(seen)
        await third.state(seen)
        expect(other.buttons()).not.toContain('ок')
        expect(third.buttons()).toContain('ок')
        vi.advanceTimersByTime(1100)
        await vi.advanceTimersByTimeAsync(0)
        expect(me.buttons()).not.toContain('ок')

        // последний смотрящий закрыл показ: круг перешёл к p2 — теперь карты выбирает он, у p1 кнопок нет
        const next = { readyPlayers: {}, showAllHand: null, vremyaPriznaniySlot: 1, waitMoveSlot: 1 }
        await me.state(next)
        await other.state(next)
        expect(me.buttons()).not.toContain('ок')
        expect(other.buttons()).not.toContain('ок')
        expect(other.buttons()).toEqual(expect.arrayContaining(['пас', 'показать карты']))
    })

    it('на «Виски» кнопки «ок» нет у выбывшего и у зрителя', async () => {
        vi.useFakeTimers()
        const shown = { ...myTurn, action: 'viski', showAllHand: HAND, readyPlayers: {}, umerSlots: [1] }
        const dead = await openScreen('p2')
        await dead.state(shown)
        const watcher = await openScreen('p5')
        await watcher.state(shown)
        vi.advanceTimersByTime(1100)
        await vi.advanceTimersByTimeAsync(0)
        expect(dead.buttons()).not.toContain('ок')
        expect(watcher.buttons()).not.toContain('ок')
    })

    it('страница открыта во время показа «Виски»: после первого сообщения от сервера кнопка «ок» появляется у того, кто смотрит руку', async () => {
        vi.useFakeTimers()
        const shown = { ...myTurn, action: 'viski', showAllHand: HAND }
        // состояние комнаты приходит вместе со страницей, а своё место за столом игрок узнаёт из первого сообщения
        ;(window as any).gameState = roomState(shown)
        try {
            const viewer = await openScreen('p2')
            await viewer.state(shown)
            vi.advanceTimersByTime(1100)
            await vi.advanceTimersByTimeAsync(0)
            expect(viewer.buttons()).toContain('ок')

            // а показавшему она и на открытой заново странице не нужна
            const shownBy = await openScreen()
            await shownBy.state(shown)
            vi.advanceTimersByTime(1100)
            await vi.advanceTimersByTimeAsync(0)
            expect(shownBy.buttons()).not.toContain('ок')
        } finally {
            delete (window as any).gameState
        }
    })

    it('«Упорство»: выбор одной из трёх карт', async () => {
        const screen = await openScreen()
        await screen.state({ ...myTurn, action: 'uporstvo' })
        await screen.own({ cards: HAND, chekCards: [card('strah'), card('mimo'), card('uups')] })
        const shown = screen.wrapper.findAll('.shown-cards .selectable')
        expect(shown).toHaveLength(3)
        await shown[1].trigger('click')
        expect(screen.sent('resolve-action')).toEqual([[1]])
    })

    it('«Соблазн»: инициатор выбирает карту, цель отвечает', async () => {
        const me = await openScreen()
        await me.state({ ...myTurn, currentPlayer: 0, target: 2, action: 'soblazn' })
        await me.own({ cards: HAND })
        await me.clickCard(1)
        await me.clickButton(PUT)
        expect(me.sent('resolve-action')).toEqual([[1]])

        const target = await openScreen('p3')
        await target.state({ ...myTurn, currentPlayer: 0, target: 2, action: 'soblazn', isObmenReady: true })
        await target.own({ cards: HAND })
        await target.clickCard(2)
        await target.clickButton(PUT)
        expect(target.sent('resolve-soblazn')).toEqual([[2]])
    })
})

describe('«Динамит»: выбор стороны', () => {
    // Цель — второй и слева, и справа: инициатор решает, через кого из соседов полетит бросок.
    const choosing = { ...myTurn, target: 2, action: 'dynamite', dynamiteChoice: { left: 1, right: 3 } }

    it('инициатору две кнопки — кинуть по часовой и против часовой; каждая шлёт своего соседа, пока выбор не открыт — кнопок нет', async () => {
        const me = await openScreen()
        await me.state({ ...choosing, dynamiteChoice: null })
        expect(me.buttons()).not.toContain('кинуть по часовой')
        await me.state(choosing)
        await me.clickButton('кинуть по часовой')
        await me.clickButton('кинуть против часовой')
        expect(me.sent('throw-dynamite')).toEqual([[1], [3]])
    })

    it('кнопки выбора видны только инициатору', async () => {
        const other = await openScreen('p2')
        await other.state(choosing)
        expect(other.buttons()).not.toContain('кинуть по часовой')
        expect(other.buttons()).not.toContain('кинуть против часовой')
    })

    it('цель ждёт, пока идёт выбор: кнопки «пас» у неё нет, после выбора она появляется', async () => {
        const target = await openScreen('p3')
        await target.state(choosing)
        expect(target.buttons()).not.toContain('пас')
        await target.state({ dynamiteChoice: null })
        await target.clickButton('пас')
        expect(target.sent('resolve-pass-action')).toEqual([[]])
    })
})

describe('Кнопки «Паники»', () => {
    const panic = (id: string, overrides: object = {}) => ({ ...myTurn, currentPanika: card(id, { type: 'panika' }), ...overrides })

    it('«Паника» с целью и картой: выбрать место и карту, сыграть', async () => {
        const screen = await openScreen()
        await screen.state(panic('ubiraysyaProch'))
        await screen.own({ cards: HAND })
        await screen.clickCard(1)
        const seat = screen.seatOf('p3')
        await seat.trigger('click')
        expect(seat.classes()).toContain('selected')
        await screen.clickButton('сыграть панику')
        expect(screen.sent('panic-action')).toEqual([[2, 1, null, null, null]])
    })

    it('«Раз, два»: подсвечиваются только третьи игроки', async () => {
        const screen = await openScreen()
        await screen.state(panic('razDva', { normThirdPlayers: [1, 3] }))
        await screen.own({ cards: HAND })
        await screen.clickCard(1)
        const classes = (name: string) => screen.seatClasses(name)
        expect(classes('p2')).toContain('third-player')
        expect(classes('p4')).toContain('third-player')
        expect(classes('p3')).not.toContain('third-player')
    })

    it('«Забывчивость»: выбираются три карты', async () => {
        const screen = await openScreen()
        await screen.state(panic('zabivchivost'))
        await screen.own({ cards: HAND })
        await screen.clickCard(0)
        await screen.clickCard(2)
        await screen.clickCard(3)
        expect(screen.wrapper.findAll('.hand .game-card.picked')).toHaveLength(3)
        await screen.clickButton('сыграть панику')
        expect(screen.sent('panic-action')).toEqual([[null, null, 0, 2, 3]])
    })

    it('«Время признаний»: пас или показать карты', async () => {
        const screen = await openScreen()
        await screen.state(panic('vremyaPriznaniy', { vremyaPriznaniySlot: 0 }))
        await screen.own({ cards: HAND })
        expect(screen.buttons()).toEqual(expect.arrayContaining(['пас', 'показать карты']))
        await screen.clickButton('пас')
        expect(screen.sent('resolve-pass-action')).toEqual([[]])
        await screen.clickCard(0)
        await screen.clickCard(3)
        await screen.clickButton('показать карты')
        expect(screen.sent('panic-action')).toEqual([[null, 0, 3, null, null]])
    })

    it('«Цепная реакция»: каждый выбирает одну карту', async () => {
        const screen = await openScreen()
        await screen.state(panic('tsepnayaReaksia'))
        await screen.own({ cards: HAND })
        await screen.clickCard(2)
        await screen.clickButton('сыграть панику')
        expect(screen.sent('panic-action')).toEqual([[null, 2, null, null, null]])
    })
})

describe('Выбор карты и цели сбрасывается', () => {
    it('карта сбрасывается при переходе к обмену и при смене хода, цель — при смене цели', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        await screen.clickCard(0)
        const seat = screen.seatOf('p2')
        await seat.trigger('click')
        expect(seat.classes()).toContain('selected')
        await screen.state({ phase: 3, target: 1 })
        expect(screen.wrapper.findAll('.hand .game-card.picked')).toHaveLength(0)
        await screen.state({ phase: 2, action: null, currentPlayer: 1, target: null })
        expect(seat.classes()).not.toContain('selected')
    })
})
