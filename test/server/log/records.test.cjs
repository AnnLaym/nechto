'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players, card, withInfections } = require('../../kit/game.cjs')
const { atPanic } = require('../panic/scenario.cjs')

afterEach(disposeGames)

// Журнал — то, что игроки читают на экране. Каждое действие партии оставляет запись,
// и в записи назван игрок, который его сделал. Записи сверяются в том виде, в каком они
// приходят на экран: поле без значения в сообщении отсутствует.
const onScreen = (entries) => JSON.parse(JSON.stringify(entries))
// Запись о сыгранной карте: карта, кто сыграл и на кого (null — без цели).
const played = (id, author, target = null) => ({ card: card(id), actors: [author, target] })
// Запись о карте-ответе: карта и тот, кто ответил.
const answered = (id, user) => ({ card: card(id), actors: [user] })
// Запись о новом ходе.
const turn = (user) => ({ action: 'start-round', actors: [user] })
// Служебные записи обмена — выкладывание карты на обмен и ответ. Экран их не печатает,
// но по росту журнала звучит щелчок. actors — место того, кто выложил карту: p1 сидит на месте 0.
const putOnExchange = { act: 'start-obmenivatsa', actors: 0 }
const exchangeAnswered = { act: 'resolve-obmenivatsa', actors: 0 }
// Умер в записи о смерти.
const died = (user) => ({ smetKrinj: 'smetKrinj', actors: [user] })
// Запись о новом ходе, когда место пустое: игрок встал из-за стола, а его место ходит — журнал зовёт его цветом стула.
const vacantTurn = (color) => ({ action: 'start-round', actors: [null], actorColors: [color] })
// p2 сидел на месте 1 — это Красный: пустое место журнал зовёт этим цветом.
const RED = 1

const HANDS = {
    p2: ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'],
    p3: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p4: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
}
const DECK = ['podozrenie', 'viski', 'glyadiPoStoronam', 'karantin', 'analiz', 'mimo']
// Партия, ход p1 дошёл до розыгрыша: в руке 5 карт, последняя — взятая только что.
const atPlay = ({ hands = {}, roles, promo = false, deck = DECK, count = 6 } = {}) => {
    const h = createGame()
    h.table(players(count))
    if (promo) h.act('p1', 'set-promo', true, true, true)
    h.start()
    h.fresh({ hands: { ...HANDS, ...hands }, roles, deck })
    h.toPlay()
    return h
}
// Ход p1 дошёл до обмена: взял карту и сбросил её же.
const atExchange = ({ hands = {}, roles } = {}) => {
    const h = atPlay({ hands, roles })
    h.drop('p1', 'podozrenie')
    return h
}
const handOf = (id) => ({ p1: [id, 'topor', 'viski', 'analiz'] })

test('Журнал: начало партии — отметка о старте и первый ход', () => {
    const h = createGame().table(players(4))
    h.start()
    assert.deepEqual(onScreen(h.log()), [
        { action: 'start-game', nechto: true },
        turn('p1'),
    ])
})

test('Журнал: взятие карты и сброс — с именем игрока', () => {
    const h = createGame().table(players(4)).start()
    h.fresh({ deck: ['analiz', 'mimo'] })
    h.draw('p1')
    assert.deepEqual(onScreen(h.newLog()), [{ action: 'grab-card', actors: ['p1'] }])
    h.drop('p1', 'podozrenie')
    assert.deepEqual(onScreen(h.newLog()), [{ action: 'drop-card', actors: ['p1'] }])
})

test('Журнал: пустая колода — перетасовка записана', () => {
    const h = createGame().table(players(4)).start()
    h.fresh({ deck: [], discard: ['analiz', 'mimo', 'strah'] })
    h.draw('p1')
    assert.deepEqual(onScreen(h.newLog()), [{ action: 'grab-card', actors: ['p1'] }, { action: 'reshuffle' }])
})

test('Журнал: обмен — кто с кем; карты обмена в журнал не попадают', () => {
    const h = atExchange()
    h.put('p1', 'analiz')
    assert.deepEqual(onScreen(h.newLog()), [putOnExchange])
    h.answer('p2', 'analiz')
    assert.deepEqual(onScreen(h.newLog()), [exchangeAnswered, { action: 'obmen', actors: ['p1', 'p2'] }, turn('p2')])
    // в журнале нет ни одной карты, ушедшей из руки в руку
    assert.equal(JSON.stringify(h.log()).includes('"card"'), false)
})

