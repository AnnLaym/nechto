'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, infections, players, NO_PERSONAL_STATE } = require('../../kit/game.cjs')

afterEach(disposeGames)

const started = () => createGame().table(players(4)).start()
// Партия с известными ролями, где ход p1 дошёл до розыгрыша.
const atPlay = (options = {}) => {
    const h = started().fresh({ roles: { nechto: 'p1', infected: ['p2'] }, ...options })
    h.toPlay()
    return h
}

test('Приватность: человек не получает ни Нечто, ни заражённых', () => {
    const h = atPlay()
    assert.equal(h.view('p3').nechto, null)
    assert.equal(h.view('p3').zarajennie, null)
    assert.equal(h.view('p4').nechto, null)
})

test('Приватность: заражённый получает Нечто и себя, других заражённых — нет', () => {
    const h = atPlay({ roles: { nechto: 'p1', infected: ['p2', 'p4'] } })
    assert.equal(h.view('p2').nechto, h.slot('p1'))
    assert.deepEqual(h.view('p2').zarajennie, [h.slot('p2')])
    assert.deepEqual(h.view('p4').zarajennie, [h.slot('p4')])
})

test('Приватность: Нечто получает всех заражённых', () => {
    const h = atPlay({ roles: { nechto: 'p1', infected: ['p2', 'p4'] } })
    assert.deepEqual(h.view('p1').zarajennie, [h.slot('p2'), h.slot('p4')])
    assert.equal(h.view('p1').nechto, h.slot('p1'))
})

