'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players, withInfections } = require('../../kit/game.cjs')

afterEach(disposeGames)

const HANDS = {
    p2: ['analiz', 'viski', 'glyadiPoStoronam', 'uups'],
    p3: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p4: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
}
const DECK = ['podozrenie', 'viski', 'glyadiPoStoronam', 'karantin', 'analiz', 'mimo']
// Партия, в которой ход p1 дошёл до обмена. После этого верхняя карта колоды — 'viski'.
const atExchange = ({ hands = {}, roles, deck = DECK } = {}) => {
    const h = createGame()
    h.table(players(4)).start()
    h.fresh({ hands: { ...HANDS, ...hands }, roles, deck })
    h.toExchange()
    return h
}
const current = (h) => h.userAt(h.common().currentPlayer)
// Выбывший вне хода: так выглядит игрок, которого убили раньше.
const kill = (h, user) => {
    const slot = h.slot(user)
    delete h.game.state.playerHand[slot]
    h.game.state.umerChelovekom.push(slot)
}

test('Обмен: инициатор кладёт карту, сосед отвечает — карты поменялись местами', () => {
    const h = atExchange()
    h.put('p1', 'topor')
    h.answer('p2', 'analiz')
    assert.deepEqual(h.hand('p1'), ['podozrenie', 'analiz', 'analiz', 'viski'])
    assert.deepEqual(h.hand('p2'), ['topor', 'viski', 'glyadiPoStoronam', 'uups'])
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
})

test('Обмен: Нечто передаёт «Заражение» незаражённому — тот заражается и видит Нечто и себя', () => {
    const h = atExchange({ hands: { p1: ['nechto', ['zarajenie', 3], 'topor', 'viski'] }, roles: { nechto: 'p1' } })
    h.put('p1', 'zarajenie')
    h.answer('p2', 'analiz')
    assert.equal(h.isInfected('p2'), true)
    assert.deepEqual(h.hand('p1'), ['nechto', 'analiz', 'topor', 'viski'])
    assert.deepEqual(h.hand('p2'), ['zarajenie', 'viski', 'glyadiPoStoronam', 'uups'])
    assert.deepEqual(h.view('p2').zarajennie, [h.slot('p2')])
    assert.equal(h.view('p2').nechto, h.slot('p1'))
    assert.deepEqual(h.view('p1').zarajennie, [h.slot('p2')])
})

test('Обмен: Нечто передаёт «Заражение» уже заражённому — тот не записывается дважды', () => {
    const h = atExchange({ hands: { p1: ['nechto', ['zarajenie', 3], 'topor', 'viski'] }, roles: { nechto: 'p1', infected: ['p2'] } })
    h.put('p1', 'zarajenie')
    h.answer('p2', 'analiz')
    assert.deepEqual(h.game.state.zarajennie, [h.slot('p2')])
})

test('Обмен: заражённый возвращает Нечто лишнюю карту «Заражение» — обмен проходит', () => {
    const h = atExchange({ hands: { p1: [['zarajenie', 0], ['zarajenie', 1], 'topor', 'viski'] }, roles: { nechto: 'p2', infected: ['p1'] } })
    h.act('p1', 'vilojit-kartu-na-obmen', 1)
    h.answer('p2', 'analiz')
    assert.deepEqual(h.hand('p1'), ['zarajenie', 'analiz', 'topor', 'viski'])
    assert.equal(h.hand('p2').includes('zarajenie'), true)
})

test('Обмен: заражённый не может передать единственную карту «Заражение» даже Нечто — команда отклоняется, обмен ждёт другую карту', () => {
    const h = atExchange({ hands: { p1: [['zarajenie', 0], 'topor', 'viski', 'analiz'] }, roles: { nechto: 'p2', infected: ['p1'] } })
    h.unchanged('p1', 'vilojit-kartu-na-obmen', 0)
    assert.equal(h.common().phase, 3)
    h.act('p1', 'vilojit-kartu-na-obmen', 1)
    h.answer('p2', 'analiz')
    assert.deepEqual(h.hand('p1'), ['zarajenie', 'analiz', 'viski', 'analiz'])
})

test('Обмен: заражённый не может передать «Заражение» никому, кроме Нечто', () => {
    const h = atExchange({ hands: { p1: [['zarajenie', 0], ['zarajenie', 1], 'topor', 'viski'] }, roles: { nechto: 'p4', infected: ['p1'] } })
    h.unchanged('p1', 'vilojit-kartu-na-obmen', 0)
    h.unchanged('p1', 'vilojit-kartu-na-obmen', 1)
})

test('Обмен: человек не может передать вытянутое из колоды «Заражение»', () => {
    const h = atExchange({ hands: { p1: [['zarajenie', 0], 'topor', 'viski', 'analiz'] }, roles: {} })
    h.unchanged('p1', 'vilojit-kartu-na-obmen', 0)
})

