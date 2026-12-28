'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { atPanic, current, target, shown } = require('./scenario.cjs')
const { createGame, disposeGames, players, withInfections, LETHAL_INFECTIONS_VARIANTS } = require('../../kit/game.cjs')

afterEach(disposeGames)

test('«Давай дружить»: обмен одной картой с любым игроком не на карантине, затем обычный обмен', () => {
    const h = atPanic('davaiDrujit')
    h.panic('p1', { target: 'p3', index: 0 })
    assert.equal(h.userAt(h.common().target), 'p3')
    assert.equal(h.common().isObmenReady, true)
    assert.equal(h.common().waitMoveSlot, h.slot('p3'))
    h.panic('p3', { index: 2 })
    assert.deepEqual(h.hand('p1'), ['smativayUdochki', 'analiz', 'topor', 'viski'])
    assert.deepEqual(h.hand('p3'), ['podozrenie', 'karantin', 'podozrenie', 'strah'])
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
})

test('«Давай дружить»: цель на карантине — обмена нет, идёт обычный', () => {
    const h = atPanic('davaiDrujit')
    h.quarantine('p3')
    h.panic('p1', { target: 'p3', index: 0 })
    assert.deepEqual(h.hand('p1'), ['podozrenie', 'analiz', 'topor', 'viski'])
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
})

test('«Давай дружить»: Нечто заражает через этот обмен', () => {
    const h = atPanic('davaiDrujit', { hands: { p1: [['zarajenie', 1], 'analiz', 'topor', 'viski'] }, roles: { nechto: 'p1' } })
    h.panic('p1', { target: 'p3', index: 0 })
    h.panic('p3', { index: 2 })
    assert.equal(h.isInfected('p3'), true)
})

test('«Давай дружить»: после первого обмена сразу второй — ходящий снова выбирает карту, отметки у него нет; у партнёра по «Панике» осталась', () => {
    const h = atPanic('davaiDrujit')
    h.panic('p1', { target: 'p3', index: 0 })
    h.panic('p3', { index: 2 })
    // первый обмен завершён, и сразу начался обычный обмен p1 с соседом: у p1 отметки нет, у p3 — карта из первого обмена
    assert.equal(h.view('p1').receivedCard, null)
    assert.deepEqual(h.view('p3').receivedCard, { index: 2, exchange: 1 })
    assert.equal(h.view('p2').receivedCard, null)

    // обычный обмен после «Паники»: p1 меняется с соседом p2
    h.put('p1', 'smativayUdochki')
    h.answer('p2', 'analiz')
    assert.deepEqual(h.hand('p1'), ['analiz', 'analiz', 'topor', 'viski'])
    assert.deepEqual(h.hand('p2'), ['smativayUdochki', 'viski', 'glyadiPoStoronam', 'mimo'])
    assert.deepEqual(h.view('p1').receivedCard, { index: 0, exchange: 2 })
    assert.deepEqual(h.view('p2').receivedCard, { index: 0, exchange: 2 })
    // у партнёра по «Панике» осталась отметка его обмена
    assert.deepEqual(h.view('p3').receivedCard, { index: 2, exchange: 1 })
})

