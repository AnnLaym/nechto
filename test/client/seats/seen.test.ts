import { afterEach, describe, expect, it } from 'vitest'
import { card, closeScreens, openScreen, players } from '../kit/screen'

afterEach(closeScreens)

// Показ руки всем: p1 показывает две карты.
const show = { phase: 2, currentPlayer: 0, showAllHand: [card('topor'), card('viski')] }
// Нажал ли игрок «ок» на показ руки всем: галочка на его месте.
const seen = (screen: Awaited<ReturnType<typeof openScreen>>, name: string) => screen.seatOf(name).findAll('.seen-mark').length

describe('Галочка «нажал ок» на местах', () => {
    it('на «Виски» галочка у нажавших, у остальных её нет; показ закрылся — галочек нет', async () => {
        const screen = await openScreen()
        await screen.state({ ...show, action: 'viski', readyPlayers: { 1: true, 3: true } })
        expect(seen(screen, 'p1')).toBe(0)
        expect(seen(screen, 'p2')).toBe(1)
        expect(seen(screen, 'p3')).toBe(0)
        expect(seen(screen, 'p4')).toBe(1)
        await screen.state({ action: null, showAllHand: null, phase: 3 })
        for (const name of players(4)) expect(seen(screen, name), name).toBe(0)
    })

    it('на «Уупс» — то же', async () => {
        const screen = await openScreen()
        await screen.state({ ...show, currentPanika: card('uups', { type: 'panika' }), readyPlayers: { 0: true } })
        expect(seen(screen, 'p1')).toBe(1)
        expect(seen(screen, 'p2')).toBe(0)
        await screen.state({ currentPanika: null, showAllHand: null, phase: 3 })
        expect(seen(screen, 'p1')).toBe(0)
    })

    it('в «Цепной реакции» готовность игрока галочкой не отмечается: это выбор карты, а не «ок» на показ', async () => {
        const screen = await openScreen()
        await screen.state({ phase: 2, currentPanika: card('tsepnayaReaksia', { type: 'panika' }), readyPlayers: { 1: true } })
        expect(seen(screen, 'p2')).toBe(0)
    })
})
