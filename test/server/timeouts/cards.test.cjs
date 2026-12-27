'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')
const { atPanic, current, target } = require('../panic/scenario.cjs')

afterEach(disposeGames)

const HANDS = {
    p2: ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'],
    p3: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p4: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p5: ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'],
    p6: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
}
const DECK = ['podozrenie', 'viski', 'glyadiPoStoronam', 'karantin', 'analiz', 'mimo']
// Партия, в которой ход p1 дошёл до розыгрыша и p1 сыграл одну карту.
const afterPlay = ({ hand, card, victim = 'p2', roles, count = 4 } = {}) => {
    const h = createGame()
    h.table(players(count))
    h.act('p1', 'set-promo', true, true, true)
    h.start()
    h.fresh({ hands: { ...HANDS, p1: [card, ...hand] }, roles, deck: DECK })
    h.toPlay()
    h.play('p1', card, victim)
    assert.equal(h.common().action, card)
    return h
}

test('Таймер: цель «Огнемёта» не успела — выбывает, обмен идёт дальше', () => {
    const h = afterPlay({ card: 'ognemet', hand: ['topor', 'viski', 'analiz'] })
    assert.equal(h.common().fullTimer, 35000)
    h.tick(35000)
    assert.equal(h.isAlive('p2'), false)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p3')
})

test('Таймер: цель «Некрономикона» и «Динамита» не успела — выбывает', () => {
    const necronomicon = afterPlay({ card: 'necronomicon', hand: ['topor', 'viski', 'analiz'], victim: 'p4', count: 6 })
    necronomicon.tick(35000)
    assert.equal(necronomicon.isAlive('p4'), false)

    const dynamite = afterPlay({ card: 'dynamite', hand: ['topor', 'viski', 'analiz'], victim: 'p3', count: 6 })
    dynamite.tick(35000)
    assert.equal(dynamite.isAlive('p3'), false)
})

test('Таймер: инициатор не выбрал, куда кинуть «Динамит», — бросок наугад, цель отвечает дальше', () => {
    const h = createGame().table(players(4))
    h.act('p1', 'set-promo', false, false, true)
    h.start()
    // Четверо в игре: цель «Динамита» — второй с обеих сторон, на обоих путях стоят двери.
    h.fresh({ hands: { p1: ['dynamite', 'topor', 'viski', 'analiz'] }, deck: DECK })
    h.toPlay()
    h.door('p1', 'p2')
    h.door('p3', 'p4')
    h.play('p1', 'dynamite', 'p3')
    // на выбор стороны — большой таймер хода
    assert.equal(h.common().fullTimer, 35000)
    h.tick(35000)
    // наугад: в тестах «случайный» выбор берёт первое из двух — бросок через левого соседа
    assert.equal(h.common().dynamiteChoice, null)
    assert.equal(h.hasDoor('p1', 'p2'), false)
    assert.equal(h.hasDoor('p3', 'p4'), true)
    // цель жива и получила свой таймер
    assert.equal(h.isAlive('p3'), true)
    assert.equal(h.common().waitMoveSlot, h.slot('p3'))
    h.tick(35000)
    assert.equal(h.isAlive('p3'), false)
    assert.equal(h.common().phase, 3)
})

test('Таймер: цель пересадки не успела — пересадка проходит', () => {
    const swap = afterPlay({ card: 'menyaemsyaMestami', hand: ['topor', 'viski', 'analiz'] })
    swap.tick(35000)
    assert.equal(swap.slot('p1'), 1)
    assert.equal(swap.slot('p2'), 0)
    assert.equal(swap.common().phase, 3)

    const run = afterPlay({ card: 'smativayUdochki', hand: ['topor', 'viski', 'analiz'], victim: 'p3' })
    run.tick(35000)
    assert.equal(run.slot('p1'), 2)
    assert.equal(run.slot('p3'), 0)
})

test('Таймер: чужую руку («Анализ», «Подозрение», «Лавкрафт») не закрыли — показ закрывается сам и идёт обмен', () => {
    for (const [card, victim, count] of [['analiz', 'p2', 4], ['podozrenie', 'p2', 4], ['lovecraft', 'p4', 6]]) {
        const h = afterPlay({ card, hand: ['topor', 'viski', 'analiz'], victim, count })
        assert.equal(h.common().fullTimer, 35000, card)
        h.tick(35000)
        assert.equal(h.view('p1').chekCards, null, card)
        assert.equal(h.common().action, null, card)
        assert.equal(h.common().phase, 3, card)
    }
})

test('Таймер: показ всем («Виски», «Уупс») закрывается сам через малый таймер и идёт обмен', () => {
    const viski = afterPlay({ card: 'viski', hand: ['topor', 'viski', 'analiz'] })
    assert.equal(viski.common().fullTimer, 15000)
    viski.tick(15000)
    assert.equal(viski.common().showAllHand, null)
    assert.equal(viski.common().phase, 3)

    const uups = atPanic('uups')
    uups.panic('p1')
    assert.equal(uups.common().fullTimer, 15000)
    uups.tick(15000)
    assert.equal(uups.common().showAllHand, null)
    assert.equal(uups.common().currentPanika, null)
    assert.equal(uups.common().phase, 3)
})