// Смертельное число карт зависит от фичафлага модуля. Оба варианта прогоняются одними тестами.
for (const { deathFromThreeInfections, lethal, cards } of LETHAL_INFECTIONS_VARIANTS) {
    const flag = deathFromThreeInfections ? 'фичафлаг включён' : 'фичафлаг выключен'

    test(`«Давай дружить» (${flag}, смерть с ${cards} карт): взявший от Нечто смертельную карту «Заражение» выбывает сразу и до обычного обмена не доживает`, () => {
        const h = atPanic('davaiDrujit', {
            settings: { deathFromThreeInfections },
            hands: { p1: [['zarajenie', 0], 'analiz', 'topor', 'viski'], p2: withInfections(lethal - 1, 'strah') },
            roles: { nechto: 'p1' },
        })
        h.panic('p1', { target: 'p2', index: 0 })
        h.panic('p2', { index: h.indexOf('p2', 'strah') })
        assert.equal(h.isAlive('p2'), false)
        assert.deepEqual(h.game.state.umerZarajennim, [h.slot('p2')])
        assert.equal(h.common().phase, 1, 'ход закончился без обычного обмена')
        assert.equal(current(h), 'p3')
        assert.deepEqual(h.hand('p1'), ['strah', 'analiz', 'topor', 'viski'])
    })

    test(`«Давай дружить» (${flag}, смерть с ${cards} карт): ходящий, взявший от Нечто смертельную карту «Заражение», выбывает`, () => {
        const offered = 'topor'
        const h = atPanic('davaiDrujit', {
            settings: { deathFromThreeInfections },
            hands: { p1: withInfections(lethal - 1, offered), p2: [['zarajenie', 5], 'viski', 'glyadiPoStoronam', 'mimo'] },
            roles: { nechto: 'p2' },
        })
        h.panic('p1', { target: 'p2', index: h.indexOf('p1', offered) })
        h.panic('p2', { index: 0 })
        assert.equal(h.isAlive('p1'), false)
        assert.deepEqual(h.game.state.umerZarajennim, [h.slot('p1')])
        assert.equal(h.common().phase, 1)
        assert.equal(current(h), 'p2')
    })
}

test('«Давай дружить»: отказ «Страхом» всё равно ведёт к обычному обмену', () => {
    const h = atPanic('davaiDrujit', { hands: { p3: ['strah', 'karantin', 'smativayUdochki', 'mimo'] } })
    h.panic('p1', { target: 'p3', index: 0 })
    h.respond('p3', 'strah')
    assert.deepEqual(shown(h, 'p3'), ['podozrenie'])
    h.ok('p3')
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
    assert.deepEqual(h.hand('p1'), ['podozrenie', 'analiz', 'topor', 'viski'])
    assert.equal(h.hand('p3').length, 4)
})

test('«Давай дружить»: отказ «Нет уж спасибо!» всё равно ведёт к обычному обмену', () => {
    const h = atPanic('davaiDrujit', { hands: { p3: ['netUjSpasibo', 'karantin', 'smativayUdochki', 'mimo'] } })
    h.panic('p1', { target: 'p3', index: 0 })
    h.respond('p3', 'netUjSpasibo')
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
})

const CHAIN = {
    p1: ['topor', 'analiz', 'viski', 'mimo'],
    p2: ['ognemet', 'analiz', 'viski', 'mimo'],
    p3: ['karantin', 'analiz', 'viski', 'mimo'],
    p4: ['strah', 'analiz', 'viski', 'mimo'],
}
const rest = (user) => CHAIN[user].slice(1)

test('«Цепная реакция»: все одновременно передали одну карту следующему, обычного обмена нет', () => {
    const h = atPanic('tsepnayaReaksia', { hands: CHAIN })
    for (const user of ['p1', 'p2', 'p3']) {
        h.panic(user, { index: 0 })
        assert.deepEqual(h.hand(user), CHAIN[user], `${user}: до готовности всех карты не переходят`)
    }
    assert.equal(h.common().currentPanika.id, 'tsepnayaReaksia')
    h.panic('p4', { index: 0 })
    assert.deepEqual(h.hand('p1'), [...rest('p1'), 'strah'])
    assert.deepEqual(h.hand('p2'), [...rest('p2'), 'topor'])
    assert.deepEqual(h.hand('p3'), [...rest('p3'), 'ognemet'])
    assert.deepEqual(h.hand('p4'), [...rest('p4'), 'karantin'])
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
})

