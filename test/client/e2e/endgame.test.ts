import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deckOf, disposeTables, openTable, Table } from './table'

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
})
afterEach(disposeTables)

async function sitDown(table: Table) {
    for (const user of Object.keys(table.screens)) {
        const seat = table.screens[user].freeSeat()
        await seat.find('.join-seat').trigger('click')
    }
    await table.screens.p1.clickIcon('play_arrow')
}
const marks = (table: Table, user: string, name: string) =>
    table.screens[user]
        .seatOf(name)
        .findAll('img.status-mark')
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
        expect(marks(table, 'p1', 'p1')).toEqual(['/nechto/img/survivor.png'])
        // Нечто остаётся помечен своим значком: в списки итогов он не попадает
        expect(marks(table, 'p1', 'p2')).toEqual(['/nechto/img/nechto.png'])
        expect(marks(table, 'p1', 'p3')).toEqual(['/nechto/img/dead.png'])
        // роли раскрыты всем: p4 видит, кто был Нечто
        expect(marks(table, 'p4', 'p2')).toEqual(['/nechto/img/nechto.png'])
        expect(p1.buttons()).not.toContain('взять карту')
    })

    it('Без победителя: последний игрок сжёг всех, а Нечто не появилось — итог на столе, после сброса стола надписи нет', async () => {
        const table = await openTable(4, deckOf(['ognemet', 'topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo', 'podozrenie']))
        await sitDown(table)
        const p1 = table.screens.p1
        // p3 и p4 выбыли раньше, Нечто в партии не появилось: за столом остались два человека
        for (const user of ['p3', 'p4']) {
            const slot = table.game.room.playerSlots.indexOf(user)
            delete table.game.state.playerHand[slot]
            table.game.state.umerChelovekom.push(slot)
        }

        await p1.clickButton('взять карту')
        await p1.clickHand('ognemet')
        await p1.seatOf('p2').trigger('click')
        await p1.clickButton('сыграть')
        await table.screens.p2.clickButton('пас')

        expect(table.view('p1').phase).toBe(0)
        expect(table.view('p1').winner).toBe(null)
        expect(p1.text).toContain('Без победителя')
        expect(p1.text).not.toContain('Ты победил!')
        expect(marks(table, 'p1', 'p1')).toEqual(['/nechto/img/survivor.png'])
        expect(marks(table, 'p1', 'p2')).toEqual(['/nechto/img/dead.png'])

        // хост сбросил стол в лобби: итог очищен вместе с пометками умерших
        await p1.clickIcon('stop_circle')
        expect(p1.text).not.toContain('Без победителя')
        expect(marks(table, 'p1', 'p2')).toEqual([])
    })
})
