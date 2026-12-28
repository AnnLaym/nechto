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
const seated = ['p1', 'p2', 'p3', 'p4', ...Array(8).fill(null)]
// p1 и p3 поменялись местами, p2 и p4 — тоже
const moved = ['p3', 'p4', 'p1', 'p2', ...Array(8).fill(null)]
// Цвет, каким место красит сидящего на нём: переменная палитры с номером места.
const colorOfSlot = (slot: number) => `var(--slot-color-${slot})`

describe('Пересадка на экране', () => {
    it('игроки сидят по местам, каждое место красит сидящего своим цветом', async () => {
        const screen = await openScreen()
        await screen.state({ ...started, playerSlots: seated })
        expect(screen.whereIs('p1')).toBe('top#0')
        expect(screen.whereIs('p2')).toBe('top#1')
        expect(screen.whereIs('p3')).toBe('right#0')
        expect(screen.whereIs('p4')).toBe('left#0')
        expect(players(4).map((name) => screen.seatColor(name))).toEqual([0, 1, 2, 3].map(colorOfSlot))
    })

    it('после пересадки игроки на экране поменялись местами и цветами', async () => {
        const screen = await openScreen()
        await screen.state({ ...started, playerSlots: seated })
        const before = players(4).map((name) => screen.whereIs(name))
        await screen.state({ playerSlots: moved })
        expect(screen.whereIs('p1')).toBe('right#0')
        expect(screen.whereIs('p3')).toBe('top#0')
        expect(screen.whereIs('p4')).toBe('top#1')
        expect(screen.whereIs('p2')).toBe('left#0')
        expect(before).toEqual(['top#0', 'top#1', 'right#0', 'left#0'])
        // цвет — свойство места: p1 уехал на место p3 и стал его цвета, p3 — на место p1; p4 и p2 — так же
        expect(screen.seatColor('p1')).toBe(colorOfSlot(2))
        expect(screen.seatColor('p3')).toBe(colorOfSlot(0))
        expect(screen.seatColor('p4')).toBe(colorOfSlot(1))
        expect(screen.seatColor('p2')).toBe(colorOfSlot(3))
    })

    it('после пересадки имя игрока в журнале — цвета нового места, как и его плашка', async () => {
        const screen = await openScreen()
        await screen.state({ ...started, playerSlots: seated, gameLog: [{ action: 'obmen', actors: ['p1', 'p3'] }] })
        expect(screen.logActorColors()).toEqual(['color: var(--slot-color-0);', 'color: var(--slot-color-2);'])
        await screen.state({ playerSlots: moved })
        // p1 теперь на месте 2, p3 — на месте 0
        expect(screen.logActorColors()).toEqual(['color: var(--slot-color-2);', 'color: var(--slot-color-0);'])
        for (const name of ['p1', 'p3']) {
            const index = ['p1', 'p3'].indexOf(name)
            expect(screen.logActorColors()[index]).toBe(`color: ${screen.seatColor(name)};`)
        }
    })

    it('в лобби место красит его позиция: пересевший игрок — цвета нового места', async () => {
        const screen = await openScreen()
        // лобби по умолчанию: p1…p4 на местах 0…3
        await screen.state()
        expect(players(4).map((name) => screen.seatColor(name))).toEqual([0, 1, 2, 3].map(colorOfSlot))
        await screen.state({ playerSlots: moved })
        expect(players(4).map((name) => screen.seatColor(name))).toEqual([2, 3, 0, 1].map(colorOfSlot))
        // в лобби нарисованы все 12 мест, первые четыре — в верхнем ряду
        expect(players(4).map((name) => screen.whereIs(name))).toEqual(['top#2', 'top#3', 'top#0', 'top#1'])
    })

    it('после пересадки очередь и обмен идут от нового места', async () => {
        const screen = await openScreen('p1')
        await screen.state({ ...started, playerSlots: ['p3', 'p2', 'p1', 'p4', ...Array(8).fill(null)] })
        // p1 сидит на месте 2, его сосед по ходу — p4
        await screen.state({ phase: 3, currentPlayer: 2, target: 3 })
        expect(screen.hint()).toContain('p1 выбирает карту для обмена с p4')
    })
})
