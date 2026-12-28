'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { atPanic, shown } = require('./scenario.cjs')
const { disposeGames } = require('../../kit/game.cjs')

afterEach(disposeGames)

test('«Только между нами»: свою руку видит один выбранный сосед, другой сосед её не видит', () => {
    const h = atPanic('tolkoMejduNami', { hands: { p1: ['topor', 'viski', 'analiz', 'mimo'] } })
    h.unchanged('p1', 'panic-action', h.slot('p3'), null, null, null, null)
    h.panic('p1', { target: 'p2' })
    assert.deepEqual(shown(h, 'p2'), ['topor', 'viski', 'analiz', 'mimo'])
    assert.equal(h.view('p4').chekCards, null)
    assert.equal(h.common().waitMoveSlot, h.slot('p2'))
    h.ok('p2')
    assert.deepEqual(shown(h, 'p2'), [])
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
})

test('«Только между нами»: соседа можно выбрать и с другой стороны', () => {
    const h = atPanic('tolkoMejduNami')
    h.panic('p1', { target: 'p4' })
    assert.deepEqual(shown(h, 'p4'), ['podozrenie', 'analiz', 'topor', 'viski'])
    assert.equal(h.view('p2').chekCards, null)
})

test('«Уупс»: руку видят все', () => {
    const h = atPanic('uups', { hands: { p1: ['topor', 'viski', 'analiz', 'mimo'] } })
    h.panic('p1')
    assert.deepEqual(h.common().showAllHand.map(item => item.id), ['topor', 'viski', 'analiz', 'mimo'])
    assert.deepEqual(h.last('p3', 'state').showAllHand.map(item => item.id), ['topor', 'viski', 'analiz', 'mimo'])
    assert.equal(h.common().fullTimer, 15000)
})

test('«Уупс»: показ закрывается, как только «ок» нажмут все живые, кроме показавшего, и сразу идёт обмен', () => {
    const h = atPanic('uups', { hands: { p1: ['topor', 'viski', 'analiz', 'mimo'] } })
    h.panic('p1')
    // показавшему нечего подтверждать: его «ок» ничего не меняет
    h.unchanged('p1', 'confirm-view')
    for (const user of ['p2', 'p3']) {
        h.seen(user)
        assert.equal(h.common().showAllHand.length, 4, user)
        assert.equal(h.common().phase, 2, user)
    }
    h.seen('p4')
    assert.equal(h.common().showAllHand, null)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
})

test('«Уупс»: нажали не все — показ закрывается сам, когда выйдет время', () => {
    const h = atPanic('uups')
    h.panic('p1')
    h.seen('p2')
    h.seen('p3')
    h.tick(15000)
    assert.equal(h.common().showAllHand, null)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
})

test('«Уупс»: подтверждение ждёт только от живого игрока, один раз и только пока показ открыт', () => {
    const h = atPanic('uups')
    // показа нет — команда ничего не делает
    h.unchanged('p1', 'confirm-view')
    h.panic('p1')
    // зритель и выбывший не считаются
    h.watch('s1')
    h.unchanged('s1', 'confirm-view')
    const dead = h.slot('p4')
    delete h.game.state.playerHand[dead]
    h.game.state.umerChelovekom.push(dead)
    h.unchanged('p4', 'confirm-view')
    // чью руку показали — тоже: он её и так знает
    h.unchanged('p1', 'confirm-view')
    assert.equal(h.common().showAllHand.length, 4)
    // кто уже нажал, второй раз ничего не меняет
    h.seen('p2')
    h.unchanged('p2', 'confirm-view')
    assert.equal(h.common().showAllHand.length, 4)
    // выбывшего и показавшего не ждут: двое живых нажали — показ закрыт
    h.seen('p3')
    assert.equal(h.common().phase, 3)
    // показ закрыт — подтверждение больше ничего не делает
    h.unchanged('p1', 'confirm-view')
})

test('«Уупс»: готовность с прошлого показа не считается', () => {
    const h = atPanic('uups')
    h.game.room.readyPlayers = { 0: true, 1: true, 2: true, 3: true }
    h.panic('p1')
    assert.deepEqual(h.common().readyPlayers, {})
    h.seen('p2')
    assert.equal(h.common().showAllHand.length, 4)
})

// Показ «Времени признаний» закрыт, когда его подтвердили все живые, кроме показавшего.
const seenByOthers = (h, shownUser) => h.alive().filter(user => user !== shownUser).forEach(user => h.seen(user))

test('«Время признаний»: показанные карты закрывают остальные — «ок» последнего передаёт круг, пас тоже; после полного круга идёт обмен', () => {
    const h = atPanic('vremyaPriznaniy')
    h.panic('p1')
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p1'))

    h.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    assert.deepEqual(h.common().showAllHand.map(item => item.id), ['podozrenie', 'analiz', 'topor', 'viski'])
    // свои карты показавший знает: его «ок» ничего не меняет
    h.unchanged('p1', 'confirm-view')
    for (const user of ['p2', 'p3']) {
        h.seen(user)
        assert.equal(h.common().showAllHand.length, 4, user)
        assert.equal(h.common().vremyaPriznaniySlot, h.slot('p1'), user)
    }
    h.seen('p4')
    assert.equal(h.common().showAllHand, null)
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p2'))

    // не показавшему достаточно паса
    h.ok('p2')
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p3'))
    h.ok('p3')
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p4'))

    h.panic('p4', { index: 0, index1: 1, index2: 2, index3: 3 })
    assert.equal(h.common().phase, 2)
    for (const user of ['p1', 'p2']) h.seen(user)
    assert.equal(h.common().phase, 2)
    h.seen('p3')
    assert.equal(h.common().vremyaPriznaniySlot, null)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
})

