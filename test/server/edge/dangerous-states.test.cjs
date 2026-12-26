'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const started = () => createGame().table(players(4)).start()
const current = (h) => h.userAt(h.common().currentPlayer)

test('Край: колода и сброс пусты при взятии карты — игрок просто продолжает ход, без внутренней ошибки', () => {
    const h = started().fresh({ deck: [], discard: [] })
    h.draw('p1')
    assert.equal(h.errors.length, 0, `сервер записал ошибку: ${h.errors.join('; ')}`)
    assert.equal(h.hand('p1').length, 4)
})

test('Край: колода и сброс пусты при взятии карты — игра остаётся рабочей', () => {
    const h = started().fresh({ deck: [], discard: [] })
    h.draw('p1')
    assert.equal(h.phase(), 2)
    h.drop('p1', 'topor')
    h.put('p1', 'analiz')
    h.answer('p2', 'analiz')
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
})

test('Край: ошибка внутри обработчика не роняет игру: ошибка ушла в лог платформы, следующие ходы работают', () => {
    const h = started().fresh().allowErrors()
    // Подпортим состояние прямо в комнате: у текущего игрока пропала рука.
    const hand = h.game.state.playerHand[h.slot('p1')]
    h.game.state.playerHand[h.slot('p1')] = undefined
    h.act('p1', 'grab-card')
    assert.equal(h.errors.length, 1)
    assert.equal(h.consoleErrors.length, 1)
    // рука на месте — партия продолжается
    h.game.state.playerHand[h.slot('p1')] = hand
    h.drop('p1', 'topor')
    h.put('p1', 'analiz')
    h.answer('p2', 'analiz')
    assert.equal(current(h), 'p2')
    assert.equal(h.common().phase, 1)
})

test('Край: колода и сброс пусты, а игрок сыграл «Упорство» — брать нечего, карта не играется', () => {
    const h = started().fresh({ hands: { p1: ['uporstvo', 'topor', 'viski', 'analiz'] }, deck: ['podozrenie'] })
    h.toPlay()
    // p1 взял последнюю карту: колода и сброс пусты
    const before = h.digest()
    h.play('p1', 'uporstvo')
    assert.equal(h.errors.length, 0, `сервер записал ошибку: ${h.errors.join('; ')}`)
    assert.equal(h.digest(), before, 'карта осталась в руке, ход продолжается')
})

test('Край: таймеры хоста должны быть числами из допустимых пределов', () => {
    for (const value of [NaN, 'x', null, undefined, -5, 0, Infinity, 1e308]) {
        const h = createGame().table(players(4))
        h.act('p1', 'set-timer', value, value)
        assert.deepEqual([h.common().smallTimer, h.common().bigTimer], [15, 35], `значение ${String(value)}`)
    }
})

test('Край: после попытки задать неверные таймеры партия идёт с прежними таймерами', () => {
    const h = started().fresh()
    h.act('p1', 'set-timer', NaN, 'x')
    h.act('p1', 'set-timer', 0, -5)
    h.act('p1', 'set-timer', 70, 10)
    h.act('p1', 'set-timer', 5, 100)
    assert.deepEqual([h.game.room.smallTimer, h.game.room.bigTimer], [15, 35])
    h.tick(15000)
    assert.equal(h.phase(), 2)
    h.tick(35000)
    assert.equal(h.phase(), 3)
})

test('Край: передача хоста несуществующему игроку не должна оставлять комнату без хоста', () => {
    const h = createGame().table(players(4))
    h.unchanged('p1', 'give-host', 'ghost')
    h.unchanged('p1', 'give-host', null)
    h.unchanged('p1', 'give-host', undefined)
    assert.equal(h.game.room.hostId, 'p1')
})

test('Край: старт дважды подряд и остановка без игры не ломают комнату', () => {
    const h = createGame().table(players(4))
    h.act('p1', 'abort-game')
    h.act('p1', 'start-game')
    h.unchanged('p1', 'start-game')
    assert.equal(h.common().phase, 1)
    for (const user of players(4)) assert.equal(h.hand(user).length, 4)
})

test('Край: игрок вышел и зашёл обратно во время партии — рука и роль на месте', () => {
    const h = started().fresh({ hands: { p1: ['nechto', 'topor', 'viski', 'analiz'] }, roles: { nechto: 'p1' } })
    const hand = h.hand('p1')
    h.leave('p1')
    assert.equal(h.game.getActivePlayerCount(), 3)
    assert.equal(h.isAlive('p1'), true)
    h.join('p1')
    h.sync()
    assert.deepEqual(h.hand('p1'), hand)
    assert.equal(h.isNechto('p1'), true)
    assert.equal(h.view('p1').nechto, h.slot('p1'))
})

test('Край: за вышедшего игрока ходы делает таймер, партия не встаёт', () => {
    const h = started().fresh()
    h.leave('p1')
    h.tick(15000)
    assert.equal(h.common().phase, 2)
    assert.equal(h.hand('p1').length, 5)
    h.tick(35000)
    h.tick(35000)
    h.tick(35000)
    assert.equal(current(h), 'p2')
    assert.equal(h.common().phase, 1)
})
