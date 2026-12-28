'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { createGame, disposeGames, players } = require('../../kit/game.cjs')

afterEach(disposeGames)

const HANDS = {
    p2: ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'],
    p3: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
    p4: ['podozrenie', 'karantin', 'smativayUdochki', 'strah'],
}
const DECK = ['podozrenie', 'viski', 'glyadiPoStoronam', 'karantin', 'analiz', 'mimo']
// Партия, в которой ход p1 дошёл до розыгрыша: в руке 5 карт, последняя — взятая только что.
const atPlay = ({ hands = {}, roles, deck = DECK } = {}) => {
    const h = createGame()
    h.table(players(4)).start()
    h.fresh({ hands: { ...HANDS, ...hands }, roles, deck })
    h.toPlay()
    return h
}
const current = (h) => h.userAt(h.common().currentPlayer)
const target = (h) => h.userAt(h.common().target)
// Карты, показанные лично игроку.
const shown = (h, user) => (h.view(user).chekCards ?? []).map(item => item.id)
const kill = (h, ...users) => {
    for (const user of users) {
        const slot = h.slot(user)
        delete h.game.state.playerHand[slot]
        h.game.state.umerChelovekom.push(slot)
    }
}

test('«Огнемёт»: цель ждёт ответа, после выбывания обмен идёт со следующим живым', () => {
    const h = atPlay({ hands: { p1: ['ognemet', 'topor', 'viski', 'analiz'] } })
    h.play('p1', 'ognemet', 'p2')
    assert.equal(h.common().action, 'ognemet')
    assert.equal(target(h), 'p2')
    assert.equal(h.common().waitMoveSlot, h.slot('p2'))
    h.ok('p2')
    assert.deepEqual(h.alive(), ['p1', 'p3', 'p4'])
    assert.equal(h.common().action, null)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p3')
})

test('«Огнемёт»: «Никакого шашлыка!» спасает, у соседа новая карта из колоды', () => {
    const h = atPlay({ hands: { p1: ['ognemet', 'topor', 'viski', 'analiz'], p2: ['nikakogoShahlika', 'analiz', 'viski', 'mimo'] } })
    h.play('p1', 'ognemet', 'p2')
    h.respond('p2', 'nikakogoShahlika')
    assert.equal(h.isAlive('p2'), true)
    assert.deepEqual(h.hand('p2'), ['analiz', 'viski', 'mimo', 'viski'])
    assert.equal(h.discardIds().includes('nikakogoShahlika'), true)
    assert.equal(h.discardIds().includes('ognemet'), true)
    assert.equal(h.common().phase, 3)
})

test('«Огнемёт» не действует через дверь', () => {
    const h = atPlay({ hands: { p1: ['ognemet', 'topor', 'viski', 'analiz'] } })
    h.door('p1', 'p2')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'ognemet'), h.slot('p2'))
    assert.equal(h.isAlive('p2'), true)
})

test('«Огнемёт»: цель на карантине выбрать нельзя', () => {
    const h = atPlay({ hands: { p1: ['ognemet', 'topor', 'viski', 'analiz'] } })
    h.quarantine('p2')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'ognemet'), h.slot('p2'))
})

test('«Анализ»: инициатор видит всю руку соседа, сосед его руку не видит; после подтверждения идёт обмен', () => {
    const h = atPlay({ hands: { p1: ['analiz', 'topor', 'viski', 'analiz'] } })
    h.play('p1', 'analiz', 'p2')
    assert.deepEqual(shown(h, 'p1'), ['analiz', 'viski', 'glyadiPoStoronam', 'mimo'])
    assert.equal(h.view('p2').chekCards, null)
    assert.deepEqual(shown(h, 'p3'), [])
    assert.equal(h.common().waitMoveSlot, h.slot('p1'))
    h.ok('p1')
    assert.deepEqual(shown(h, 'p1'), [])
    assert.equal(h.common().phase, 3)
})

test('«Подозрение»: открыта одна случайная карта соседа, её видят оба', () => {
    const h = atPlay()
    h.play('p1', 'podozrenie', 'p2')
    assert.equal(shown(h, 'p1').length, 1)
    assert.deepEqual(shown(h, 'p1'), shown(h, 'p2'))
    assert.equal(h.hand('p2').includes(shown(h, 'p1')[0]), true)
    assert.deepEqual(shown(h, 'p3'), [])
    h.ok('p1')
    assert.equal(h.common().phase, 3)
})