test('Журнал: обмен с «Заражением» — как всякий обмен: кто с кем, и никаких карт', () => {
    const h = atExchange({ hands: { p1: [['zarajenie', 0], 'analiz', 'topor', 'viski'] }, roles: { nechto: 'p1' } })
    h.put('p1', 'zarajenie')
    h.answer('p2', 'analiz')
    assert.equal(h.isInfected('p2'), true)
    assert.deepEqual(onScreen(h.log().slice(-2)), [{ action: 'obmen', actors: ['p1', 'p2'] }, turn('p2')])
    assert.equal(JSON.stringify(h.log()).includes('zarajenie'), false)
})

test('Журнал: «Давай дружить» — два обмена; цель в карантине — записи, что обмена не было', () => {
    const h = atPanic('davaiDrujit')
    h.panic('p1', { target: 'p2', index: 0 })
    assert.deepEqual(onScreen(h.newLog()), [])
    h.answer('p2', 'analiz')
    assert.deepEqual(onScreen(h.newLog()), [exchangeAnswered, { action: 'obmen', actors: ['p1', 'p2'] }])
    h.put('p1', 'topor')
    assert.deepEqual(onScreen(h.newLog()), [putOnExchange])
    h.answer('p2', 'viski')
    assert.deepEqual(onScreen(h.newLog()), [exchangeAnswered, { action: 'obmen', actors: ['p1', 'p2'] }, turn('p2')])

    const closed = atPanic('davaiDrujit')
    closed.quarantine('p2')
    closed.panic('p1', { target: 'p2', index: 0 })
    assert.deepEqual(onScreen(closed.newLog()), [{ action: 'ne-obmen', actors: ['p1', 'p2'] }, turn('p2')])
})

test('Журнал: «Паника» при взятии — взятие и сама «Паника»; «Только между нами» — кто показывает кому', () => {
    const shown = atPanic('uups')
    assert.deepEqual(onScreen(shown.newLog()), [{ action: 'grab-card', actors: ['p1'] }, { card: card('uups'), panika: true }])
    shown.panic('p1')
    assert.deepEqual(onScreen(shown.newLog()), [])
    // «ок» на показ руки записей не оставляет
    for (const user of players(4)) shown.seen(user)
    assert.deepEqual(onScreen(shown.newLog()), [])

    const between = atPanic('tolkoMejduNami')
    between.panic('p1', { target: 'p2' })
    assert.deepEqual(onScreen(between.newLog()), [{ action: 'pokaz', actors: ['p1', 'p2'] }])
    between.ok('p2')
    assert.deepEqual(onScreen(between.newLog()), [])
})

test('Журнал: карты события — запись с картой, автором и целью; без цели — без второй графы', () => {
    // [карта, цель, записи после розыгрыша]
    const cases = [
        ['ognemet', 'p2', [played('ognemet', 'p1', 'p2')]],
        ['analiz', 'p2', [played('analiz', 'p1', 'p2')]],
        ['podozrenie', 'p2', [played('podozrenie', 'p1', 'p2')]],
        ['menyaemsyaMestami', 'p2', [played('menyaemsyaMestami', 'p1', 'p2')]],
        ['smativayUdochki', 'p4', [played('smativayUdochki', 'p1', 'p4')]],
        ['soblazn', 'p4', [played('soblazn', 'p1', 'p4')]],
        ['lovecraft', 'p5', [played('lovecraft', 'p1', 'p5')], { promo: true }],
        ['necronomicon', 'p5', [played('necronomicon', 'p1', 'p5')], { promo: true }],
        ['viski', null, [played('viski', 'p1')]],
        ['uporstvo', null, [played('uporstvo', 'p1')]],
        ['glyadiPoStoronam', null, [played('glyadiPoStoronam', 'p1')]],
        // после этих карт обмена не будет: ход сразу переходит к следующему
        ['karantin', 'p2', [played('karantin', 'p1', 'p2'), turn('p2')]],
        ['karantin', 'p1', [played('karantin', 'p1', 'p1'), turn('p2')]],
        ['zakolchennayDver', 'p2', [played('zakolchennayDver', 'p1', 'p2'), turn('p2')]],
    ]
    for (const [id, target, expected, options] of cases) {
        const h = atPlay({ ...options, hands: handOf(id) })
        h.play('p1', id, target)
        assert.deepEqual(onScreen(h.newLog()), expected, id)
    }

    // «Топор» сносит дверь или снимает карантин — запись та же
    const door = atPlay({ hands: handOf('topor') })
    door.door('p1', 'p2')
    door.play('p1', 'topor', 'p2')
    assert.deepEqual(onScreen(door.newLog()), [played('topor', 'p1', 'p2')])
    const quarantined = atPlay({ hands: handOf('topor') })
    quarantined.quarantine('p2', 1)
    quarantined.play('p1', 'topor', 'p2')
    assert.deepEqual(onScreen(quarantined.newLog()), [played('topor', 'p1', 'p2')])
})

