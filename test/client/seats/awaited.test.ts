import { afterEach, describe, expect, it } from 'vitest'
import { card, closeScreens, openScreen, players } from '../kit/screen'

afterEach(closeScreens)

// Партия идёт, ходит p1.
const playing = { teamsLocked: true, phase: 2, currentPlayer: 0, time: 15000, fullTimer: 15000 }
// Показ руки всем: p1 показывает две карты.
const shown = { ...playing, showAllHand: [card('topor'), card('viski')] }
const viski = { ...shown, action: 'viski', waitMoveSlot: 0 }
const uups = { ...shown, currentPanika: card('uups', { type: 'panika' }), waitMoveSlot: 0 }

// Игроки, на чьих местах горит рамка таймера: время шага идёт для них.
async function framed(state: object) {
    const screen = await openScreen()
    await screen.state(state)
    return players(4).filter((name) => screen.seatOf(name).find('.timer').exists())
}

describe('Кого ждёт партия: рамка таймера на местах', () => {
    it('«Виски»: рамка у остальных живых, у показавшего её нет; кто нажал «ок» — рамка ушла', async () => {
        expect(await framed({ ...viski, readyPlayers: {} })).toEqual(['p2', 'p3', 'p4'])
        expect(await framed({ ...viski, readyPlayers: { 1: true } })).toEqual(['p3', 'p4'])
        expect(await framed({ ...viski, readyPlayers: { 1: true, 2: true, 3: true } })).toEqual([])
    })

    it('«Уупс»: рамка у остальных живых, у показавшего её нет; кто нажал «ок» — рамка ушла', async () => {
        expect(await framed({ ...uups, readyPlayers: {} })).toEqual(['p2', 'p3', 'p4'])
        expect(await framed({ ...uups, readyPlayers: { 3: true } })).toEqual(['p2', 'p3'])
    })

    // «Время признаний»: p2 показывает две карты; до показа карты выбирает он — его и ждали.
    const confession = {
        ...shown,
        currentPanika: card('vremyaPriznaniy', { type: 'panika' }),
        vremyaPriznaniySlot: 1,
        waitMoveSlot: 1,
    }

    it('«Время признаний»: карты показаны — рамка у остальных живых, у показавшего её нет; кто нажал «ок» — рамка ушла', async () => {
        expect(await framed({ ...confession, readyPlayers: {} })).toEqual(['p1', 'p3', 'p4'])
        expect(await framed({ ...confession, readyPlayers: { 2: true } })).toEqual(['p1', 'p4'])
        expect(await framed({ ...confession, readyPlayers: { 0: true, 2: true, 3: true } })).toEqual([])
        expect(await framed({ ...confession, umerSlots: [2], readyPlayers: {} })).toEqual(['p1', 'p4'])
    })

    it('«Время признаний»: пока показывающий выбирает карты, ждут его одного', async () => {
        expect(await framed({ ...confession, showAllHand: null })).toEqual(['p2'])
    })

    it('на показе всем не ждут выбывшего', async () => {
        expect(await framed({ ...viski, umerSlots: [2], readyPlayers: {} })).toEqual(['p2', 'p4'])
    })

    it('таймер хода выключен или стоит на паузе — время показа всё равно идёт, и рамка у остальных живых', async () => {
        expect(await framed({ ...viski, timed: false, readyPlayers: {} })).toEqual(['p2', 'p3', 'p4'])
        expect(await framed({ ...viski, paused: true, readyPlayers: { 2: true } })).toEqual(['p2', 'p4'])
        expect(await framed({ ...confession, timed: false, readyPlayers: {} })).toEqual(['p1', 'p3', 'p4'])
        expect(await framed({ ...confession, paused: true, readyPlayers: { 2: true } })).toEqual(['p1', 'p4'])
    })

    it('показ закрылся — рамки нет ни у кого', async () => {
        expect(await framed({ ...playing, action: null, showAllHand: null })).toEqual([])
    })

    it('галочки «нажал ок» на местах нет', async () => {
        const screen = await openScreen()
        await screen.state({ ...viski, readyPlayers: { 1: true, 3: true } })
        for (const name of players(4)) expect(screen.seatOf(name).findAll('.seen-mark'), name).toHaveLength(0)
    })

    it('«Цепная реакция»: рамка у всех живых, кто ещё не выбрал карту', async () => {
        const chain = { ...playing, currentPanika: card('tsepnayaReaksia', { type: 'panika' }) }
        expect(await framed({ ...chain, readyPlayers: {} })).toEqual(['p1', 'p2', 'p3', 'p4'])
        expect(await framed({ ...chain, readyPlayers: { 0: true, 2: true }, umerSlots: [3] })).toEqual(['p2'])
    })
})