test('«Цепная реакция»: Нечто заражает следующего', () => {
    const h = atPanic('tsepnayaReaksia', { hands: { ...CHAIN, p1: [['zarajenie', 7], 'analiz', 'viski', 'mimo'] }, roles: { nechto: 'p1' } })
    for (const user of ['p1', 'p2', 'p3', 'p4']) h.panic(user, { index: 0 })
    assert.equal(h.isInfected('p2'), true)
    assert.equal(h.isInfected('p3'), false)
})

test('«Цепная реакция»: отказаться нельзя, карту «Нечто» и единственную карту «Заражение» не передать', () => {
    const h = atPanic('tsepnayaReaksia', { hands: { ...CHAIN, p2: ['nechto', ...rest('p2')], p4: [['zarajenie', 0], ...rest('p4')] }, roles: { nechto: 'p2', infected: ['p4'] } })
    h.unchanged('p2', 'panic-action', null, 0, null, null, null)
    h.unchanged('p4', 'panic-action', null, 0, null, null, null)
    assert.equal(h.common().currentPanika.id, 'tsepnayaReaksia')
})

test('«Цепная реакция»: у каждого отмечена пришедшая карта — она последняя в руке', () => {
    const h = atPanic('tsepnayaReaksia', { hands: CHAIN })
    for (const user of players(4)) h.panic(user, { index: 0 })
    const received = { p1: 'strah', p2: 'topor', p3: 'ognemet', p4: 'karantin' }
    for (const user of players(4)) {
        assert.deepEqual(h.view(user).receivedCard, { index: 3, exchange: 1 }, user)
        assert.equal(h.hand(user)[3], received[user], user)
    }
})

test('«Свидание вслепую»: взятая из колоды карта отмечена пришедшей — она последняя в руке', () => {
    const h = atPanic('svidanieVSlepuyu', { deck: ['analiz'] })
    h.panic('p1', { index: 0 })
    assert.deepEqual(h.hand('p1'), ['analiz', 'topor', 'viski', 'analiz'])
    assert.deepEqual(h.view('p1').receivedCard, { index: 3, exchange: 1 })
    assert.equal(h.hand('p1')[3], 'analiz')
    assert.equal(h.view('p2').receivedCard, null)
})

test('Таймер: «Свидание вслепую» — карта, взятая за молчуна сервером, отмечена пришедшей', () => {
    const h = atPanic('svidanieVSlepuyu', { deck: ['analiz'] })
    h.tick(35000)
    assert.deepEqual(h.view('p1').receivedCard, { index: 3, exchange: 1 })
    assert.equal(h.hand('p1')[3], 'analiz')
})

test('«Свидание вслепую»: взять из колоды нечего — рука только уменьшилась, и ни одна её карта не отмечена', () => {
    const h = atPanic('svidanieVSlepuyu')
    h.deck([]).discard([])
    h.panic('p1', { index: 0 })
    assert.deepEqual(h.hand('p1'), ['analiz', 'topor', 'viski'])
    assert.equal(h.view('p1').receivedCard, null)
})

test('«Раз, два»: после пересадки обмен идёт как обычный — у обоих отмечена пришедшая карта', () => {
    const h = atPanic('razDva')
    h.panic('p1', { target: 'p4' })
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    const neighbour = h.userAt(h.common().target)
    // пока идёт обмен, выбирающим отметка не нужна
    assert.equal(h.view('p1').receivedCard, null)
    assert.equal(h.view(neighbour).receivedCard, null)
    h.put('p1', 'analiz')
    h.answer(neighbour, 'karantin')
    assert.equal(h.hand('p1')[1], 'karantin')
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })
    assert.deepEqual(h.view(neighbour).receivedCard, { index: 1, exchange: 1 })
})