test('Таймер: показ всем на паузе идёт по малому таймеру, и полная длина шага — тоже он', () => {
    const viski = createGame()
    viski.table(players(4))
    viski.act('p1', 'set-promo', true, true, true)
    viski.start()
    viski.fresh({ hands: { ...HANDS, p1: ['viski', 'topor', 'viski', 'analiz'] }, deck: DECK })
    viski.toPlay()
    viski.act('p1', 'toggle-pause')
    viski.play('p1', 'viski', 'p2')
    assert.equal(viski.common().paused, true)
    assert.equal(viski.common().action, 'viski')
    assert.equal(viski.common().time, 15000)
    // Полная длина шага — единица, от которой экран рисует рамку. С длиной прошлого шага розыгрыша рамка
    // начиналась бы с 43 % круга.
    assert.equal(viski.common().fullTimer, 15000)
    viski.tick(15000)
    assert.equal(viski.common().showAllHand, null)

    const uups = atPanic('uups')
    uups.act('p1', 'toggle-pause')
    uups.panic('p1')
    assert.equal(uups.common().time, 15000)
    assert.equal(uups.common().fullTimer, 15000)
    uups.tick(15000)
    assert.equal(uups.common().showAllHand, null)
})

test('Таймер: на показе всем сигнал тот же — за четверть до конца малого таймера', () => {
    const viski = afterPlay({ card: 'viski', hand: ['topor', 'viski', 'analiz'] })
    // малый таймер — 15 секунд: сигнал на 11,25 секунде, показ ещё открыт
    viski.tick(11200)
    assert.equal(viski.common().timerEnds, 0)
    viski.tick(100)
    assert.equal(viski.common().timerEnds, 1)
    assert.notEqual(viski.common().showAllHand, null)
    viski.tick(3800)
    assert.equal(viski.common().showAllHand, null)
    assert.equal(viski.common().timerEnds, 1, 'в самом конце сигнал не повторяется')
})

test('Таймер: партия кончилась отказом цели, пока шёл её таймер, — таймер останавливается и в лобби сигнала не даёт', () => {
    const h = afterPlay({ card: 'ognemet', hand: ['topor', 'viski', 'analiz'], roles: { nechto: 'p2' } })
    h.ok('p2')
    assert.equal(h.common().winner, 'ebanati')
    h.tick(40000)
    assert.equal(h.game.room.time, 35000, 'время шага стоит')
    assert.equal(h.common().timerEnds, 0)
})

test('Таймер: на «Виски» нажали не все — показ закрывается сам, как и вовсе без нажатий', () => {
    const h = afterPlay({ card: 'viski', hand: ['topor', 'viski', 'analiz'] })
    h.seen('p2')
    h.seen('p3')
    h.tick(15000)
    assert.equal(h.common().showAllHand, null)
    assert.equal(h.common().action, null)
    assert.equal(h.common().phase, 3)
})

test('Таймер: «Страх» не подтверждён — ход заканчивается, обмена не было', () => {
    const h = atPanic('triChetyre', { hands: { p2: ['strah', 'analiz', 'viski', 'mimo'] } })
    h.act('p1', 'panic-action')
    h.put('p1', 'topor')
    h.act('p2', 'resolve-action', h.indexOf('p2', 'strah'))
    // подтверждение «Страха» ждёт большой таймер
    assert.equal(h.common().fullTimer, 35000)
    h.tick(35000)
    assert.equal(h.common().action, null)
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
    assert.equal(h.hand('p1').includes('topor'), true)
})

test('Таймер: «Упорство» — берётся «Нечто», если она попалась, иначе случайная', () => {
    const plain = createGame().table(players(4)).start()
    plain.fresh({ hands: { p1: ['uporstvo', 'topor', 'viski', 'analiz'] }, deck: ['podozrenie', 'strah', 'mimo', 'netUjSpasibo'] })
    plain.toPlay()
    plain.play('p1', 'uporstvo')
    plain.tick(35000)
    assert.deepEqual(plain.hand('p1'), ['topor', 'viski', 'analiz', 'podozrenie', 'strah'])
    assert.equal(plain.common().action, null)
    assert.equal(plain.common().phase, 2)

    const lucky = createGame().table(players(4)).start()
    lucky.fresh({ hands: { p1: ['uporstvo', 'topor', 'viski', 'analiz'] }, deck: ['podozrenie', 'mimo', 'nechto', 'netUjSpasibo'], roles: {} })
    lucky.toPlay()
    lucky.play('p1', 'uporstvo')
    lucky.tick(35000)
    assert.equal(lucky.isNechto('p1'), true)
})

test('Таймер: после «Мимо!» молчащий следующий игрок меняется случайной картой', () => {
    const h = createGame().table(players(4)).start()
    h.fresh({ hands: { p2: ['mimo', 'analiz', 'viski', 'uups'] } })
    h.toExchange()
    h.put('p1', 'topor')
    h.respond('p2', 'mimo')
    assert.equal(h.userAt(h.common().target), 'p3')
    h.tick(35000)
    assert.equal(h.common().phase, 1)
    assert.equal(h.hand('p1').length, 4)
    assert.equal(h.hand('p3').length, 4)
    assert.equal(h.hand('p1').includes('topor'), false)
})

test('Таймер: «Страх» против «Давай дружить» — отказ подтверждается сам, идёт обычный обмен', () => {
    const h = atPanic('davaiDrujit', { hands: { p3: ['strah', 'karantin', 'smativayUdochki', 'mimo'] } })
    h.panic('p1', { target: 'p3', index: 0 })
    h.act('p3', 'resolve-action', h.indexOf('p3', 'strah'))
    assert.equal(h.common().action, 'strah')
    h.tick(35000)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().action, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
})

test('Таймер: «Соблазн» — карты выбираются случайные, ход заканчивается', () => {
    const h = afterPlay({ card: 'soblazn', hand: ['topor', 'viski', 'analiz'], victim: 'p3' })
    h.tick(35000)
    assert.equal(h.common().isObmenReady, true)
    h.tick(35000)
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
    assert.equal(h.hand('p3').includes('topor'), true)
    assert.equal(h.hand('p1')[0], HANDS.p3[0])
})
