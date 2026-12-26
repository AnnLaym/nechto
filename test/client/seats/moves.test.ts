import { afterEach, describe, expect, it } from 'vitest'
import { closeScreens, openScreen, players } from '../kit/screen'

afterEach(closeScreens)

const started = {
    teamsLocked: true,
    phase: 1,
    currentPlayer: 0,
    playerNames: Object.fromEntries(players(4).map((name) => [name, name])),
    onlinePlayers: players(4),
    survivors: [0, 1, 2, 3],
}

describe('Пересадка на экране', () => {
    it('игроки сидят по местам, цвет привязан к игроку', async () => {
        const screen = await openScreen()
        const startSlotColor = { p1: 0, p2: 1, p3: 2, p4: 3 }
        await screen.state({ ...started, playerSlots: ['p1', 'p2', 'p3', 'p4', ...Array(8).fill(null)], startSlotColor })
        expect(screen.whereIs('p1')).toBe('top#0')
        expect(screen.whereIs('p2')).toBe('top#1')
        expect(screen.whereIs('p3')).toBe('right#0')
        expect(screen.whereIs('p4')).toBe('left#0')
        for (const name of players(4)) expect(screen.seatColor(name), name).toBe(`var(--slot-color-${startSlotColor[name]})`)
    })

    it('после пересадки игроки на экране поменялись местами, цвет сохранился', async () => {
        const screen = await openScreen()
        const startSlotColor = { p1: 0, p2: 1, p3: 2, p4: 3 }
        await screen.state({ ...started, playerSlots: ['p1', 'p2', 'p3', 'p4', ...Array(8).fill(null)], startSlotColor })
        const before = players(4).map((name) => screen.whereIs(name))
        // p1 и p3 поменялись местами, p2 и p4 — тоже
        await screen.state({ playerSlots: ['p3', 'p4', 'p1', 'p2', ...Array(8).fill(null)] })
        expect(screen.whereIs('p1')).toBe('right#0')
        expect(screen.whereIs('p3')).toBe('top#0')
        expect(screen.whereIs('p4')).toBe('top#1')
        expect(screen.whereIs('p2')).toBe('left#0')
        for (const name of players(4)) expect(screen.seatColor(name), name).toBe(`var(--slot-color-${startSlotColor[name]})`)
        expect(before).toEqual(['top#0', 'top#1', 'right#0', 'left#0'])
    })

    it('после пересадки имя игрока в журнале остаётся цвета его плашки', async () => {
        const screen = await openScreen()
        const startSlotColor = { p1: 0, p2: 1, p3: 2, p4: 3 }
        await screen.state({
            ...started,
            playerSlots: ['p1', 'p2', 'p3', 'p4', ...Array(8).fill(null)],
            startSlotColor,
            gameLog: [{ action: 'obmen', actors: ['p1', 'p3'] }],
        })
        const before = screen.logActorColors()
        // p1 и p3 поменялись местами, p2 и p4 — тоже
        await screen.state({ playerSlots: ['p3', 'p4', 'p1', 'p2', ...Array(8).fill(null)] })
        expect(screen.logActorColors()).toEqual(['color: var(--slot-color-0);', 'color: var(--slot-color-2);'])
        expect(before).toEqual(['color: var(--slot-color-0);', 'color: var(--slot-color-2);'])
    })

    it('после пересадки очередь и обмен идут от нового места', async () => {
        const screen = await openScreen('p1')
        await screen.state({ ...started, playerSlots: ['p3', 'p2', 'p1', 'p4', ...Array(8).fill(null)] })
        // p1 сидит на месте 2, его сосед по ходу — p4
        await screen.state({ phase: 3, currentPlayer: 2, target: 3 })
        expect(screen.hint()).toContain('p1 выбирает карту для обмена с p4')
    })
})