test('Журнал: «Динамит» — кто кинул и в какую сторону; имени цели в записи нет', () => {
    const hands = handOf('dynamite')
    const thrown = (side) => ({ card: card('dynamite'), actors: ['p1'], side })
    // на шестерых p3 — второй по часовой, p5 — второй против часовой
    const clockwise = atPlay({ hands, promo: true })
    clockwise.play('p1', 'dynamite', 'p3')
    assert.deepEqual(onScreen(clockwise.newLog()), [thrown('left')])
    const counter = atPlay({ hands, promo: true })
    counter.play('p1', 'dynamite', 'p5')
    assert.deepEqual(onScreen(counter.newLog()), [thrown('right')])

    // на четверых p3 — второй с обеих сторон: с дверью на пути сторону выбирает инициатор
    const choice = atPlay({ hands, promo: true, count: 4 })
    choice.door('p1', 'p2')
    choice.play('p1', 'dynamite', 'p3')
    assert.deepEqual(onScreen(choice.newLog()), [], 'бросок ещё не сделан: инициатор выбирает сторону')
    choice.act('p1', 'throw-dynamite', choice.slot('p2'))
    assert.deepEqual(onScreen(choice.newLog()), [thrown('left')])
})

test('Журнал: карты защиты — запись с картой и тем, кто ответил', () => {
    const saved = atPlay({ hands: { ...handOf('ognemet'), p2: ['nikakogoShahlika', 'analiz', 'viski', 'mimo'] } })
    saved.play('p1', 'ognemet', 'p2')
    saved.respond('p2', 'nikakogoShahlika')
    assert.deepEqual(onScreen(saved.newLog()), [answered('nikakogoShahlika', 'p2')])

    const stayed = atPlay({ hands: { ...handOf('menyaemsyaMestami'), p2: ['mneIZdesNePloha', 'analiz', 'viski', 'mimo'] } })
    stayed.play('p1', 'menyaemsyaMestami', 'p2')
    stayed.respond('p2', 'mneIZdesNePloha')
    assert.deepEqual(onScreen(stayed.newLog()), [answered('mneIZdesNePloha', 'p2')])
})

test('Журнал: отказ от обмена — «Страх», «Мимо!» и «Нет уж спасибо!» — записан картой и тем, кто отказался', () => {
    const fear = atExchange({ hands: { p2: ['strah', 'analiz', 'viski', 'mimo'] } })
    fear.put('p1', 'analiz')
    fear.respond('p2', 'strah')
    assert.deepEqual(onScreen(fear.newLog()), [answered('strah', 'p2')])

    // «Мимо!»: вместо отказавшегося картами меняется следующий за ним
    const miss = atExchange({ hands: { p2: ['mimo', 'analiz', 'viski', 'strah'] } })
    miss.put('p1', 'analiz')
    miss.respond('p2', 'mimo')
    assert.deepEqual(onScreen(miss.newLog()), [answered('mimo', 'p2')])
    miss.answer('p3', 'karantin')
    assert.deepEqual(onScreen(miss.newLog()), [exchangeAnswered, { action: 'obmen', actors: ['p1', 'p3'] }, turn('p2')])

    const refused = atPlay({ hands: { ...handOf('soblazn'), p4: ['netUjSpasibo', 'analiz', 'viski', 'mimo'] } })
    refused.play('p1', 'soblazn', 'p4')
    refused.respond('p1', 'topor')
    assert.deepEqual(onScreen(refused.newLog()), [], 'выбор карты для обмена — закрытый ход, записи нет')
    refused.respond('p4', 'netUjSpasibo')
    assert.deepEqual(onScreen(refused.newLog()), [answered('netUjSpasibo', 'p4'), turn('p2')])
})

