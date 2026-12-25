import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeScreens, openScreen } from '../kit/screen'
import { deckOf, disposeTables, openTable, Table } from './table'

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
})
afterEach(disposeTables)

// Все садятся за стол через экран и хост начинает игру через экран.
async function sitDown(table: Table) {
    for (const user of Object.keys(table.screens)) {
        const seat = table.screens[user].freeSeat()
        await seat.find('.mini-roditel').trigger('click')
    }
    await table.screens.p1.clickIcon('play_arrow')
    await vi.advanceTimersByTimeAsync(0)
}

describe('Сквозные: ход через экран', () => {
    it('посадка, старт и полный ход: взять, сбросить, обменяться', async () => {
        const table = await openTable(4, deckOf(['topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo', 'netUjSpasibo', 'glyadiPoStoronam']))
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        for (const [index, user] of Object.keys(table.screens).entries()) {
            // в лобби на всех пустых местах есть кнопка «сесть», с каждым севшим их на одного меньше
            expect(table.screens[user].wrapper.findAll('.mini-roditel')).toHaveLength(12 - index)
            const seat = table.screens[user].freeSeat()
            await seat.find('.mini-roditel').trigger('click')
        }
        expect(table.game.room.playerSlots.slice(0, 4)).toEqual(['p1', 'p2', 'p3', 'p4'])
        // играть может только хост
        await p2.clickIcon('play_arrow')
        expect(table.view('p1').phase).toBe(0)
        await p1.clickIcon('play_arrow')

        expect(table.view('p2').phase).toBe(1)
        expect(p1.buttons()).toContain('взять карту')
        expect(p2.buttons()).not.toContain('взять карту')
        expect(p1.handIds()).toEqual(['topor', 'viski', 'analiz', 'karantin'])
        expect(p2.handIds()).toEqual(['strah', 'mimo', 'netUjSpasibo', 'glyadiPoStoronam'])

        await p1.clickButton('взять карту')
        expect(p1.handIds()).toHaveLength(5)
        expect(p2.hint()).toContain('p1 должен сыграть или сбросить карту')

        await p1.clickCard(4)
        await p1.clickButton('скинуть')
        expect(p1.handIds()).toEqual(['topor', 'viski', 'analiz', 'karantin'])
        expect(table.view('p1').phase).toBe(3)
        expect(p1.hint()).toContain('p1 выбирает карту для обмена с p2')

        await p1.clickHand('topor')
        await p1.clickButton('положить карту на обмен')
        expect(p2.buttons()).toContain('положить карту на обмен')
        await p2.clickHand('strah')
        await p2.clickButton('положить карту на обмен')

        expect(p1.handIds()).toEqual(['strah', 'viski', 'analiz', 'karantin'])
        expect(p2.handIds()).toEqual(['topor', 'mimo', 'netUjSpasibo', 'glyadiPoStoronam'])
        expect(table.view('p1').phase).toBe(1)
        expect(p1.buttons()).not.toContain('взять карту')
        expect(p2.buttons()).toContain('взять карту')
    })

    it('после обмена пришедшие карты торчат у обоих — это подсветка, а не выбор: клик снимает её без команды серверу', async () => {
        const table = await openTable(4, deckOf(['topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo', 'netUjSpasibo', 'glyadiPoStoronam']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        await p1.clickButton('взять карту')
        await p1.clickCard(4)
        await p1.clickButton('скинуть')
        await p1.clickHand('topor')
        await p1.clickButton('положить карту на обмен')
        await p2.clickHand('strah')
        await p2.clickButton('положить карту на обмен')

        // у каждого на месте отданной лежит полученная — и торчит; не участвовавшим подсвечивать нечего
        expect(p1.handIds()).toEqual(['strah', 'viski', 'analiz', 'karantin'])
        expect(p2.handIds()).toEqual(['topor', 'mimo', 'netUjSpasibo', 'glyadiPoStoronam'])
        expect(p1.raisedCards()).toEqual([0])
        expect(p2.raisedCards()).toEqual([0])
        expect(table.screens.p3.raisedCards()).toEqual([])
        expect(table.screens.p4.raisedCards()).toEqual([])
        // торчащая карта не считается выбранной: ход у p2, сыграть или скинуть её p1 не может
        expect(p1.buttons()).not.toContain('сыграть')
        expect(p1.buttons()).not.toContain('скинуть')
        // клик по ней только снимает подсветку
        const sent = p1.sent().length
        await p1.clickCard(0)
        expect(p1.raisedCards()).toEqual([])
        expect(p1.sent()).toHaveLength(sent)
        // у p2 рука изменилась, когда он взял карту, — подсветка снялась сама
        expect(p2.raisedCards()).toEqual([0])
        await p2.clickButton('взять карту')
        expect(p2.raisedCards()).toEqual([])
    })

    it('клик по недопустимой цели ничего не меняет: команду отклоняет сервер', async () => {
        const table = await openTable(4, deckOf(['ognemet', 'topor', 'viski', 'analiz']))
        await sitDown(table)
        const p1 = table.screens.p1
        await p1.clickButton('взять карту')
        await p1.clickHand('ognemet')
        // p3 — не сосед
        await p1.seatOf('p3').trigger('click')
        await p1.clickButton('сыграть')
        expect(table.view('p1').action).toBe(null)
        expect(table.view('p1').phase).toBe(2)
        expect(p1.handIds()).toContain('ognemet')
    })

    it('ход, который никто не сделал, за игроков доигрывает таймер', async () => {
        const table = await openTable(4, deckOf(['topor', 'viski', 'analiz', 'karantin']))
        await sitDown(table)
        const p1 = table.screens.p1
        await table.tick(15000)
        expect(p1.handIds()).toHaveLength(5)
        expect(table.view('p1').phase).toBe(2)
        await table.tick(35000)
        expect(table.view('p1').phase).toBe(3)
        expect(p1.hint()).toContain('выбирает карту для обмена')
        // инициатор промолчал: сервер положил карту за него, ждёт соседа
        await table.tick(35000)
        expect(table.view('p1').phase).toBe(3)
        // сосед промолчал: обмен завершён, ход перешёл
        await table.tick(35000)
        expect(table.view('p2').phase).toBe(1)
        expect(table.screens.p2.buttons()).toContain('взять карту')
    }, 60000)
})

describe('Сквозные: экран без сервера не рисуется', () => {
    it('пока комната не прислала состояние, экран пуст', async () => {
        const screen = await openScreen()
        expect(screen.wrapper.find('.bigMain').exists()).toBe(false)
        await screen.state()
        expect(screen.wrapper.find('.bigMain').exists()).toBe(true)
        closeScreens()
    })
})
