import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { card, deckOf, disposeTables, openTable, Table } from './table'

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
})
afterEach(disposeTables)

async function sitDown(table: Table) {
    for (const user of Object.keys(table.screens)) {
        const seat = table.screens[user].freeSeat()
        await seat.find('.join-seat').trigger('click')
    }
}

// Ход до конца обмена через экран: p2 с тремя «Заражениями» в обмене не участвует, p1 меняется с p4.
// Направление хода, роли и руку p2 тест задаёт напрямую: в настоящей партии они случайны.
async function threeInfectionsTurn(table: Table) {
    await sitDown(table)
    await table.screens.p1.clickIcon('play_arrow')
    const game = table.game
    game.room.invertDirection = true
    game.state.nechto = null
    game.state.zarajennie = []
    game.state.playerHand[game.room.playerSlots.indexOf('p2')] = [card('zarajenie', 0), card('zarajenie', 1), card('zarajenie', 2), card('podozrenie')]
    const p1 = table.screens.p1
    await p1.clickButton('взять карту')
    await p1.clickCard(4)
    await p1.clickButton('скинуть')
    await p1.clickHand('topor')
    await p1.clickButton('положить карту на обмен')
    const p4 = table.screens.p4
    await p4.clickHand('podozrenie')
    await p4.clickButton('положить карту на обмен')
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
        await p1.wrapper.findAll('.pile')[0].trigger('click')
        expect(p1.wrapper.get('.card-list-popup').text()).toContain('Лавкрафт: 1')
        const inPlay = [...table.game.state.deck, ...Object.values(table.game.state.playerHand).flat()]
        expect(inPlay.some((item: any) => item.id === 'lovecraft')).toBe(true)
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
        await p5.freeSeat().find('.join-seat').trigger('click')
        expect(table.view('p5').playerSlots.filter((slot: string | null) => slot !== null)).toEqual(['p5'])
    })

    it('хост передаёт хоста через экран: у нового хоста появились кнопки управления', async () => {
        const table = await openTable(4)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        await sitDown(table)
        expect(p2.wrapper.findAll('i[title="Передать хоста"]')).toHaveLength(0)
        // значок не отдаёт хоста сам: платформа спрашивает хоста, и хост меняется только после согласия
        await p1.wrapper.get('i[title="Передать хоста"]').trigger('click')
        expect(table.game.room.hostId).toBe('p1')
        const question = ((window as any).popup.confirm as { mock: { calls: unknown[][] } }).mock.calls[0] as unknown as [
            unknown,
            (answer: object) => void,
        ]
        expect(question[0]).toEqual({ content: 'Передать хоста игроку p2?', default_btns: { ok: 'Передать', cancel: 'Отмена' } })
        question[1]({ proceed: true })
        await vi.advanceTimersByTimeAsync(0)
        expect(table.game.room.hostId).toBe('p2')
        // теперь p2 видит кнопки управления местами, а p1 — нет
        expect(p2.wrapper.findAll('i[title="Удалить игрока"]')).toHaveLength(4)
        expect(p1.wrapper.findAll('i[title="Удалить игрока"]')).toHaveLength(0)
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

    it('смерть с трёх «Заражений» через экран: выключена — не убивает, включённая хостом — выбивает, в партии не переключается', async () => {
        const off = await openTable(4, deckOf(['topor', 'viski', 'analiz', 'karantin']))
        expect(off.game.room.deathFromThreeInfections).toBe(false)
        await threeInfectionsTurn(off)
        expect(off.hand('p2')).toHaveLength(4)
        expect(off.view('p1').phase).toBe(1)

        const on = await openTable(4, deckOf(['topor', 'viski', 'analiz', 'karantin']))
        const p1 = on.screens.p1
        const icon = (user: string) => on.screens[user].wrapper.get('img.button-icon[src*="infection_death"]')
        await icon('p1').trigger('click')
        expect(on.game.room.deathFromThreeInfections).toBe(true)
        // режим виден всем с одним и тем же названием
        expect(icon('p1').attributes('src')).toContain('infection_death_3.svg')
        expect(icon('p2').attributes('src')).toContain('infection_death_3.svg')
        expect(icon('p2').attributes('title')).toBe('Смерть с трёх «Заражений»')

        await threeInfectionsTurn(on)
        expect(on.hand('p2')).toHaveLength(0)
        expect(on.view('p1').phase).toBe(1)
        expect(p1.text).toContain('умирает от кринжа')
        // партия продолжается: клик хоста по кнопке ничего не меняет
        await icon('p1').trigger('click')
        expect(p1.sent('toggle-death-from-three')).toHaveLength(1)
        expect(on.game.room.deathFromThreeInfections).toBe(true)
    })
})