test('Обмен: Нечто не может передать карту «Нечто»', () => {
    const h = atExchange({ hands: { p1: ['nechto', 'topor', 'viski', 'analiz'] }, roles: { nechto: 'p1' } })
    h.unchanged('p1', 'vilojit-kartu-na-obmen', 0)
    h.put('p1', 'topor')
    h.answer('p2', 'analiz')
    assert.equal(h.hand('p1').includes('nechto'), true)
})

test('Обмен: «Мимо!» — вместо соседа меняется следующий за ним, с той же картой инициатора', () => {
    const h = atExchange({
        hands: { p2: ['mimo', 'analiz', 'viski', 'uups'], p3: ['topor', 'glyadiPoStoronam', 'karantin', 'strah'] },
    })
    h.put('p1', 'topor')
    h.respond('p2', 'mimo')
    assert.equal(h.common().phase, 3)
    assert.equal(h.userAt(h.common().target), 'p3')
    assert.deepEqual(h.hand('p2'), ['analiz', 'viski', 'uups', 'viski'])
    h.answer('p3', 'karantin')
    assert.deepEqual(h.hand('p1'), ['podozrenie', 'analiz', 'karantin', 'viski'])
    assert.deepEqual(h.hand('p3'), ['topor', 'glyadiPoStoronam', 'topor', 'strah'])
})

// Полученная в обмене карта: сервер отмечает каждому из обменявшихся, какая карта к нему пришла, — на экране она торчит,
// как будто на неё нажали (только подсветка: выбранной картой для стола она не становится).
// Отметка — место в руке и номер обмена; номер растёт с каждым обменом.
const DEFAULT_HAND = ['podozrenie', 'analiz', 'topor', 'viski']

test('Обмен: полученная карта отмечена у обоих на месте отданной; остальным отмечать нечего, в общем состоянии её нет', () => {
    const h = atExchange()
    h.put('p1', 'analiz')
    h.answer('p2', 'glyadiPoStoronam')
    assert.deepEqual(h.hand('p1'), ['podozrenie', 'glyadiPoStoronam', 'topor', 'viski'])
    assert.deepEqual(h.hand('p2'), ['analiz', 'viski', 'analiz', 'uups'])
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })
    assert.deepEqual(h.view('p2').receivedCard, { index: 2, exchange: 1 })
    assert.equal(h.view('p3').receivedCard, null)
    assert.equal(h.view('p4').receivedCard, null)
    assert.equal('receivedCard' in h.common(), false)
})

test('Обмен: отметка полученной карты держится до следующего обмена, номер обмена растёт — даже если карта легла на то же место', () => {
    const h = atExchange()
    h.put('p1', 'analiz')
    h.answer('p2', 'glyadiPoStoronam')
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })
    // состояние рассылается заново — отметка о старом обмене на месте, пока не случится новый обмен
    h.sync()
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })

    // следующий ход p1: он отдаёт назад ту же карту, полученную в прошлом обмене
    h.turn('p1')
    h.toExchange('p1')
    h.put('p1', 'glyadiPoStoronam')
    h.answer('p2', 'uups')
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 2 })
    assert.deepEqual(h.view('p2').receivedCard, { index: 3, exchange: 2 })
    // не участвовавший в обменах игрок так и не получил отметки
    assert.equal(h.view('p3').receivedCard, null)
})

test('Обмен: с началом нового обмена с игроком отметка о полученной карте снята — карта больше не торчит как выбранная', () => {
    const h = atExchange()
    h.put('p1', 'analiz')
    h.answer('p2', 'glyadiPoStoronam')
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })
    assert.deepEqual(h.view('p2').receivedCard, { index: 2, exchange: 1 })
    // ход p2: начался его обмен с p3 — p2 снова выбирать карту, отметка снята;
    // p1 в этом обмене не участвует — его карта ещё подсвечена
    h.toExchange('p2')
    assert.equal(h.phase(), 3)
    assert.equal(h.userAt(h.common().target), 'p3')
    assert.equal(h.view('p2').receivedCard, null)
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })
    // обмен завершился: у участвовавших отмечены карты, полученные уже в нём, у p1 — по-прежнему его
    h.put('p2', 'analiz')
    h.answer('p3', 'karantin')
    assert.deepEqual(h.view('p2').receivedCard, { index: 0, exchange: 2 })
    assert.deepEqual(h.view('p3').receivedCard, { index: 1, exchange: 2 })
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })
})

test('Обмен: обмена с игроком не случилось — ходящий под карантином, отметки на месте', () => {
    const h = atExchange({ hands: { p2: ['analiz', 'viski', 'glyadiPoStoronam', 'uups'] } })
    h.put('p1', 'analiz')
    h.answer('p2', 'glyadiPoStoronam')
    h.turn('p1')
    // следующего хода p1 с обменом не будет: p1 под карантином — обмен пропускается
    h.quarantine('p1')
    h.toExchange('p1')
    assert.equal(h.phase(), 1)
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })
    assert.deepEqual(h.view('p2').receivedCard, { index: 2, exchange: 1 })
})