// Отметка карты, полученной в обмене, торчит на экране, пока игроку не пришло время выбрать карту руки: обмен,
// ответ картой или ход внутри «Паники». Тогда она гаснет навсегда: подсветка прежней выглядела бы как уже сделанный
// выбор, а после шага рука могла измениться. Номер обмена в погашенной отметке сохраняется — по нему считается номер
// следующего.
const MARKED = { p1: 0, p2: 1, p3: 2, p4: 3 }
// Всем игрокам — отметка полученной карты из обмена № 1. Повторный вход игрока рассылает состояние целиком —
// общее и личные: h.sync() рассылает только общее.
const markedAll = (h) => {
    for (const [user, index] of Object.entries(MARKED)) h.game.state.receivedCard[h.slot(user)] = { index, exchange: 1 }
    h.join('p1')
    return h
}
const marked = (user) => ({ index: MARKED[user], exchange: 1 })

test('Отметка полученной карты: «Цепная реакция» — гаснет у всех, пока выбирают карту, и не возвращается', () => {
    const h = markedAll(atPanic('tsepnayaReaksia', { hands: CHAIN }))
    for (const user of players(4)) assert.equal(h.view(user).receivedCard, null, user)
    h.panic('p1', { index: 0 })
    // выбравшему отметка не возвращается, пока остальные выбирают
    assert.equal(h.view('p1').receivedCard, null)
    for (const user of ['p2', 'p3', 'p4']) h.panic(user, { index: 0 })
    // пришедшие карты отмечены, номер обмена идёт дальше
    for (const user of players(4)) assert.deepEqual(h.view(user).receivedCard, { index: 3, exchange: 2 }, user)
})

test('Отметка полученной карты: «Давай дружить» — гаснет у выбирающих и держится у тех, кто карту не выбирает', () => {
    const h = markedAll(atPanic('davaiDrujit'))
    h.panic('p1', { target: 'p3', index: 0 })
    // ходящий выбрал свою карту, цель выбирает ответную
    assert.equal(h.view('p1').receivedCard, null)
    assert.equal(h.view('p3').receivedCard, null)
    assert.deepEqual(h.view('p2').receivedCard, marked('p2'))
    assert.deepEqual(h.view('p4').receivedCard, marked('p4'))
    h.panic('p3', { index: 2 })
    // обмен по «Панике» отмечен у обоих; сразу обычный обмен ходящего с соседом — они снова выбирают
    assert.equal(h.view('p1').receivedCard, null)
    assert.deepEqual(h.view('p3').receivedCard, { index: 2, exchange: 2 })
    assert.equal(h.view('p2').receivedCard, null)
    assert.deepEqual(h.view('p4').receivedCard, marked('p4'))
    h.put('p1', 'smativayUdochki')
    h.answer('p2', 'analiz')
    assert.deepEqual(h.view('p1').receivedCard, { index: 0, exchange: 3 })
    assert.deepEqual(h.view('p2').receivedCard, { index: 0, exchange: 3 })
    assert.deepEqual(h.view('p3').receivedCard, { index: 2, exchange: 2 })
    assert.deepEqual(h.view('p4').receivedCard, marked('p4'))
})

test('Отметка полученной карты: «Время признаний» — гаснет у показывающего, у остальных держится', () => {
    const h = markedAll(atPanic('vremyaPriznaniy'))
    // ходящий только запускает круг — карту он не выбирает
    assert.deepEqual(h.view('p1').receivedCard, marked('p1'))
    h.panic('p1')
    assert.equal(h.view('p1').receivedCard, null)
    for (const user of ['p2', 'p3', 'p4']) assert.deepEqual(h.view(user).receivedCard, marked(user), user)
    h.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    // карты показаны: показавший карту больше не выбирает, но отметка не возвращается
    assert.equal(h.view('p1').receivedCard, null)
    for (const user of ['p2', 'p3', 'p4']) h.seen(user)
    assert.equal(h.view('p2').receivedCard, null)
    assert.deepEqual(h.view('p3').receivedCard, marked('p3'))
    assert.deepEqual(h.view('p4').receivedCard, marked('p4'))
})