test('Журнал: обмен, доведённый таймером за молчунов, — обычная запись обмена без лишних полей', () => {
    // «Соблазн»: цель не выбрала карту — сервер меняет карты за неё
    const lured = atPlay({ hands: { ...handOf('soblazn'), p4: ['analiz', 'viski', 'mimo', 'strah'] } })
    lured.play('p1', 'soblazn', 'p4')
    lured.respond('p1', 'topor')
    lured.tick(120000)
    assert.deepEqual(onScreen(lured.newLog()), [{ action: 'obmen', actors: ['p1', 'p4'] }, turn('p2')])

    // соседний обмен: оба промолчали
    const silent = atExchange()
    silent.tick(120000)
    silent.tick(120000)
    assert.deepEqual(onScreen(silent.newLog()), [{ action: 'obmen', actors: ['p1', 'p2'] }, turn('p2')])
})

test('Журнал: цель, промолчавшая по таймеру, выбывает — служебная запись, по ней на экране звучит смерть', () => {
    const h = atPlay({ hands: handOf('ognemet') })
    h.play('p1', 'ognemet', 'p2')
    h.tick(120000)
    assert.equal(h.isAlive('p2'), false)
    assert.deepEqual(onScreen(h.newLog()), [{ actors: ['p1', 'p2'], bot: true }])
})

test('Журнал: смерть от «Заражений» — запись об умершем: в конце хода и в «Цепной реакции»', () => {
    const h = atExchange({ hands: { p1: withInfections(4) }, roles: {} })
    assert.equal(h.isAlive('p1'), false)
    assert.deepEqual(onScreen(h.log().slice(-2)), [died('p1'), turn('p2')])

    // Нечто передал «Заражение» тому, у кого их уже две: третье оказывается смертельным
    const chain = atPanic('tsepnayaReaksia', {
        settings: { deathFromThreeInfections: true },
        hands: { p1: [['zarajenie', 0], 'topor', 'viski', 'strah'], p2: withInfections(2, 'analiz') },
        roles: { nechto: 'p1' },
    })
    chain.panic('p1', { index: 0 })
    assert.deepEqual(onScreen(chain.newLog()), [], 'передача карты в «Цепной реакции» — закрытый ход, записи нет')
    const before = chain.log().length
    chain.panic('p2', { index: 2 })
    chain.panic('p3', { index: 0 })
    chain.panic('p4', { index: 0 })
    assert.equal(chain.isAlive('p2'), false)
    assert.deepEqual(onScreen(chain.log().slice(before)), [died('p2'), turn('p3')])
})

test('Журнал: конец партии — запись о конце; после неё на экран ничего нового не приходит', () => {
    const h = atPlay({ hands: handOf('necronomicon'), roles: { nechto: 'p2' }, promo: true, count: 4 })
    h.play('p1', 'necronomicon', 'p2')
    assert.deepEqual(onScreen(h.newLog()), [played('necronomicon', 'p1', 'p2')])
    h.ok('p2')
    assert.equal(h.phase(), 0)
    const printed = onScreen(h.newLog()).filter(entry => entry.action || entry.card || entry.smetKrinj)
    assert.deepEqual(printed, [{ action: 'end-game' }])
})