test('Обмен: обмен по таймеру отмечает полученные карты так же, как обмен игроками', () => {
    const h = atExchange()
    h.tick(35000)
    h.tick(35000)
    assert.equal(h.common().phase, 1)
    const origins = { p1: DEFAULT_HAND, p2: HANDS.p2 }
    for (const [user, partner] of [['p1', 'p2'], ['p2', 'p1']]) {
        const marked = h.view(user).receivedCard
        assert.equal(marked.exchange, 1, user)
        const hand = h.hand(user)
        // отмечена карта, которая пришла от партнёра, а остальные карты — свои прежние
        assert.equal(origins[partner].includes(hand[marked.index]), true, user)
        assert.deepEqual(hand.filter((_, index) => index !== marked.index), origins[user].filter(id => hand.includes(id)), user)
    }
})

test('Обмен: не выживший в обмене полученную карту не получает — отмечать нечего, выживший получает', () => {
    const h = atExchange({
        hands: { p1: [['zarajenie', 0], 'analiz', 'topor', 'viski'], p2: withInfections(3, 'analiz') },
        roles: { nechto: 'p1' },
    })
    h.put('p1', 'zarajenie')
    h.answer('p2', 'analiz')
    assert.equal(h.isAlive('p2'), false)
    assert.equal(h.view('p2').receivedCard, null)
    assert.deepEqual(h.view('p1').receivedCard, { index: 0, exchange: 1 })
    assert.deepEqual(h.hand('p1'), ['analiz', 'analiz', 'topor', 'viski'])
})

test('Обмен: в новой партии отметок от прежней партии нет', () => {
    const h = atExchange()
    h.put('p1', 'topor')
    h.answer('p2', 'glyadiPoStoronam')
    h.act(h.common().hostId, 'abort-game')
    h.start()
    assert.equal(h.view('p1').receivedCard, null)
    assert.equal(h.view('p2').receivedCard, null)
})

test('Обмен: «Мимо!» — если следующий за соседом сам инициатор, обмена нет и ход заканчивается', () => {
    const h = atExchange({ hands: { p2: ['mimo', 'analiz', 'viski', 'uups'] } })
    kill(h, 'p3')
    kill(h, 'p4')
    h.put('p1', 'topor')
    h.respond('p2', 'mimo')
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
    assert.deepEqual(h.hand('p1'), ['podozrenie', 'analiz', 'topor', 'viski'])
})

test('Обмен: «Мимо!» — если между соседом и следующим дверь, обмена нет и ход заканчивается', () => {
    const h = atExchange({ hands: { p2: ['mimo', 'analiz', 'viski', 'uups'] } })
    h.door('p2', 'p3')
    h.put('p1', 'topor')
    h.respond('p2', 'mimo')
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
})

test('Обмен: Нечто не может сыграть «Мимо!», меняясь с заражённым', () => {
    const h = atExchange({ hands: { p2: ['mimo', 'analiz', 'viski', 'uups'] }, roles: { nechto: 'p2', infected: ['p1'] } })
    h.put('p1', 'topor')
    h.unchanged('p2', 'resolve-action', h.indexOf('p2', 'mimo'))
    assert.equal(h.common().phase, 3)
})

test('Обмен: «Страх» — обмен отменяется, сосед видел предложенную карту, ход заканчивается', () => {
    const h = atExchange({ hands: { p2: ['strah', 'analiz', 'viski', 'uups'] } })
    h.put('p1', 'topor')
    h.respond('p2', 'strah')
    assert.deepEqual(h.view('p2').chekCards.map(item => item.id), ['topor'])
    assert.equal(h.common().action, 'strah')
    h.ok('p2')
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
    assert.deepEqual(h.hand('p1'), ['podozrenie', 'analiz', 'topor', 'viski'])
    assert.deepEqual(h.hand('p2'), ['analiz', 'viski', 'uups', 'viski'])
})

test('Обмен: «Нет уж спасибо!» — обмен отменяется, у соседа снова 4 карты', () => {
    const h = atExchange({ hands: { p2: ['netUjSpasibo', 'analiz', 'viski', 'uups'] } })
    h.put('p1', 'topor')
    h.respond('p2', 'netUjSpasibo')
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
    assert.deepEqual(h.hand('p1'), ['podozrenie', 'analiz', 'topor', 'viski'])
    assert.deepEqual(h.hand('p2'), ['analiz', 'viski', 'uups', 'viski'])
})

test('Обмен: между игроками дверь — обмена нет', () => {
    const h = createGame()
    h.table(players(4)).start()
    h.fresh({ deck: DECK })
    h.door('p1', 'p2')
    h.toExchange()
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
    assert.equal(h.hasDoor('p1', 'p2'), true)
})

test('Обмен: сосед на карантине — обмена нет', () => {
    const h = createGame()
    h.table(players(4)).start()
    h.fresh({ deck: DECK })
    h.quarantine('p2')
    h.toExchange()
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
})
