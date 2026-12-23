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
    await table.screens.p1.clickIcon('play_arrow')
}
const marks = (table: Table, user: string, name: string) =>
    table.screens[user]
        .seatOf(name)
        .findAll('img.umer')
        .map((image) => image.attributes('src'))

describe('Сквозные: конец партии', () => {
    it('Нечто сожжено через экран: победа людей, итоги на местах и личный результат', async () => {
        const table = await openTable(4, deckOf(['ognemet', 'topor', 'viski', 'analiz', 'nechto', 'karantin', 'strah', 'mimo']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        // p3 и p4 выбыли раньше: за столом остались p1 и Нечто
        for (const user of ['p3', 'p4']) {
            const slot = table.game.room.playerSlots.indexOf(user)
            delete table.game.state.playerHand[slot]
            table.game.state.umerChelovekom.push(slot)
        }

        await p1.clickButton('взять карту')
        await p1.clickHand('ognemet')
        await p1.seatOf('p2').trigger('click')
        await p1.clickButton('сыграть')
        expect(p2.buttons()).toContain('пас')
        await p2.clickButton('пас')

        expect(table.view('p1').phase).toBe(0)
        expect(table.view('p1').winner).toBe('ebanati')
        expect(p1.text).toContain('Нечто проиграло!')
        expect(p1.text).toContain('Ты победил!')
        expect(p2.text).toContain('Ты проиграл!')
        expect(marks(table, 'p1', 'p1')).toEqual(['/nechto/img/chel2.png'])
        // Нечто остаётся помечен своим значком: в списки итогов он не попадает
        expect(marks(table, 'p1', 'p2')).toEqual(['/nechto/img/nechto2.png'])
        expect(marks(table, 'p1', 'p3')).toEqual(['/nechto/img/umer(2).png'])
        // роли раскрыты всем: p4 видит, кто был Нечто
        expect(marks(table, 'p4', 'p2')).toEqual(['/nechto/img/nechto2.png'])
        expect(p1.buttons()).not.toContain('взять карту')
        expect(table.errors).toEqual([])
    })
})
