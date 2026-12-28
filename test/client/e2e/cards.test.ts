import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { soundNames } from '../kit/fake-socket'
import { players, Screen } from '../kit/screen'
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
}
// Значки ролей на месте игрока.
const marks = (screen: Screen, name: string) =>
    screen
        .seatOf(name)
        .findAll('img.status-mark')
        .map((image) => image.attributes('src'))
const seatOf = (screen: Screen, name: string) => screen.seatOf(name)

// Включить промокарту через меню хоста.
async function enablePromo(screen: Screen, name: string) {
    await screen.clickIcon('library_add')
    const button = screen.wrapper.get('.promo-popup').findAll('.card-btn').find((item) => item.text() === name)
    if (!button) throw new Error(`промокарты «${name}» нет в меню`)
    await button.trigger('click')
}

describe('Сквозные: карты через экран', () => {
    it('«Динамит» через экран: цель — вторая с обеих сторон, инициатор выбирает, через кого летит бросок, цель соглашается на смерть', async () => {
        const table = await openTable(4, deckOf(['dynamite', 'topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo']))
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        const p3 = table.screens.p3
        await enablePromo(p1, 'Динамит')
        await sitDown(table)
        // Дверь между p1 и его соседом по часовой стоит с начала партии: в настоящей игре её ставит карта.
        table.game.room.dveri.push(0)

        await p1.clickButton('взять карту')
        await p1.clickHand('dynamite')
        await seatOf(p1, 'p3').trigger('click')
        await p1.clickButton('сыграть')

        expect(table.view('p1').dveriClient[0].next).toBe(true)
        expect(p1.buttons()).toEqual(expect.arrayContaining(['кинуть по часовой', 'кинуть против часовой']))
        expect(p1.hint()).toContain('p1 выбирает, куда кинуть «Динамит»')
        // цель ждёт, пока идёт выбор; у остальных кнопок выбора нет
        expect(p3.hint()).toContain('p1 выбирает, куда кинуть «Динамит»')
        expect(p3.buttons()).not.toContain('пас')
        expect(p2.buttons()).not.toContain('кинуть по часовой')

        await p1.clickButton('кинуть по часовой')

        expect(table.game.room.dveri).toEqual([])
        expect(table.view('p1').dveriClient[0].next).toBe(false)
        expect(p1.buttons()).not.toContain('кинуть по часовой')
        expect(p3.hint()).toContain('p3 соглашается на смерть')
        await p3.clickButton('пас')

        expect(table.hand('p3')).toEqual([])
        expect(marks(p1, 'p3')).toEqual(['/nechto/img/dead.png'])
        expect(table.view('p1').phase).toBe(3)
    })

    // Игроки, на чьих местах горит рамка таймера: партия ждёт их действия.
    const awaitedOn = (screen: Screen) => players(4).filter((name) => screen.seatOf(name).find('.timer').exists())

    it('«Виски» через экран: остальные живые нажали «ок» — показ закрылся сразу и начался обмен; у показавшего ни кнопки, ни рамки таймера', async () => {
        const table = await openTable(4, deckOf(['viski', 'topor', 'analiz', 'karantin', 'strah', 'mimo']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        const p3 = table.screens.p3
        const p4 = table.screens.p4
        await p1.clickButton('взять карту')
        await p1.clickHand('viski')
        await p1.clickButton('сыграть')

        expect(p2.shownIds()).toEqual(p1.handIds())
        expect(table.view('p2').fullTimer).toBe(15000)
        // ждут остальных: рамка таймера на их местах, на месте показавшего её нет
        expect(awaitedOn(p1)).toEqual(['p2', 'p3', 'p4'])
        // как и у других просмотров, кнопка «ок» появляется не сразу
        expect(p2.buttons()).not.toContain('ок')
        await table.tick(1100)
        expect(p2.buttons()).toContain('ок')
        // показавший свою руку ждёт остальных: подтверждать ему нечего
        expect(p1.buttons()).not.toContain('ок')

        // нажали не все — показ держится; у нажавших кнопки больше нет и рамка таймера ушла
        for (const user of [p2, p3]) {
            await user.clickButton('ок')
            expect(user.buttons()).not.toContain('ок')
            expect(p4.shownIds()).toHaveLength(4)
        }
        expect(awaitedOn(p4)).toEqual(['p4'])
        await p4.clickButton('ок')

        expect(p4.shownIds()).toEqual([])
        expect(table.view('p1').phase).toBe(3)
        expect(p1.hint()).toContain('p1 выбирает карту для обмена с p2')
    })

    it('«Виски» через экран: сигнал конца таймера слышат те, кто ещё не нажал «ок», — показавший его не слышит', async () => {
        const table = await openTable(4, deckOf(['viski', 'topor', 'analiz', 'karantin', 'strah', 'mimo']))
        await sitDown(table)
        const p1 = table.screens.p1
        await p1.clickButton('взять карту')
        await p1.clickHand('viski')
        await p1.clickButton('сыграть')
        const signals = (user: string) => table.signalsHeard(user)
        await table.tick(1100)
        await table.screens.p2.clickButton('ок')

        // малый таймер — 15 секунд: сигнал на 11,25 секунде. p1 показывает руку, p2 уже нажал — им он не адресован
        await table.tick(11300)
        expect(signals('p3')).toBe(1)
        expect(signals('p4')).toBe(1)
        expect(signals('p1')).toBe(0)
        expect(signals('p2')).toBe(0)
        // в самом конце сигнала нет: он уже прозвучал
        await table.tick(3700)
        expect(table.view('p1').phase).toBe(3)
        expect(signals('p3')).toBe(1)
        expect(signals('p4')).toBe(1)
    }, 60000)

    it('«Уупс» через экран: остальные живые нажали «ок» — показ закрылся сразу и начался обмен; у показавшего ни кнопки, ни рамки таймера', async () => {
        // p1 берёт «Уупс» семнадцатой картой колоды: шестнадцать уходят в стартовые руки.
        const quiet = ['analiz', 'topor', 'viski', 'strah']
        const table = await openTable(4, deckOf([...quiet, ...quiet, ...quiet, ...quiet, 'uups', 'karantin']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        const p3 = table.screens.p3
        const p4 = table.screens.p4

        await p1.clickButton('взять карту')
        expect(table.view('p1').currentPanika.id).toBe('uups')
        // p1 показывает руку; кнопку показа нажимаем командой напрямую — здесь проверяется «ок».
        table.act('p1', 'panic-action')
        await table.tick(0)
        expect(p2.shownIds()).toEqual(p1.handIds())
        expect(table.view('p2').fullTimer).toBe(15000)
        expect(awaitedOn(p2)).toEqual(['p2', 'p3', 'p4'])
        await table.tick(1100)
        expect(p2.buttons()).toContain('ок')
        // показавший свою руку ждёт остальных: подтверждать ему нечего
        expect(p1.buttons()).not.toContain('ок')

        // нажали не все — показ держится; у нажавших кнопки больше нет и рамка таймера ушла
        for (const user of [p2, p3]) {
            await user.clickButton('ок')
            expect(user.buttons()).not.toContain('ок')
            expect(p4.shownIds()).toHaveLength(4)
        }
        expect(awaitedOn(p4)).toEqual(['p4'])
        await p4.clickButton('ок')

        expect(p4.shownIds()).toEqual([])
        expect(table.view('p1').phase).toBe(3)
        expect(p4.hint()).toContain('p1 выбирает карту для обмена с p2')
    })

    it('«Время признаний» через экран: карты показаны — «ок» и рамка таймера у остальных живых, у показавшего их нет; круг идёт, пока все не покажут', async () => {
        // p2 берёт «Время признаний» восемнадцатой картой колоды: шестнадцать уходят в стартовые руки, семнадцатую берёт p1.
        const hands = ['topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo', 'netUjSpasibo', 'glyadiPoStoronam']
        const table = await openTable(4, deckOf([...hands, ...hands, 'analiz', 'vremyaPriznaniy']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        const p3 = table.screens.p3
        const p4 = table.screens.p4
        // p1 меняется картой с p2, ход переходит к p2 — он вытянул «Время признаний» и первым начинает круг
        await p1.clickButton('взять карту')
        await p1.clickCard(4)
        await p1.clickButton('скинуть')
        await p1.clickCard(0)
        await p1.clickButton('положить карту на обмен')
        await p2.clickCard(0)
        await p2.clickButton('положить карту на обмен')
        await p2.clickButton('взять карту')
        expect(table.view('p1').currentPanika.id).toBe('vremyaPriznaniy')
        await p2.clickButton('сыграть панику')
        // карты показывает ходящий: пока он их не показал, ждут его одного
        expect(awaitedOn(p1)).toEqual(['p2'])
        // полученная в обмене карта торчит только у того, кто карты сейчас не выбирает
        expect(p1.raisedCards()).toEqual([0])
        expect(p2.raisedCards()).toEqual([])
        for (const index of [0, 1, 2, 3]) await p2.clickCard(index)
        await p2.clickButton('показать карты')

        expect(p3.shownIds()).toEqual(p2.handIds())
        // ждут остальных: рамка таймера на их местах, на месте показавшего её нет
        expect(awaitedOn(p2)).toEqual(['p1', 'p3', 'p4'])
        await table.tick(1100)
        // показавший свои карты ждёт остальных: подтверждать ему нечего
        expect(p2.buttons()).not.toContain('ок')
        for (const user of [p1, p3, p4]) expect(user.buttons(), user.user).toContain('ок')

        // нажали не все — показ держится; у нажавших кнопки больше нет и рамка таймера ушла
        for (const user of [p3, p4]) {
            await user.clickButton('ок')
            expect(user.buttons()).not.toContain('ок')
            expect(p1.shownIds()).toHaveLength(4)
        }
        expect(awaitedOn(p4)).toEqual(['p1'])
        await p1.clickButton('ок')

        // последний нажал — показ закрылся, и круг перешёл к p3: карты показывает он, у p2 кнопок больше нет
        expect(p1.shownIds()).toEqual([])
        expect(table.view('p1').vremyaPriznaniySlot).toBe(2)
        expect(awaitedOn(p1)).toEqual(['p3'])
        expect(p2.buttons()).not.toContain('ок')
        expect(p2.buttons()).not.toContain('показать карты')
        expect(p3.buttons()).toEqual(expect.arrayContaining(['пас', 'показать карты']))
        // p1 ещё не показывал: его пришедшая из обмена карта так и торчит
        expect(p1.raisedCards()).toEqual([0])
        await p3.clickButton('пас')
        await p4.clickButton('пас')
        // круг дошёл до p1 — карты выбирает он, и подсветка погасла сама
        expect(table.view('p1').vremyaPriznaniySlot).toBe(0)
        expect(awaitedOn(p1)).toEqual(['p1'])
        expect(p1.raisedCards()).toEqual([])
        expect(p1.buttons()).toEqual(expect.arrayContaining(['пас', 'показать карты']))
    }, 60000)

    it('Нечто передаёт «Заражение» через экран: значок человека на соседе сменился значком заражённого', async () => {
        const table = await openTable(4, deckOf(['nechto', ['zarajenie', 1], 'topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        const p3 = table.screens.p3
        expect(marks(p1, 'p1')).toEqual(['/nechto/img/nechto.png'])
        // человек видит значок человека только на своём месте: кто Нечто, он не знает
        expect(marks(p2, 'p2')).toEqual(['/nechto/img/survivor.png'])
        expect(marks(p2, 'p1')).toEqual([])
        expect(marks(p2, 'p3')).toEqual([])

        await p1.clickButton('взять карту')
        await p1.clickCard(4)
        await p1.clickButton('скинуть')
        expect(table.view('p1').phase).toBe(3)
        await p1.clickHand('z1')
        await p1.clickButton('положить карту на обмен')
        await p2.clickHand('karantin')
        await p2.clickButton('положить карту на обмен')

        expect(marks(p2, 'p2')).toEqual(['/nechto/img/infected.png'])
        expect(p2.text).toContain('Вас заразили')
        expect(marks(p1, 'p2')).toEqual(['/nechto/img/infected.png'])
        // другой человек по-прежнему видит только себя
        expect(marks(p3, 'p2')).toEqual([])
        expect(marks(p3, 'p3')).toEqual(['/nechto/img/survivor.png'])
        expect(p1.handIds()).toContain('karantin')
        expect(p2.handIds()).toContain('z1')
    })

    it('умерший заражённый через экран: Нечто видит его «мёртвым заражённым» ещё в партии, человек — просто выбывшим, он сам — «мёртвым заражённым»', async () => {
        // «Огнемёт» — первая карта третьего игрока: он сыграет его на второго.
        const table = await openTable(4, deckOf(['nechto', ['zarajenie', 1], 'topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo', 'ognemet']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        const p3 = table.screens.p3
        // p1 — Нечто: заражает p2 при обмене
        await p1.clickButton('взять карту')
        await p1.clickCard(4)
        await p1.clickButton('скинуть')
        await p1.clickHand('z1')
        await p1.clickButton('положить карту на обмен')
        await p2.clickHand('karantin')
        await p2.clickButton('положить карту на обмен')
        expect(marks(p1, 'p2')).toEqual(['/nechto/img/infected.png'])

        // ход p2: обмен с p3, у которого «Огнемёт»
        await p2.clickButton('взять карту')
        await p2.clickCard(4)
        await p2.clickButton('скинуть')
        await p2.clickCard(0)
        await p2.clickButton('положить карту на обмен')
        await p3.clickCard(1)
        await p3.clickButton('положить карту на обмен')

        // ход p3: «Огнемёт» на p2, тот соглашается на смерть
        await p3.clickButton('взять карту')
        await p3.clickHand('ognemet')
        await seatOf(p3, 'p2').trigger('click')
        await p3.clickButton('сыграть')
        await p2.clickButton('пас')

        expect(table.view('p1').umerSlots).toEqual([1])
        expect(table.view('p1').phase).toBe(3)
        expect(marks(p1, 'p2')).toEqual(['/nechto/img/deadInfected.png'])
        expect(marks(p3, 'p2')).toEqual(['/nechto/img/dead.png'])
        // сам умерший видит себя «мёртвым заражённым», а кто Нечто — по-прежнему нет
        expect(marks(p2, 'p2')).toEqual(['/nechto/img/deadInfected.png'])
        expect(marks(p2, 'p1')).toEqual([])
    })

    it('«Огнемёт» через экран: цель спасается «Никакого шашлыка!»', async () => {
        const table = await openTable(4, deckOf(['ognemet', 'topor', 'viski', 'analiz', 'nikakogoShahlika', 'karantin', 'strah', 'mimo']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        await p1.clickButton('взять карту')
        await p1.clickHand('ognemet')
        await seatOf(p1, 'p2').trigger('click')
        await p1.clickButton('сыграть')

        expect(p2.hint()).toContain('p2 отказывается или соглашается на смерть')
        expect(p2.buttons()).toEqual(expect.arrayContaining(['пас', 'сыграть']))
        await p2.clickHand('nikakogoShahlika')
        await p2.clickButton('сыграть')

        expect(p2.handIds()).toHaveLength(4)
        expect(p2.handIds()).not.toContain('nikakogoShahlika')
        // спасшийся остаётся человеком — значок человека при нём
        expect(marks(p2, 'p2')).toEqual(['/nechto/img/survivor.png'])
        expect(table.view('p1').phase).toBe(3)
        expect(p1.hint()).toContain('p1 выбирает карту для обмена с p2')
    })

    it('«Огнемёт» через экран: цель промолчала по таймеру и выбыла', async () => {
        const table = await openTable(4, deckOf(['ognemet', 'topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo']))
        await sitDown(table)
        const p1 = table.screens.p1
        await p1.clickButton('взять карту')
        await p1.clickHand('ognemet')
        await seatOf(p1, 'p2').trigger('click')
        await p1.clickButton('сыграть')
        await table.tick(35000)
        expect(table.hand('p2')).toEqual([])
        expect(marks(p1, 'p2')).toEqual(['/nechto/img/dead.png'])
        expect(table.view('p1').phase).toBe(3)
        expect(p1.hint()).toContain('p1 выбирает карту для обмена с p3')
    }, 60000)

    it('«Упорство» через экран: пока карта из трёх не выбрана, клик по карте руки не даёт кнопок; после выбора кнопки возвращаются', async () => {
        // «Упорство» — первая карта p1. За шестнадцатью картами рук лежат взятая им карта и три, которые «Упорство» тянет
        // из колоды: «Страх», «Виски» и «Мимо».
        const quiet = ['analiz', 'topor', 'strah', 'mimo']
        const table = await openTable(4, deckOf(['uporstvo', ...quiet.slice(0, 3), ...quiet, ...quiet, ...quiet, 'karantin', 'strah', 'viski', 'mimo']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        await p1.clickButton('взять карту')
        await p1.clickHand('uporstvo')
        await p1.clickButton('сыграть')

        expect(table.view('p1').action).toBe('uporstvo')
        expect(p1.hint()).toContain('p1 выбирает карту')
        expect(p1.shownIds()).toEqual(['strah', 'viski', 'mimo'])
        // сыгранная карта ушла из руки: в руке четыре, и выбрать нужно из трёх показанных
        expect(p1.handIds()).toEqual(['analiz', 'topor', 'strah', 'karantin'])
        await p1.clickCard(0)
        expect(p1.buttons()).not.toContain('сыграть')
        expect(p1.buttons()).not.toContain('скинуть')
        // остальным в это время тоже нечего играть из руки
        for (const other of [p2, table.screens.p3, table.screens.p4]) {
            await other.clickCard(0)
            expect(other.buttons(), other.user).not.toContain('сыграть')
            expect(other.buttons(), other.user).not.toContain('скинуть')
        }

        await p1.wrapper.findAll('.shown-cards .selectable')[1].trigger('click')
        expect(p1.handIds()).toEqual(['analiz', 'topor', 'strah', 'karantin', 'viski'])
        expect(table.view('p1').action).toBe(null)
        // рука снова полная — в тот же ход играется следующая карта
        await p1.clickCard(4)
        expect(p1.buttons()).toEqual(expect.arrayContaining(['сыграть', 'скинуть']))
        await p1.clickButton('сыграть')
        expect(table.view('p1').action).toBe('viski')
        expect(p1.handIds()).toEqual(['analiz', 'topor', 'strah', 'karantin'])
    })

    it('пересадка через экран: игроки поменялись местами на всех экранах', async () => {
        const table = await openTable(4, deckOf(['menyaemsyaMestami', 'topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo', 'glyadiPoStoronam']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        expect(p1.whereIs('p1')).toBe('top#0')
        expect(p1.whereIs('p2')).toBe('top#1')

        await p1.clickButton('взять карту')
        await p1.clickHand('menyaemsyaMestami')
        await seatOf(p1, 'p2').trigger('click')
        await p1.clickButton('сыграть')
        expect(p2.hint()).toContain('p2 отказывается или соглашается на смену мест')
        await p2.clickButton('пас')

        for (const user of Object.keys(table.screens)) {
            expect(table.screens[user].whereIs('p1'), user).toBe('top#1')
            expect(table.screens[user].whereIs('p2'), user).toBe('top#0')
        }
        expect(table.game.room.playerSlots.slice(0, 2)).toEqual(['p2', 'p1'])
        expect(p1.hint()).toContain('p1 выбирает карту для обмена с p3')
    })

    it('пересадка через экран: цвет остаётся у игрока; когда он встаёт, его стул и подсказка зовут его цветом', async () => {
        const table = await openTable(4, deckOf(['menyaemsyaMestami', 'topor', 'viski', 'analiz', 'karantin', 'strah', 'mimo', 'glyadiPoStoronam']))
        await sitDown(table)
        const p1 = table.screens.p1
        const p2 = table.screens.p2
        const named = (screen: Screen, name: string) => screen.wrapper.findAll('.log .actor').filter((actor) => actor.text() === name)
        const colors = (screen: Screen) => [screen.seatColor('p1'), screen.seatColor('p2')]
        // p1 — розовый, p2 — красный: цвет игрока на партию — место, где он начал
        for (const user of Object.keys(table.screens)) expect(colors(table.screens[user]), user).toEqual(['var(--slot-color-0)', 'var(--slot-color-1)'])

        await p1.clickButton('взять карту')
        await p1.clickHand('menyaemsyaMestami')
        await seatOf(p1, 'p2').trigger('click')
        await p1.clickButton('сыграть')
        await p2.clickButton('пас')
        // p1 переехал на красное место, p2 — на розовое: стулья и имена в журнале остались цвета игроков
        expect(table.view('p1').slotColors.slice(0, 2)).toEqual([1, 0])
        for (const user of Object.keys(table.screens)) {
            const screen = table.screens[user]
            expect(colors(screen), user).toEqual(['var(--slot-color-0)', 'var(--slot-color-1)'])
            for (const [name, color] of [
                ['p1', 0],
                ['p2', 1],
            ]) {
                const actors = named(screen, name)
                expect(actors.length, user).toBeGreaterThan(0)
                for (const actor of actors) expect(actor.attributes('style'), `${user}: ${name}`).toBe(`color: var(--slot-color-${color});`)
            }
        }

        // хост снял замок мест, и p1 встал в зрители через экран: партия продолжает ходить по его месту
        await p1.clickIcon('lock_outline')
        await p1.wrapper.get('.spectators-list').trigger('click')
        expect(table.view('p2').playerSlots[1]).toBe(null)
        // его пустой стул на красном месте остался розовым — и кнопка «сесть» на нём, и имя в журнале
        expect(p2.seatAt('top#1').text()).toContain('сесть')
        expect(p2.seatColorAt('top#1')).toBe('var(--slot-color-0)')
        for (const actor of named(p2, 'p1')) expect(actor.attributes('style')).toBe('color: var(--slot-color-0);')
        // подсказка зовёт пустое место розовым — цветом игрока, а не красным — цветом самого места
        expect(p2.hint()).toBe('Розовый выбирает карту для обмена с p3')

        // партия прервана: в лобби каждый стул снова цвета своей позиции
        table.act('p1', 'abort-game')
        await table.tick(0)
        expect(table.view('p2').phase).toBe(0)
        expect([p2.seatColor('p2'), p2.seatColor('p3'), p2.seatColor('p4')]).toEqual([0, 2, 3].map((slot) => `var(--slot-color-${slot})`))
    })

    it('пересадка Нечто, стоящего в карантине: «стал Нечто» не звучит заново, карантин — только настоящим шагом', async () => {
        // p1 — Нечто: карта «Нечто» у него в стартовой руке. «Убирайся прочь» лежит сразу за стартовыми руками.
        const quiet = ['analiz', 'topor', 'viski', 'strah']
        const table = await openTable(4, deckOf(['nechto', ...quiet, ...quiet, ...quiet, ...quiet.slice(0, 3), 'ubiraysyaProch', 'karantin']))
        await sitDown(table)
        const p1 = table.screens.p1
        // p1 стоит в карантине на два шага: в настоящей партии его туда ставит карта «Карантин», здесь — напрямую
        table.game.room.karantin[0] = 2
        await p1.clickButton('взять карту')
        expect(table.view('p1').currentPanika.id).toBe('ubiraysyaProch')

        // p1 переезжает на место p3. Команду шлём напрямую: здесь проверяются звуки после пересадки.
        const heard = soundNames().length
        table.act('p1', 'panic-action', 2, null, null, null, null)
        await vi.advanceTimersByTimeAsync(0)
        expect(table.game.room.playerSlots.slice(0, 4)).toEqual(['p3', 'p2', 'p1', 'p4'])
        // карантин уехал вместе с p1 и тут же отсчитал шаг: «Убирайся прочь» заканчивается обменом,
        // а обмен при неполной руке проходит сам
        expect(table.view('p1').karantin).toEqual({ 2: 1 })

        // Звуки записывают экраны всех игроков. «Стал Нечто» уже звучал у p1 на старте партии — после пересадки
        // его нет; пересадку слышит каждый, шаг карантина — каждый по одному разу. Щелчки журнала и звук начала
        // чужого хода — не его: ход перешёл к следующему игроку.
        const sounds = soundNames().slice(heard)
        expect(sounds).not.toContain('nechto.mp3')
        expect(sounds.filter((name) => name === 'swapSeats.mp3')).toHaveLength(4)
        expect(sounds.filter((name) => name === 'karantin.mp3')).toHaveLength(4)
    })

    it('Нечто меняется местами с заражённым: ни «стал Нечто», ни заражение не звучат', async () => {
        // p1 — Нечто: карта «Нечто» у него в стартовой руке. «Убирайся прочь» лежит сразу за стартовыми руками.
        const quiet = ['analiz', 'topor', 'viski', 'strah']
        const table = await openTable(4, deckOf(['nechto', ...quiet, ...quiet, ...quiet, ...quiet.slice(0, 3), 'ubiraysyaProch']))
        await sitDown(table)
        // p3 (место 2) заражён: в настоящей партии его заражает карта «Заражение», здесь — напрямую
        table.game.state.zarajennie.push(2)
        await table.screens.p1.clickButton('взять карту')
        expect(table.view('p1').currentPanika.id).toBe('ubiraysyaProch')
        // роли разошлись по экранам вместе с взятием карты: Нечто видит заражённого на месте 2
        expect(table.last.p1['player-state']).toMatchObject({ nechto: 0, zarajennie: [2] })

        // p1 переезжает на место p3, p3 — на прежнее место Нечто. Команду шлём напрямую: проверяются звуки после пересадки.
        const heard = soundNames().length
        // По сети общее состояние и личное приходят разными сообщениями, и экран успевает прореагировать на промежуточное:
        // место уже новое, роли ещё прежние. Подпорка доставляет оба сообщения за один шаг, поэтому здесь каждое
        // сообщение уходит на экраны отдельным шагом — снимок на момент отправки, как по сети.
        const deliver = table.platform.userRegistry.send
        const queued: (() => void)[] = []
        table.platform.userRegistry.send = (target: unknown, event: string, data: unknown) => {
            const copy = JSON.parse(JSON.stringify(data))
            queued.push(() => deliver(target, event, copy))
        }
        table.act('p1', 'panic-action', 2, null, null, null, null)
        table.platform.userRegistry.send = deliver
        for (const send of queued) {
            send()
            await vi.advanceTimersByTimeAsync(0)
        }
        expect(table.game.room.playerSlots.slice(0, 4)).toEqual(['p3', 'p2', 'p1', 'p4'])
        expect(table.game.state.zarajennie).toEqual([0])
        expect(table.game.state.nechto).toBe(2)

        // В общем сообщении p1 уже на месте, где в прежних ролях стоял заражённый, а p3 — на месте Нечто. Звуки записывают
        // экраны всех игроков: ни один не услышал ни заражения, ни «стал Нечто»; пересадку слышит каждый.
        const sounds = soundNames().slice(heard)
        expect(sounds).not.toContain('nechto.mp3')
        expect(sounds).not.toContain('zarajenie.mp3')
        expect(sounds.filter((name) => name === 'swapSeats.mp3')).toHaveLength(4)
    })
})
