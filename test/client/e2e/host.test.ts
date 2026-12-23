import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deckOf, disposeTables, openTable, Table } from './table'

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
})
afterEach(disposeTables)

async function sitDown(table: Table) {
    for (const user of Object.keys(table.screens)) {
        const seat = table.screens[user].freeSeat()
        await seat.find('.mini-roditel').trigger('click')
    }
}

describe('Сквозные: функции хоста через экран', () => {
    it('хост включает промокарту и начинает игру: промокарта есть в партии', async () => {
        const table = await openTable(6)
        const p1 = table.screens.p1
        await p1.clickIcon('library_add')
        await p1.wrapper.get('.promo-popup').findAll('.card-btn')[0].trigger('click')
        expect(table.game.room.promo.lovecraft).toBe(true)
        expect(p1.wrapper.get('.promo-popup').findAll('.card-btn')[0].classes()).toContain('active')

        await sitDown(table)
        await p1.clickIcon('play_arrow')
        expect(table.view('p1').phase).toBe(1)
        // список карт партии открывается кликом по колоде
        await p1.wrapper.findAll('.deka')[0].trigger('click')
        expect(p1.wrapper.get('.card-list-popup').text()).toContain('Лавкрафт: 1')
        const inPlay = [...table.game.state.deck, ...Object.values(table.game.state.playerHand).flat()]
        expect(inPlay.some((item: any) => item.id === 'lovecraft')).toBe(true)
        expect(table.errors).toEqual([])
    })

    it('замок слотов через экран: сесть нельзя, после снятия замка можно', async () => {
        const table = await openTable(5)
        const p1 = table.screens.p1
        const p5 = table.screens.p5
        await p1.clickIcon('lock_open')
        expect(table.game.room.teamsLocked).toBe(true)
        expect(table.view('p5').teamsLocked).toBe(true)
        expect(p5.buttons()).not.toContain('сесть')
        expect(table.view('p5').playerSlots.filter((slot: string | null) => slot !== null)).toHaveLength(0)

        await p1.clickIcon('lock_outline')
        await p5.freeSeat().find('.mini-roditel').trigger('click')
        expect(table.view('p5').playerSlots.filter((slot: string | null) => slot !== null)).toEqual(['p5'])
    })

    it('хост передаёт хоста через экран: у нового хоста появились кнопки управления', async () => {
        const table = await openTable(4)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        await sitDown(table)
        expect(p2.wrapper.findAll('i[title="Give Host"]')).toHaveLength(0)
        await p1.wrapper.get('i[title="Give Host"]').trigger('click')
        expect(table.game.room.hostId).toBe('p2')
        // теперь p2 видит кнопки управления местами, а p1 — нет
        expect(p2.wrapper.findAll('i[title="Remove"]')).toHaveLength(4)
        expect(p1.wrapper.findAll('i[title="Remove"]')).toHaveLength(0)
        await p2.clickIcon('play_arrow')
        expect(table.view('p1').phase).toBe(1)
    })

    it('хост останавливает партию через экран', async () => {
        const table = await openTable(4, deckOf(['topor', 'viski', 'analiz', 'karantin']))
        await sitDown(table)
        await table.screens.p1.clickIcon('play_arrow')
        expect(table.view('p1').phase).toBe(1)
        await table.screens.p1.clickIcon('stop_circle')
        expect(table.view('p1').phase).toBe(0)
        expect(table.view('p1').winner).toBe(null)
        expect(table.screens.p1.buttons()).not.toContain('взять карту')
    })
})
