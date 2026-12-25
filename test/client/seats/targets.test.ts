import { afterEach, describe, expect, it } from 'vitest'
import { card, closeScreens, openScreen } from '../kit/screen'

afterEach(closeScreens)

const myTurn = {
    teamsLocked: true,
    phase: 2,
    currentPlayer: 0,
    normSosed: [1, 3],
    normPlayer: [1, 2, 3],
    normThirdPlayers: [1, 3],
}
const HAND = [card('ognemet', { target: 'sosed' }), card('soblazn', { target: 'any' }), card('karantin', { target: 'selfOrSosed' }), card('viski')]

describe('Выбор цели', () => {
    it('карта «на соседа» подсвечивает соседей', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        await screen.clickHand('ognemet')
        expect(screen.seatClasses('p2')).toContain('neighbour')
        expect(screen.seatClasses('p4')).toContain('neighbour')
        expect(screen.seatClasses('p3')).not.toContain('neighbour')
        expect(screen.seatClasses('p1')).not.toContain('neighbour')
    })

    it('карта «на любого» подсвечивает всех игроков не на карантине', async () => {
        const screen = await openScreen()
        await screen.state({ ...myTurn, normPlayer: [1, 3] })
        await screen.own({ cards: HAND })
        await screen.clickHand('soblazn')
        for (const name of ['p2', 'p4']) expect(screen.seatClasses(name), name).toContain('any')
        for (const name of ['p1', 'p3']) expect(screen.seatClasses(name), name).not.toContain('any')
    })

    it('карта «на себя или соседа» подсвечивает себя и соседей', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        await screen.clickHand('karantin')
        for (const name of ['p1', 'p2', 'p4']) expect(screen.seatClasses(name), name).toContain('self-or-neighbour')
        expect(screen.seatClasses('p3')).not.toContain('self-or-neighbour')
    })

    it('клик по месту выбирает его, повторный снимает выбор; без карты место не выбирается', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        await screen.clickHand('soblazn')
        const seat = screen.seatOf('p3')
        await seat.trigger('click')
        expect(seat.classes()).toContain('selected')
        await seat.trigger('click')
        expect(seat.classes()).not.toContain('selected')
        await screen.state({ phase: 1 })
        await seat.trigger('click')
        expect(seat.classes()).not.toContain('selected')
    })

    it('недопустимая цель не подсвечивается, но её можно выбрать: команду отклоняет сервер', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        await screen.clickHand('ognemet')
        await screen.seatOf('p3').trigger('click')
        await screen.clickButton('сыграть')
        expect(screen.sent('play-card')).toEqual([[0, 2]])
    })
})