test('Отметка полученной карты: «Свидание вслепую» и «Забывчивость» — у ходящего гаснет, у остальных держится', () => {
    const blind = markedAll(atPanic('svidanieVSlepuyu', { deck: ['analiz'] }))
    assert.equal(blind.view('p1').receivedCard, null)
    assert.deepEqual(blind.view('p2').receivedCard, marked('p2'))
    blind.panic('p1', { index: 0 })
    assert.deepEqual(blind.view('p1').receivedCard, { index: 3, exchange: 2 })

    const forget = markedAll(atPanic('zabivchivost', { deck: ['strah', 'mneIZdesNePloha', 'netUjSpasibo'] }))
    assert.equal(forget.view('p1').receivedCard, null)
    assert.deepEqual(forget.view('p3').receivedCard, marked('p3'))
    forget.panic('p1', { index1: 0, index2: 2, index3: 3 })
    // руку поменяли: прежняя отметка не возвращается — её место в руке уже чужое. Дальше обычный обмен.
    assert.equal(forget.common().phase, 3)
    assert.equal(forget.view('p1').receivedCard, null)
    assert.equal(forget.view('p2').receivedCard, null)
    assert.deepEqual(forget.view('p4').receivedCard, marked('p4'))
})

// Партия, в которой p1 сыграл карту на p2 и ждёт ответа; у всех — отметка полученной карты.
const underAttack = (card, answer) => {
    const h = createGame()
    h.table(players(4))
    h.act('p1', 'set-promo', true, true, true)
    h.start()
    h.fresh({ hands: { p1: [card, 'topor', 'viski', 'analiz'], p2: [answer, 'analiz', 'viski', 'mimo'] } })
    h.toPlay()
    h.play('p1', card, 'p2')
    assert.equal(h.common().action, card)
    return markedAll(h)
}

test('Отметка полученной карты: «Соблазн» — гаснет у того, кто выбирает карту для обмена, у посторонних держится', () => {
    const h = underAttack('soblazn', 'analiz')
    // ходящий предлагает карту: цель её пока не выбирает
    assert.equal(h.view('p1').receivedCard, null)
    assert.deepEqual(h.view('p2').receivedCard, marked('p2'))
    assert.deepEqual(h.view('p3').receivedCard, marked('p3'))
    h.respond('p1', 'topor')
    assert.equal(h.view('p2').receivedCard, null)
    h.act('p2', 'resolve-soblazn', h.indexOf('p2', 'analiz'))
    // обмен состоялся, ход перешёл: полученные карты отмечены у обоих и снова видны
    assert.equal(h.common().phase, 1)
    assert.deepEqual(h.view('p1').receivedCard, { index: 0, exchange: 2 })
    assert.deepEqual(h.view('p2').receivedCard, { index: 0, exchange: 2 })
    assert.deepEqual(h.view('p3').receivedCard, marked('p3'))
    assert.deepEqual(h.view('p4').receivedCard, marked('p4'))
})

test('Отметка полученной карты: защита картой — не выбор для стола: пока цель отвечает, отметка на месте', () => {
    const answers = { ognemet: 'nikakogoShahlika', menyaemsyaMestami: 'mneIZdesNePloha', smativayUdochki: 'mneIZdesNePloha' }
    for (const [card, answer] of Object.entries(answers)) {
        const h = underAttack(card, answer)
        assert.deepEqual(h.view('p2').receivedCard, marked('p2'), card)
        assert.deepEqual(h.view('p1').receivedCard, marked('p1'), card)
        // ответ картой запускает обычный обмен ходящего: там карту выбирают они двое — у них отметки гаснут
        h.respond('p2', answer)
        assert.equal(h.common().phase, 3, card)
        assert.equal(h.view('p1').receivedCard, null, card)
        assert.equal(h.view('p2').receivedCard, null, card)
        assert.deepEqual(h.view('p3').receivedCard, marked('p3'), card)
        assert.deepEqual(h.view('p4').receivedCard, marked('p4'), card)
    }
})
