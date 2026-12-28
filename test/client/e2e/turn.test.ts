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
        await seat.find('.join-seat').trigger('click')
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
            expect(table.screens[user].wrapper.findAll('.join-seat')).toHaveLength(12 - index)
            const seat = table.screens[user].freeSeat()
            await seat.find('.join-seat').trigger('click')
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

    it('журнал ведётся по ходу партии: каждая запись сервера — строка на экране у каждого игрока', async () => {
        const table = await openTable(4, deckOf(['topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo', 'netUjSpasibo', 'glyadiPoStoronam']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        // тексты строк журнала на экране игрока
        const lines = (user: string) => table.screens[user].wrapper.findAll('.log .message').map((item) => item.text())
        // строки, которые сервер пишет за ход: две без текста — служебные записи обмена
        const expected = [
            'Старт с Нечтов стартовых руках', 'p1ходит', 'p1берет карту', 'p1сбрасывает карту', '', '', 'p1обменивается сp2', 'p2ходит',
        ]
        expect(lines('p1')).toEqual(expected.slice(0, 2))
        await p1.clickButton('взять карту')
        expect(lines('p1')).toEqual(expected.slice(0, 3))
        await p1.clickCard(4)
        await p1.clickButton('скинуть')
        expect(lines('p1')).toEqual(expected.slice(0, 4))
        await p1.clickHand('topor')
        await p1.clickButton('положить карту на обмен')
        expect(lines('p1')).toEqual(expected.slice(0, 5))
        await p2.clickHand('strah')
        await p2.clickButton('положить карту на обмен')
        expect(lines('p1')).toEqual(expected)
        // журнал общий: те же строки видит и сосед
        expect(lines('p2')).toEqual(expected)
        // строк на экране столько, сколько записей прислал сервер
        expect(table.view('p1').gameLog).toHaveLength(expected.length)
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

    it('торчащая с прошлого обмена карта гаснет сама, когда начинается новый обмен с игроком: она не выглядит уже выбранной', async () => {
        const table = await openTable(4, deckOf(['topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo', 'netUjSpasibo', 'glyadiPoStoronam']))
        await sitDown(table)
        const p1 = table.screens.p1
        // обмен p1 с p2: у p1 на месте отданной лежит полученная и торчит
        await p1.clickButton('взять карту')
        await p1.clickCard(4)
        await p1.clickButton('скинуть')
        await p1.clickHand('topor')
        await p1.clickButton('положить карту на обмен')
        await table.screens.p2.clickHand('strah')
        await table.screens.p2.clickButton('положить карту на обмен')
        expect(p1.raisedCards()).toEqual([0])

        // круг обменов идёт дальше без p1: рука его не меняется, карта всё ещё торчит
        for (const [offering, answering] of [[table.screens.p2, table.screens.p3], [table.screens.p3, table.screens.p4]]) {
            await offering.clickButton('взять карту')
            await offering.clickCard(4)
            await offering.clickButton('скинуть')
            expect(p1.raisedCards()).toEqual([0])
            await offering.clickCard(0)
            await offering.clickButton('положить карту на обмен')
            await answering.clickCard(0)
            await answering.clickButton('положить карту на обмен')
            expect(p1.raisedCards()).toEqual([0])
        }

        // очередь дошла до p4, и начался его обмен с p1: p1 снова выбирать карту — подсветка погасла сама, без клика
        await table.screens.p4.clickButton('взять карту')
        await table.screens.p4.clickCard(4)
        expect(p1.raisedCards()).toEqual([0])
        await table.screens.p4.clickButton('скинуть')
        expect(table.view('p1').phase).toBe(3)
        expect(table.view('p1').target).toBe(0)
        expect(p1.raisedCards()).toEqual([])
    })

    it('торчащая карта гаснет сама, когда её владельцу пришло время выбрать карту в «Панике»: «Цепная реакция»', async () => {
        // p2 берёт «Цепную реакцию» восемнадцатой картой колоды: шестнадцать уходят в стартовые руки, семнадцатую берёт p1.
        const hands = ['topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo', 'netUjSpasibo', 'glyadiPoStoronam']
        const table = await openTable(4, deckOf([...hands, ...hands, 'analiz', 'tsepnayaReaksia']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        // обмен p1 с p2: у обоих полученные карты торчат
        await p1.clickButton('взять карту')
        await p1.clickCard(4)
        await p1.clickButton('скинуть')
        await p1.clickHand('topor')
        await p1.clickButton('положить карту на обмен')
        await p2.clickHand('strah')
        await p2.clickButton('положить карту на обмен')
        expect(p1.raisedCards()).toEqual([0])
        expect(p2.raisedCards()).toEqual([0])

        // ход p2: он вытянул «Панику», и она началась сразу; руки не менялись, а подсветка уже погасла — выбирать теперь всем
        await p2.clickButton('взять карту')
        expect(table.view('p1').currentPanika.id).toBe('tsepnayaReaksia')
        expect(p1.raisedCards()).toEqual([])
        expect(p2.raisedCards()).toEqual([])
        // p1 выбирает карту для передачи — торчит только его выбор
        await p1.clickCard(1)
        expect(p1.raisedCards()).toEqual([1])
        await p1.clickButton('сыграть панику')
        expect(table.game.state.tsepnayaReaksiaObmenKard[0]).toBe(1)
    }, 60000)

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

    it('игрок встал из-за стола посреди партии: пустое место в подсказке и в журнале зовётся цветом стула, а когда он сядет — его ником', async () => {
        const table = await openTable(4, deckOf(['topor', 'viski', 'analiz', 'karantin']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        // хост снял замок мест, и p2 встал в зрители через экран: его рука осталась на месте, партия ходит по нему дальше
        await p1.clickIcon('lock_outline')
        await p2.wrapper.get('.spectators-list').trigger('click')
        expect(p2.sent('spectators-join')).toEqual([[]])
        expect(table.view('p1').playerSlots[1]).toBe(null)

        // обмен идёт с пустым местом: подсказка зовёт его цветом второго места
        await p1.clickButton('взять карту')
        await p1.clickCard(4)
        await p1.clickButton('скинуть')
        expect(table.view('p1').phase).toBe(3)
        expect(p1.hint()).toBe('p1 выбирает карту для обмена с Красным')
        await p1.clickHand('topor')
        await p1.clickButton('положить карту на обмен')
        // за пустое место карту на обмен положил сервер по таймеру, и ход перешёл к этому месту
        await table.tick(35000)
        expect(table.view('p1').phase).toBe(1)
        expect(table.view('p1').currentPlayer).toBe(1)
        expect(p1.hint()).toBe('Красный должен взять карту')
        expect(table.screens.p4.hint()).toBe('Красный должен взять карту')
        // журнал зовёт пустое место тем же цветом — у каждого на экране, в том числе у вставшего
        const lines = (user: string) => table.screens[user].wrapper.findAll('.log .message').map((item) => item.text())
        for (const user of ['p1', 'p2', 'p3', 'p4']) {
            expect(lines(user).slice(-2), user).toEqual(['p1обменивается сКрасным', 'Красныйходит'])
        }
        // цвет место принесло в записи от сервера: строка написана тем же цветом
        expect(table.view('p1').gameLog.slice(-2)).toMatchObject([
            { action: 'obmen', actors: ['p1', null], actorColors: [null, 1] },
            { action: 'start-round', actors: [null], actorColors: [1] },
        ])
        // строка написана тем же цветом, что принесли записи: у p1 — его цвет, у пустого места — цвет стула
        const actorColors = (user: string) =>
            table.screens[user].wrapper.findAll('.log .message').slice(-2).map((item) => item.findAll('.actor').map((actor) => actor.attributes('style')))
        for (const user of ['p1', 'p2', 'p3', 'p4']) {
            expect(actorColors(user), user).toEqual([['color: var(--slot-color-0);', 'color: var(--slot-color-1);'], ['color: var(--slot-color-1);']])
        }
        // на экране p2 его прежнее место — кнопка «сесть» цветом этого места; p2 садится обратно через экран
        const seat = p2.freeSeat()
        expect(seat.attributes('data-slot-color')).toBe('1')
        const joins = p2.sent('players-join').length
        await seat.find('.join-seat').trigger('click')
        expect(p2.sent('players-join').slice(joins)).toEqual([[1]])
        expect(p1.hint()).toBe('p2 должен взять карту')
        // вернувшись, он снова назван ником, а его прежние строки остались цветом
        await p2.clickButton('взять карту')
        expect(lines('p1').slice(-2)).toEqual(['Красныйходит', 'p2берет карту'])
    }, 60000)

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

    it('сигнал конца таймера звучит за четверть до конца времени — только тому, кого ждут; выбранные карта и цель при нём не слетают', async () => {
        const table = await openTable(4, deckOf(['ognemet', 'viski', 'analiz', 'karantin']))
        await sitDown(table)
        const p1 = table.screens.p1
        const signals = (user: string) => table.signalsHeard(user)
        // взятие карты — 15 секунд: сигнал на 11,25 секунде. Ждут p1 — звучит только на его экране
        await table.tick(11200)
        expect(signals('p1')).toBe(0)
        await table.tick(100)
        expect(signals('p1')).toBe(1)
        expect(signals('p2')).toBe(0)
        expect(signals('p3')).toBe(0)
        expect(signals('p4')).toBe(0)
        expect(table.view('p1').phase).toBe(1)
        expect(table.view('p1').time).toBeLessThanOrEqual(3750)
        // в самом конце сигнала нет: он уже прозвучал
        await table.tick(3800)
        expect(table.view('p1').phase).toBe(2)
        expect(signals('p1')).toBe(1)

        // розыгрыш — 35 секунд: игрок выбрал карту и цель, сигнал их не снимает; другим игрокам он по-прежнему не адресован
        await p1.clickHand('ognemet')
        await p1.seatOf('p2').trigger('click')
        expect(p1.raisedCards()).toEqual([0])
        expect(p1.seatClasses('p2')).toContain('selected')
        await table.tick(26300)
        expect(signals('p1')).toBe(2)
        expect(signals('p2')).toBe(0)
        expect(signals('p3')).toBe(0)
        expect(signals('p4')).toBe(0)
        expect(p1.raisedCards()).toEqual([0])
        expect(p1.seatClasses('p2')).toContain('selected')
        await p1.clickButton('сыграть')
        expect(table.view('p1').action).toBe('ognemet')
    }, 60000)
})

describe('Сквозные: экран без сервера не рисуется', () => {
    it('пока комната не прислала состояние, экран пуст', async () => {
        const screen = await openScreen()
        expect(screen.wrapper.find('.game-screen').exists()).toBe(false)
        await screen.state()
        expect(screen.wrapper.find('.game-screen').exists()).toBe(true)
        closeScreens()
    })
})