test('«Время признаний»: после показа показавший не закрывает его ни «ок», ни пасом — ждут остальных', () => {
    const h = atPanic('vremyaPriznaniy')
    h.panic('p1')
    h.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    h.unchanged('p1', 'resolve-pass-action')
    assert.equal(h.common().showAllHand.length, 4)
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p1'))
})

test('«Время признаний»: подтверждение ждёт только от живого игрока и один раз', () => {
    const h = atPanic('vremyaPriznaniy')
    // показа нет — команда ничего не делает
    h.unchanged('p2', 'confirm-view')
    h.panic('p1')
    h.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    assert.deepEqual(h.common().readyPlayers, {})
    h.watch('s1')
    h.unchanged('s1', 'confirm-view')
    const dead = h.slot('p4')
    delete h.game.state.playerHand[dead]
    h.game.state.umerChelovekom.push(dead)
    h.unchanged('p4', 'confirm-view')
    // кто уже нажал, второй раз ничего не меняет
    h.seen('p2')
    h.unchanged('p2', 'confirm-view')
    assert.equal(h.common().showAllHand.length, 4)
    // выбывшего и показавшего не ждут: второй живой нажал — показ закрыт
    h.seen('p3')
    assert.equal(h.common().showAllHand, null)
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p2'))
    // показ закрыт — подтверждение больше ничего не делает
    h.unchanged('p3', 'confirm-view')
})

test('«Время признаний»: нажали не все — показ закрывается сам, когда выйдет время, и круг идёт дальше', () => {
    const h = atPanic('vremyaPriznaniy')
    h.panic('p1')
    h.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    h.seen('p2')
    h.seen('p3')
    h.tick(15000)
    assert.equal(h.common().showAllHand, null)
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p2'))
    // нажатое на прошедшем показе следующий шаг не закрывает
    assert.deepEqual(h.common().readyPlayers, {})
})

test('«Время признаний»: готовность с прошлого показа не считается — каждый показ смотрят заново', () => {
    const h = atPanic('vremyaPriznaniy')
    h.panic('p1')
    h.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    seenByOthers(h, 'p1')
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p2'))
    h.ok('p2')
    h.panic('p3', { index: 0, index1: 1, index2: 2, index3: 3 })
    assert.deepEqual(h.common().readyPlayers, {})
    h.seen('p4')
    assert.equal(h.common().showAllHand.length, 4)
    h.seen('p1')
    assert.equal(h.common().showAllHand.length, 4)
    h.seen('p2')
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p4'))
})

test('«Время признаний»: показ «Заражения» останавливает круг', () => {
    const h = atPanic('vremyaPriznaniy', { hands: { p2: [['zarajenie', 2], 'analiz', 'viski', 'mimo'] }, roles: { infected: ['p2'] } })
    h.panic('p1')
    h.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    seenByOthers(h, 'p1')
    assert.equal(h.common().vremyaPriznaniySlot, h.slot('p2'))
    h.panic('p2', { index: 0 })
    assert.deepEqual(h.common().showAllHand.map(item => item.id), ['zarajenie'])
    for (const user of ['p3', 'p4']) h.seen(user)
    assert.equal(h.common().phase, 2)
    h.seen('p1')
    assert.equal(h.common().vremyaPriznaniySlot, null)
    assert.equal(h.common().currentPanika, null)
    assert.equal(h.common().phase, 3)
    // круг закончен: p3 показать карту уже не может
    h.unchanged('p3', 'panic-action', null, 0, 1, 2, 3)
})

test('«Время признаний»: без «Заражения» показывают не меньше 4 карт, с «Заражением» — хотя бы одну такую', () => {
    const human = atPanic('vremyaPriznaniy')
    human.panic('p1')
    human.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    seenByOthers(human, 'p1')
    human.unchanged('p2', 'panic-action', null, 0, 1, 2, null)
    human.panic('p2', { index: 0, index1: 1, index2: 2, index3: 3 })
    assert.equal(human.common().vremyaPriznaniySlot, human.slot('p2'))

    const infected = atPanic('vremyaPriznaniy', { hands: { p2: [['zarajenie', 2], 'analiz', 'viski', 'mimo'] }, roles: { infected: ['p2'] } })
    infected.panic('p1')
    infected.panic('p1', { index: 0, index1: 1, index2: 2, index3: 3 })
    seenByOthers(infected, 'p1')
    // три карты без «Заражения» — не считается
    infected.unchanged('p2', 'panic-action', null, 1, 2, 3, null)
    infected.panic('p2', { index: 0 })
    assert.deepEqual(infected.common().showAllHand.map(item => item.id), ['zarajenie'])
})