const SHOWN_HAND = ['analiz', 'topor', 'viski', 'podozrenie']
// Партия, в которой p1 сыграл «Виски»: его рука открыта всем.
const viskiShown = () => {
    const h = atPlay({ hands: { p1: ['viski', 'analiz', 'topor', 'viski'] } })
    h.play('p1', 'viski')
    assert.deepEqual((h.common().showAllHand ?? []).map(item => item.id), SHOWN_HAND)
    return h
}

test('«Виски»: руку видят все игроки', () => {
    const h = viskiShown()
    assert.deepEqual(h.last('p3', 'state').showAllHand.map(item => item.id), SHOWN_HAND)
    assert.deepEqual(h.last('p4', 'state').showAllHand.map(item => item.id), SHOWN_HAND)
    assert.equal(h.common().fullTimer, 15000)
})

test('«Виски»: показ закрывается, как только «ок» нажмут все живые, кроме показавшего, и сразу идёт обмен', () => {
    const h = viskiShown()
    // показавшему нечего подтверждать: его «ок» ничего не меняет
    h.unchanged('p1', 'confirm-view')
    for (const user of ['p2', 'p3']) {
        h.seen(user)
        assert.deepEqual((h.common().showAllHand ?? []).map(item => item.id), SHOWN_HAND)
        assert.equal(h.common().phase, 2)
    }
    h.seen('p4')
    assert.equal(h.common().showAllHand, null)
    assert.equal(h.common().action, null)
    assert.equal(h.common().phase, 3)
})

test('«Виски»: подтверждение ждёт только от живого игрока, кроме показавшего, один раз и только пока показ открыт', () => {
    const h = atPlay({ hands: { p1: ['viski', 'analiz', 'topor', 'viski'] } })
    // показа нет — команда ничего не делает
    h.unchanged('p1', 'confirm-view')
    h.play('p1', 'viski')
    // зритель и выбывший не считаются
    h.watch('s1')
    h.unchanged('s1', 'confirm-view')
    kill(h, 'p4')
    h.unchanged('p4', 'confirm-view')
    // чью руку показали — тоже: он её и так знает
    h.unchanged('p1', 'confirm-view')
    // кто уже нажал, второй раз ничего не меняет
    h.seen('p2')
    h.unchanged('p2', 'confirm-view')
    assert.deepEqual((h.common().showAllHand ?? []).map(item => item.id), SHOWN_HAND)
    // выбывшего и показавшего не ждут: двое живых нажали — показ закрыт
    h.seen('p3')
    assert.equal(h.common().showAllHand, null)
    assert.equal(h.common().phase, 3)
    // показ закрыт — подтверждение больше ничего не делает
    h.unchanged('p1', 'confirm-view')
})

test('«Виски»: остальные не нажали — показ держится до конца времени, «ок» показавшего его не закрывает', () => {
    const h = viskiShown()
    h.seen('p2')
    h.unchanged('p1', 'confirm-view')
    // до сигнала конца таймера показ ещё открыт
    h.tick(11300)
    assert.deepEqual((h.common().showAllHand ?? []).map(item => item.id), SHOWN_HAND)
    h.tick(3700)
    assert.equal(h.common().showAllHand, null)
    assert.equal(h.common().action, null)
    assert.equal(h.common().phase, 3)
})

test('«Виски»: подтверждения собираются заново, готовность с прошлого показа не считается', () => {
    const h = atPlay({ hands: { p1: ['viski', 'analiz', 'topor', 'viski'] } })
    h.game.room.readyPlayers = { 0: true, 1: true, 2: true, 3: true }
    h.play('p1', 'viski')
    assert.deepEqual(h.common().readyPlayers, {})
    h.seen('p2')
    assert.deepEqual((h.common().showAllHand ?? []).map(item => item.id), SHOWN_HAND)
})

