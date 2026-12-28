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

    it('после пересадки игрок встал из-за стола: пустой стул остаётся его цвета, имя в журнале тоже', async () => {
        const screen = await openScreen()
        // p1 (розовый) пересел на коричневое место 2: цвет места уехал вместе с ним
        await screen.state({
            ...started,
            playerSlots: ['p3', 'p2', 'p1', 'p4', ...Array(8).fill(null)],
            startSlotColor: { p1: 0, p2: 1, p3: 2, p4: 3 },
            slotColors: [2, 1, 0, 3],
            gameLog: [{ action: 'obmen', actors: ['p1', 'p3'] }],
        })
        expect(screen.whereIs('p1')).toBe('right#0')
        expect(screen.seatColorAt('right#0')).toBe('var(--slot-color-0)')
        // хост снял замок мест, и p1 встал в зрители. Без замка стол рисуется как в лобби — все 12 мест, место 2 — «top#2»:
        // на нём кнопка «сесть» — по-прежнему розовым
        await screen.state({
            teamsLocked: false,
            playerSlots: ['p3', 'p2', null, 'p4', ...Array(8).fill(null)],
            onlinePlayers: ['p2', 'p3', 'p4'],
        })
        const seat = screen.seatAt('top#2')
        expect(seat.text()).toContain('сесть')
        expect(seat.attributes('data-slot-color')).toBe('0')
        expect(screen.seatColorAt('top#2')).toBe('var(--slot-color-0)')
        // остальные стулья — цвета сидящих на них: p3 привёз коричневый на розовое место
        expect(screen.seatColor('p3')).toBe('var(--slot-color-2)')
        expect(screen.seatColor('p2')).toBe('var(--slot-color-1)')
        // имя p1 в журнале осталось розовым, p3 — коричневым
        expect(screen.logActorColors()).toEqual(['color: var(--slot-color-0);', 'color: var(--slot-color-2);'])
    })

    it('в лобби место красит его позиция: пересевший игрок — цвета нового места', async () => {
        const screen = await openScreen()
        // лобби по умолчанию: p1…p4 на местах 0…3
        await screen.state()
        expect(players(4).map((name) => screen.seatColor(name))).toEqual([0, 1, 2, 3].map((slot) => `var(--slot-color-${slot})`))
        await screen.state({ playerSlots: ['p3', 'p4', 'p1', 'p2', ...Array(8).fill(null)] })
        expect(players(4).map((name) => screen.seatColor(name))).toEqual([2, 3, 0, 1].map((slot) => `var(--slot-color-${slot})`))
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