test('Приватность: умерший заражённый известен Нечто до конца партии; человек и заражённый не узнают, кем он был', () => {
    const h = atPlay({ hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'] } })
    h.play('p1', 'ognemet', 'p2')
    h.ok('p2')
    assert.equal(h.isAlive('p2'), false)
    assert.notEqual(h.common().phase, 0)
    // живых заражённых у Нечто не осталось, но выбывший не выпал из его картины партии
    assert.deepEqual(h.view('p1').zarajennie, [])
    assert.deepEqual(h.view('p1').umerZarajennim, [h.slot('p2')])
    assert.equal(h.view('p3').umerZarajennim, null)
    assert.equal(h.view('p4').umerZarajennim, null)
    assert.equal('umerZarajennim' in h.common(), false)
})

// Отметка «ты человек»: по ней игрок видит значок человека на своём месте — так же, как Нечто и заражённый видят свои.
test('Приватность: человек получает отметку о себе — и только о себе', () => {
    const h = atPlay()
    assert.equal(h.view('p3').chelovek, h.slot('p3'))
    assert.equal(h.view('p4').chelovek, h.slot('p4'))
    assert.equal(h.view('p1').chelovek, null, 'Нечто — не человек')
    assert.equal(h.view('p2').chelovek, null, 'заражённый — не человек')
    assert.equal('chelovek' in h.common(), false, 'отметка личная: в общем состоянии её нет')
})

test('Приватность: взяв карту «Нечто», человек перестаёт получать отметку человека и видит себя Нечто', () => {
    const h = started().fresh({ hands: { p3: ['analiz', 'topor', 'viski', 'strah'] }, deck: ['nechto', 'analiz'], roles: {}, turn: 'p3' })
    h.draw('p3')
    assert.equal(h.view('p3').nechto, h.slot('p3'))
    assert.equal(h.view('p3').chelovek, null)
    assert.equal(h.view('p4').chelovek, h.slot('p4'), 'другой человек отметку получает')
})

test('Приватность: после заражения в обмене отметка человека уходит — игрок видит себя заражённым', () => {
    const h = atPlay({
        roles: { nechto: 'p1', infected: [] },
        hands: { p1: infections(1, 'analiz', 'topor', 'viski'), p2: ['analiz', 'viski', 'glyadiPoStoronam', 'uups'] },
    })
    h.drop('p1', 'strah')
    h.put('p1', 'zarajenie')
    assert.equal(h.view('p2').chelovek, h.slot('p2'), 'обмен ещё не состоялся — человек остаётся человеком')
    h.answer('p2', 'analiz')
    assert.deepEqual(h.view('p2').zarajennie, [h.slot('p2')])
    assert.equal(h.view('p2').chelovek, null)
})

test('Приватность: умерший заражённый видит себя умершим заражённым — и только себя; кем было Нечто, он не узнаёт', () => {
    const h = atPlay({ hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'] } })
    h.play('p1', 'ognemet', 'p2')
    h.ok('p2')
    assert.deepEqual(h.view('p2').umerZarajennim, [h.slot('p2')])
    assert.equal(h.view('p2').nechto, null)
    assert.equal(h.view('p2').zarajennie, null, 'живых заражённых он не видит')
    assert.equal(h.view('p2').chelovek, null)
})

test('Приватность: умерший человек отметки не получает', () => {
    const h = atPlay({ roles: {}, hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'] } })
    h.play('p1', 'ognemet', 'p2')
    assert.equal(h.view('p2').chelovek, h.slot('p2'), 'пока он жив, отметка при нём')
    h.ok('p2')
    assert.equal(h.view('p2').chelovek, null)
})

test('Приватность: игрок получает только свою руку', () => {
    const h = atPlay({ hands: { p2: ['mimo', 'viski', 'uups', 'strah'] } })
    assert.deepEqual(h.view('p1').cards.map(item => item.id), h.hand('p1'))
    assert.deepEqual(h.view('p2').cards.map(item => item.id), h.hand('p2'))
    assert.equal(h.view('p1').cards.some(item => item.id === 'mimo'), false)
})

test('Приватность: показанную лично карту получают только те, кому её показали', () => {
    const h = atPlay({ hands: { p2: ['mimo', 'viski', 'uups', 'strah'] } })
    h.play('p1', 'analiz', 'p2')
    assert.deepEqual(h.view('p1').chekCards.map(item => item.id), ['mimo', 'viski', 'uups', 'strah'])
    assert.equal(h.view('p2').chekCards, null)
    assert.equal(h.view('p3').chekCards, null)
})

test('Приватность: общее состояние не содержит чужих рук и колоды', () => {
    const h = atPlay({ hands: { p2: ['mimo', 'viski', 'uups', 'strah'] } })
    for (const field of ['deck', 'discard', 'showCard', 'obmenCardIndex', 'uporstvoCards', 'zarajennie', 'receivedCard']) {
        assert.equal(field in h.common(), false, field)
    }
    const wire = JSON.stringify(h.common())
    for (const id of ['mimo', 'strah']) assert.equal(wire.includes(`"id":"${id}"`), false, id)
})

test('Приватность: отметка полученной в обмене карты уходит только тому, кто её получил', () => {
    const h = started().fresh({ hands: { p2: ['analiz', 'viski', 'glyadiPoStoronam', 'uups'] } })
    h.toExchange()
    h.put('p1', 'analiz')
    h.answer('p2', 'glyadiPoStoronam')
    assert.deepEqual(h.view('p1').receivedCard, { index: 1, exchange: 1 })
    assert.deepEqual(h.view('p2').receivedCard, { index: 2, exchange: 1 })
    assert.equal(h.view('p3').receivedCard, null)
    assert.equal(h.view('p4').receivedCard, null)
    assert.equal('receivedCard' in h.common(), false)
})

test('Приватность: в общем состоянии нет поля playerHand', () => {
    const h = atPlay()
    assert.equal('playerHand' in h.common(), false)
})

test('Приватность: зритель получает общее состояние, но без рук', () => {
    const h = createGame().table(players(4))
    h.watch('p5')
    h.start()
    assert.equal(h.last('p5', 'state').phase, 1)
    assert.deepEqual(h.last('p5', 'player-state'), NO_PERSONAL_STATE)
})

// Встать из-за стола посреди партии можно, когда хост снял замок слотов. Пока игрок в зрителях, партия ничего личного
// ему не показывает: экран накладывает каждое личное сообщение на прежнее, и пропущенные поля остались бы прежними.
test('Приватность: вставший из-за стола игрок получает пустое личное состояние — показанные лично ему карты, рука и роли уходят', () => {
    // p1 вытянул «Только между нами» и показал руку p2 — заражённому.
    const h = started().fresh({ roles: { nechto: 'p1', infected: ['p2'] }, hands: { p1: ['topor', 'viski', 'analiz', 'mimo'] }, deck: ['tolkoMejduNami', 'analiz', 'topor', 'viski'] })
    h.draw('p1')
    h.panic('p1', { target: 'p2' })
    assert.deepEqual(h.view('p2').chekCards.map(item => item.id), h.hand('p1'))
    assert.deepEqual(h.view('p2').cards.map(item => item.id), h.hand('p2'))
    assert.deepEqual(h.view('p2').zarajennie, [h.slot('p2')])
    // при замке слотов, поставленном стартом партии, встать нельзя
    h.unchanged('p2', 'spectators-join')
    h.act('p1', 'toggle-lock')
    h.act('p2', 'spectators-join')
    assert.equal(h.userAt(1), null)
    assert.equal(h.common().spectators.includes('p2'), true)
    assert.deepEqual(h.last('p2', 'player-state'), NO_PERSONAL_STATE)
    // у остальных игроков их личное состояние при этом не меняется
    assert.deepEqual(h.view('p1').cards.map(item => item.id), h.hand('p1'))
    assert.equal(h.view('p3').chekCards, null)
})

test('Приватность: вернувшийся за своё место снова получает руку, роли и показанные лично ему карты', () => {
    // Вставание убирает личное состояние только из окна игрока: партия его ждёт, и показ ему ещё открыт.
    const h = started().fresh({ roles: { nechto: 'p1', infected: ['p2'] }, hands: { p1: ['topor', 'viski', 'analiz', 'mimo'] }, deck: ['tolkoMejduNami', 'analiz', 'topor', 'viski'] })
    h.draw('p1')
    h.panic('p1', { target: 'p2' })
    h.act('p1', 'toggle-lock')
    h.act('p2', 'spectators-join')
    h.seat('p2', 1)
    assert.equal(h.userAt(1), 'p2')
    assert.deepEqual(h.view('p2').chekCards.map(item => item.id), h.hand('p1'))
    assert.deepEqual(h.view('p2').cards.map(item => item.id), h.hand('p2'))
    assert.deepEqual(h.view('p2').zarajennie, [h.slot('p2')])
})

test('Приватность: общее состояние всем приходит одинаковое', () => {
    const h = atPlay()
    assert.deepEqual(h.last('p1', 'state'), h.last('p3', 'state'))
    assert.deepEqual(h.last('p2', 'state'), h.last('p4', 'state'))
})

test('Приватность: после партии роли и итоги видны всем', () => {
    const h = atPlay({ roles: { nechto: 'p2', infected: ['p3'] }, hands: { p1: ['ognemet', 'analiz', 'topor', 'viski'] } })
    h.play('p1', 'ognemet', 'p2')
    h.ok('p2')
    assert.equal(h.common().phase, 0)
    for (const user of ['p1', 'p4']) {
        assert.equal(h.view(user).nechto, h.slot('p2'))
        assert.deepEqual(h.view(user).zarajennie, [h.slot('p3')])
        assert.equal(h.view(user).cards, null)
        // в лобби отметки нет: значки на местах рисуются по итогам партии
        assert.equal(h.view(user).chelovek, null)
    }
})

test('Приватность: индикатор «следующая карта — Паника» соответствует колоде, индикатор сброса — последней карте', () => {
    const h = started().fresh({ deck: ['triChetyre', 'analiz'], roles: {} })
    h.sync()
    assert.equal(h.common().isNextCardPanika, true)
    assert.equal(h.common().isPrevCardPanika, null)
    h.draw('p1')
    assert.equal(h.common().isNextCardPanika, false)
    assert.equal(h.common().isPrevCardPanika, true)
})