test('«Топор»: убирает дверь между игроком и соседом', () => {
    const h = atPlay({ hands: { p1: ['topor', 'viski', 'analiz', 'mimo'] } })
    h.door('p1', 'p2')
    h.play('p1', 'topor', 'p2')
    assert.equal(h.hasDoor('p1', 'p2'), false)
    assert.equal(h.discardIds().includes('zakolchennayDver'), true)
    assert.equal(h.discardIds().includes('topor'), true)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
})

test('«Топор»: снимает карантин с соседа, на себя не играет', () => {
    const h = atPlay({ hands: { p1: ['topor', 'topor', 'analiz', 'mimo'] } })
    h.quarantine('p2', 1)
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'topor'), h.slot('p1'))
    h.play('p1', 'topor', 'p2')
    assert.equal(h.game.room.karantin[h.slot('p2')], undefined)
    assert.equal(h.discardIds().includes('karantin'), true)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p2')
})

test('«Меняемся местами!»: игроки поменялись местами, при них остались рука и роль, дальше обмен с новым соседом', () => {
    const h = atPlay({ hands: { p1: ['menyaemsyaMestami', 'topor', 'viski', 'analiz'] }, roles: { nechto: 'p1' } })
    h.play('p1', 'menyaemsyaMestami', 'p2')
    assert.equal(h.common().action, 'menyaemsyaMestami')
    h.ok('p2')
    assert.equal(h.slot('p1'), 1)
    assert.equal(h.slot('p2'), 0)
    assert.deepEqual(h.hand('p1'), ['topor', 'viski', 'analiz', 'podozrenie'])
    assert.equal(h.isNechto('p1'), true)
    assert.equal(h.common().startSlotColor.p1, 0)
    // цвета мест поехали вместе с игроками: на место 1 приехал розовый, на место 0 — красный
    assert.deepEqual(h.common().slotColors.slice(0, 2), [1, 0])
    assert.equal(h.common().phase, 3)
    assert.equal(current(h), 'p1')
    assert.equal(target(h), 'p3')
})

test('«Меняемся местами!» и «Сматывай удочки!» отменяются картой «Мне и здесь неплохо»', () => {
    const stay = ['mneIZdesNePloha', 'analiz', 'viski', 'mimo']
    const first = atPlay({ hands: { p1: ['menyaemsyaMestami', 'topor', 'viski', 'analiz'], p2: stay } })
    first.play('p1', 'menyaemsyaMestami', 'p2')
    first.respond('p2', 'mneIZdesNePloha')
    assert.equal(first.slot('p1'), 0)
    assert.equal(first.slot('p2'), 1)
    assert.equal(first.common().phase, 3)
    assert.equal(first.hand('p2').length, 4)

    const second = atPlay({ hands: { p1: ['smativayUdochki', 'topor', 'viski', 'analiz'], p3: stay } })
    second.play('p1', 'smativayUdochki', 'p3')
    second.respond('p3', 'mneIZdesNePloha')
    assert.equal(second.slot('p1'), 0)
    assert.equal(second.slot('p3'), 2)
    assert.equal(second.common().phase, 3)
})

test('«Сматывай удочки!»: пересадка с любым игроком не на карантине', () => {
    const blocked = atPlay({ hands: { p1: ['smativayUdochki', 'topor', 'viski', 'analiz'] } })
    blocked.quarantine('p4')
    blocked.unchanged('p1', 'play-card', blocked.indexOf('p1', 'smativayUdochki'), blocked.slot('p4'))

    const h = atPlay({ hands: { p1: ['smativayUdochki', 'topor', 'viski', 'analiz'] } })
    h.play('p1', 'smativayUdochki', 'p3')
    h.ok('p3')
    assert.equal(h.slot('p1'), 2)
    assert.equal(h.slot('p3'), 0)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p4')
})

test('«Соблазн»: обмен одной картой с любым игроком не на карантине, обычного обмена за ним нет', () => {
    const h = atPlay({ hands: { p1: ['soblazn', 'topor', 'viski', 'analiz'] } })
    h.quarantine('p4')
    h.unchanged('p1', 'play-card', h.indexOf('p1', 'soblazn'), h.slot('p4'))
    h.play('p1', 'soblazn', 'p3')
    h.respond('p1', 'analiz')
    assert.equal(h.common().isObmenReady, true)
    assert.equal(h.common().waitMoveSlot, h.slot('p3'))
    h.act('p3', 'resolve-soblazn', h.indexOf('p3', 'karantin'))
    assert.deepEqual(h.hand('p1'), ['topor', 'viski', 'karantin', 'podozrenie'])
    assert.deepEqual(h.hand('p3'), ['podozrenie', 'analiz', 'smativayUdochki', 'strah'])
    assert.equal(h.common().phase, 1)
    assert.equal(current(h), 'p2')
    assert.deepEqual(h.hand('p2'), HANDS.p2)
})