test('Журнал: после смены мест игроки названы по новым местам — сосед по обмену и очередь хода', () => {
    const h = atPlay({ hands: handOf('smativayUdochki'), deck: [...DECK, ...DECK] })
    h.play('p1', 'smativayUdochki', 'p4')
    h.ok('p4')
    assert.deepEqual(h.alive().map(user => `${user}@${h.slot(user)}`), ['p4@0', 'p2@1', 'p3@2', 'p1@3', 'p5@4', 'p6@5'])
    // ход остался у p1, а соседом стал p5
    h.put('p1', 'topor')
    assert.equal(h.userAt(h.common().target), 'p5')
    h.answer('p5', 'analiz')
    assert.deepEqual(onScreen(h.newLog()), [{ act: 'resolve-obmenivatsa', actors: 3 }, { action: 'obmen', actors: ['p1', 'p5'] }, turn('p5')])

    // очередь хода и обмен идут по местам: за p5 — p6, затем p4, p2, p3 и снова p1; каждый меняется с тем,
    // кто сидит следующим по часовой стрелке
    const next = []
    for (const [user, neighbour] of [['p5', 'p6'], ['p6', 'p4'], ['p4', 'p2'], ['p2', 'p3'], ['p3', 'p1']]) {
        assert.equal(h.userAt(h.common().currentPlayer), user)
        h.draw(user)
        h.drop(user, h.hand(user)[4])
        h.put(user, h.hand(user)[0])
        assert.equal(h.userAt(h.common().target), neighbour)
        h.answer(neighbour, h.hand(neighbour)[0])
        next.push(h.newLog().at(-1))
    }
    assert.deepEqual(onScreen(next), ['p6', 'p4', 'p2', 'p3', 'p1'].map(turn))
})

test('Журнал: игрок встал из-за стола — его место ходит и названо цветом стула', () => {
    const h = atPlay({ hands: handOf('smativayUdochki'), deck: [...DECK, ...DECK] })
    // хост снял замок мест, и p2 встал в зрители: партия продолжает ходить по его месту
    h.act('p1', 'toggle-lock')
    h.act('p2', 'spectators-join')
    assert.equal(h.userAt(1), null)
    // обмен p1 с пустым местом: оно ответило по таймеру, и ход перешёл к нему
    h.drop('p1', 'podozrenie')
    h.put('p1', 'analiz')
    h.tick(120000)
    assert.deepEqual(onScreen(h.newLog()), [
        { action: 'obmen', actors: ['p1', null], actorColors: [null, RED] },
        vacantTurn(RED),
    ])
    // ход пустого места по таймеру: взяло и сбросило карту
    h.tick(120000)
    assert.deepEqual(onScreen(h.newLog()), [{ action: 'grab-card', actors: [null], actorColors: [RED] }])
    h.tick(120000)
    assert.deepEqual(onScreen(h.newLog()), [{ action: 'drop-card', actors: [null], actorColors: [RED] }])
    // выложило карту по таймеру, сосед ответил
    h.tick(120000)
    h.answer('p3', h.hand('p3')[0])
    assert.deepEqual(onScreen(h.newLog()), [
        { act: 'resolve-obmenivatsa', actors: 1 },
        { action: 'obmen', actors: [null, 'p3'], actorColors: [RED, null] },
        turn('p3'),
    ])
    // p3 играет на пустое место
    h.draw('p3')
    h.act('p3', 'play-card', h.indexOf('p3', 'smativayUdochki'), 1)
    assert.deepEqual(onScreen(h.newLog()), [{ card: card('smativayUdochki'), actors: ['p3', null], actorColors: [null, RED] }])
    // пустое место промолчало по таймеру: p3 переехал на место 1, пустое — на место 2
    const printed = onScreen(h.log())
    h.tick(120000)
    assert.equal(h.userAt(1), 'p3')
    assert.equal(h.userAt(2), null)
    // цвета разъехались вместе с руками: место 1 — цвета p3, место 2 — Красный
    assert.deepEqual(h.common().slotColors, [0, 2, RED, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    // записанные строки не перекрашиваются: место 1 теперь цвета p3, а в журнале оно по-прежнему Красный
    assert.deepEqual(onScreen(h.log().slice(0, printed.length)), printed)
    // после смены мест пустое место — сосед p3 по обмену: ответило по таймеру всё тем же цветом
    h.put('p3', h.hand('p3')[0])
    h.tick(120000)
    assert.deepEqual(onScreen(h.newLog()), [
        { action: 'obmen', actors: ['p3', null], actorColors: [null, RED] },
        vacantTurn(RED),
    ])
})
