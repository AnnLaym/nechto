import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { card, closeScreens, openScreen } from '../kit/screen'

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
        expect(screen.wrapper.findAll('.ruka .card .name').map((name) => name.text())).toEqual(['ОГНЕМЁТ', 'ТОПОР', 'ЗАРАЖЕНИЕ', 'УУПС'])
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
        expect(screen.wrapper.findAll('.ruka .card')[1].classes()).toContain('selectedCard')
        expect(screen.wrapper.findAll('.ruka .card')[1].find('.opisanie').exists()).toBe(true)
        await screen.clickCard(1)
        expect(screen.wrapper.findAll('.ruka .card')[1].classes()).not.toContain('selectedCard')
    })

    it('долгое нажатие приближает карту, отпускание возвращает', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        const picture = screen.wrapper.findAll('.ruka .card')[0]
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
        expect(screen.wrapper.findAll('.ruka .card')).toHaveLength(0)
    })

    it('выделение сбрасывается, когда пришла новая рука или началась фаза взятия', async () => {
        const screen = await openScreen()
        await screen.state(myTurn)
        await screen.own({ cards: HAND })
        await screen.clickCard(1)
        await screen.own({ cards: [...HAND] })
        expect(screen.wrapper.findAll('.ruka .card.selectedCard')).toHaveLength(0)
        await screen.clickCard(2)
        await screen.state({ phase: 1 })
        expect(screen.wrapper.findAll('.ruka .card.selectedCard')).toHaveLength(0)
    })

    it('карту нельзя выбрать, когда не твой ход', async () => {
        const screen = await openScreen('p2')
        await screen.state({ ...myTurn, currentPlayer: 0 })
        await screen.own({ cards: HAND })
        await screen.clickCard(1)
        expect(screen.wrapper.findAll('.ruka .card.selectedCard')).toHaveLength(0)
    })
})