test('«Соблазн»: Нечто заражает через него так же, как через обычный обмен', () => {
    const h = atPlay({ hands: { p1: ['soblazn', ['zarajenie', 4], 'viski', 'analiz'] }, roles: { nechto: 'p1' } })
    h.play('p1', 'soblazn', 'p3')
    h.respond('p1', 'zarajenie')
    h.act('p3', 'resolve-soblazn', h.indexOf('p3', 'karantin'))
    assert.equal(h.isInfected('p3'), true)
    assert.equal(h.hand('p3').includes('zarajenie'), true)
})

test('«Упорство»: взято 3 карты, 1 осталась, 2 ушли в сброс, после этого можно сыграть или сбросить карту', () => {
    const h = atPlay({ hands: { p1: ['uporstvo', 'analiz', 'topor', 'viski'] }, deck: ['podozrenie', 'strah', 'mimo', 'netUjSpasibo', 'uups'] })
    h.play('p1', 'uporstvo')
    assert.deepEqual(shown(h, 'p1'), ['strah', 'mimo', 'netUjSpasibo'])
    assert.equal(h.common().action, 'uporstvo')
    // Пока карта из трёх не выбрана, рука неполная: сыграть или сбросить другую карту сервер не примет.
    h.unchanged('p1', 'play-card', 0, null)
    h.unchanged('p1', 'drop-card', 0)
    h.choose('p1', 1)
    assert.deepEqual(h.hand('p1'), ['analiz', 'topor', 'viski', 'podozrenie', 'mimo'])
    for (const id of ['uporstvo', 'strah', 'netUjSpasibo']) assert.equal(h.discardIds().includes(id), true, id)
    assert.equal(h.common().action, null)
    assert.equal(h.common().phase, 2)
    h.drop('p1', 'mimo')
    assert.equal(h.common().phase, 3)
})

test('«Упорство»: если среди трёх карт есть «Нечто», выбрать другую нельзя', () => {
    const h = atPlay({ hands: { p1: ['uporstvo', 'analiz', 'topor', 'viski'] }, deck: ['podozrenie', 'nechto', 'strah', 'mimo'], roles: {} })
    h.play('p1', 'uporstvo')
    h.unchanged('p1', 'resolve-action', 1)
    h.choose('p1', 0)
    assert.equal(h.isNechto('p1'), true)
    assert.equal(h.hand('p1').includes('nechto'), true)
})

test('«Гляди по сторонам!»: направление хода меняется, обмен и следующий ход идут в другую сторону', () => {
    const h = atPlay({ hands: { p1: ['glyadiPoStoronam', 'topor', 'viski', 'analiz'] } })
    h.play('p1', 'glyadiPoStoronam')
    assert.equal(h.common().invertDirection, true)
    assert.equal(h.common().phase, 3)
    assert.equal(target(h), 'p4')
    h.put('p1', 'topor')
    h.answer('p4', 'podozrenie')
    assert.equal(current(h), 'p4')
})

test('Карту «на соседа» нельзя сыграть на несоседа, на себя, на пустой слот или выбывшего', () => {
    const h = atPlay({ hands: { p1: ['analiz', 'ognemet', 'topor', 'viski'] } })
    const analiz = h.indexOf('p1', 'analiz')
    h.unchanged('p1', 'play-card', analiz, h.slot('p3'))
    h.unchanged('p1', 'play-card', analiz, h.slot('p1'))
    h.unchanged('p1', 'play-card', analiz, 5)
    kill(h, 'p2')
    h.unchanged('p1', 'play-card', analiz, h.slot('p2'))
    // после гибели p2 соседом стал p3
    h.play('p1', 'analiz', 'p3')
    assert.equal(target(h), 'p3')
})
