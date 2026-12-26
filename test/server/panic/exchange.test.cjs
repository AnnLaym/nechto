'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { atPanic, current, target, shown } = require('./scenario.cjs')
const { disposeGames, players, withInfections, LETHAL_INFECTIONS_VARIANTS } = require('../../kit/game.cjs')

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
