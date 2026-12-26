'use strict'
const { test, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { withSettings } = require('../../kit/platform.cjs')
const { createGame, disposeGames, seedRandom } = require('../../kit/game.cjs')
const init = require('../../../module.cjs')

afterEach(disposeGames)

const KEKS = ['kek0', null, 'kek2', null, 'kek4', null, 'kek6', null, null, null, null, null]
const KEKS_QUARANTINE = { 0: 10, 2: 10, 4: 10, 6: 10 }
const current = (h) => h.userAt(h.common().currentPlayer)

// Тестовый режим — настройка модуля, а не комнаты: она читается всю партию.
// Поэтому в тестовом режиме проходит весь тест, от создания комнаты до конца.
const testMode = (run) => withSettings({ testMode: true }, run)
// Вошёл в комнату и сел на место.
const sit = (h, user, slot) => {
    h.join(user)
    h.seat(user, slot)
}
// Комната тестового режима, где единственный живой игрок — с «test» в нике, на первом свободном месте.
const kekRoom = () => {
    const h = createGame()
    sit(h, 'test-igor', 1)
    return h
}

test('Тестовый режим выключен по умолчанию: комната пуста, а игрок с «test» в нике играет как все', () => {
    assert.equal(init.settings.testMode, false)
    const h = createGame()
    h.join('test-igor')
    assert.deepEqual(h.common().playerSlots, Array(12).fill(null))
    h.table(['test-igor', 'p2', 'p3', 'p4'])
    h.start()
    assert.equal(current(h), 'test-igor')
    assert.equal(h.common().fullTimer, 15000)
    h.draw('test-igor')
    assert.equal(h.common().fullTimer, 35000)
    h.fresh({ roles: { nechto: 'p2', infected: ['p3'] } })
    h.toPlay()
    assert.equal(h.view('test-igor').nechto, null)
    assert.equal(h.view('test-igor').zarajennie, null)
})

test('Тестовый режим: в новой комнате уже сидят «кеки» — на местах 0, 2, 4, 6, с карантином на десять ходов', () => testMode(() => {
    const h = createGame()
    h.join('test-igor')
    assert.deepEqual(h.common().playerSlots, KEKS)
    assert.deepEqual(h.common().karantin, KEKS_QUARANTINE)
    assert.deepEqual(h.common().playerNames, {
        kek0: 'kek0',
        kek2: 'kek2',
        kek4: 'kek4',
        kek6: 'kek6',
        'test-igor': 'test-igor',
    })
}))

test('Тестовый режим: на старте места не перемешиваются и карантин «кеков» не сбрасывается', () => {
    // Перемешивание настоящее: с несмешивающей заглушкой стола этот случай не отличить от обычной игры.
    const seats = (settings, users) => withSettings(settings, () => {
        const h = createGame()
        // Стол фиксирует случайность своими заглушками — зерно задаётся после него.
        seedRandom(3)
        users.forEach(([user, slot]) => sit(h, user, slot))
        const before = [...h.common().playerSlots]
        h.start()
        return { before, after: h.common().playerSlots, karantin: h.common().karantin }
    })
    const usual = seats({}, [['p1', 0], ['p2', 1], ['p3', 2], ['p4', 3]])
    assert.notDeepEqual(usual.after, usual.before, 'в обычной игре места перемешиваются')
    assert.deepEqual(usual.karantin, {})
    const testing = seats({ testMode: true }, [['test-igor', 1]])
    assert.deepEqual(testing.after, testing.before)
    assert.deepEqual(testing.karantin, KEKS_QUARANTINE)
})

test('Тестовый режим: игрок с «test» в нике ходит первым, и партия отмечена в журнале', () => testMode(() => {
    const h = kekRoom().start()
    assert.equal(current(h), 'test-igor')
    assert.deepEqual(h.common().gameLog.slice(0, 3), [
        { action: 'start-game', nechto: true },
        { action: 'test-mode' },
        { action: 'start-round', actors: ['test-igor'] },
    ])
}))

test('Тестовый режим: первым ходит игрок с «test» в нике за столом, даже если раньше в комнату вошёл зритель с «test»', () => testMode(() => {
    const h = createGame()
    h.watch('test-guest')
    sit(h, 'test-igor', 1)
    h.start()
    assert.equal(current(h), 'test-igor')
}))

test('Тестовый режим: у игрока с «test» в нике на взятие карты 10 секунд, на розыгрыш 15', () => testMode(() => {
    const h = kekRoom().start()
    assert.equal(h.common().fullTimer, 10000)
    h.tick(9900)
    assert.equal(h.common().phase, 1, 'до исхода десяти секунд сервер за игрока не ходит')
    h.draw('test-igor')
    assert.equal(h.common().fullTimer, 15000)
    h.tick(14900)
    assert.equal(h.common().phase, 2)
    assert.equal(h.discardIds().length, 0)
    h.tick(100)
    assert.equal(h.discardIds().length, 1, 'время вышло — сервер сбросил карту за игрока')
    // Сосед справа — «кек» в карантине: обмена нет, сразу ходит он.
    assert.equal(current(h), 'kek2')
}))

test('Тестовый режим: «кеки» ходят сами, по 0,4 секунды на шаг, и карантин у них тает по ходу', () => testMode(() => {
    const h = kekRoom().start()
    h.toExchange('test-igor')
    assert.equal(current(h), 'kek2')
    assert.equal(h.common().fullTimer, 400)
    h.tick(300)
    assert.equal(h.common().phase, 1)
    h.tick(100)
    assert.equal(h.common().phase, 2)
    assert.equal(h.hand('kek2').length, 5, 'сервер взял карту за «кека»')
    h.tick(400)
    assert.equal(current(h), 'kek4')
    assert.deepEqual(h.common().karantin, { 0: 10, 2: 9, 4: 10, 6: 10 })
    // Остальные «кеки» берут и сбрасывают по карте — и ход снова у игрока.
    for (let step = 0; step < 24; step++) h.tick(100)
    assert.equal(current(h), 'test-igor')
    assert.equal(h.common().phase, 1)
    assert.equal(h.common().fullTimer, 10000)
    assert.deepEqual(h.common().karantin, { 0: 9, 2: 9, 4: 9, 6: 9 })
}))

test('Тестовый режим: конец таймера считается только у игрока — шаги «кеков» по 0,4 секунды сигнала не дают', () => testMode(() => {
    const h = kekRoom().start()
    h.toExchange('test-igor')
    for (let step = 0; step < 60 && current(h) !== 'test-igor'; step++) h.tick(100)
    assert.equal(current(h), 'test-igor')
    assert.equal(h.common().timerEnds, 0, 'шаги «кеков» прошли — счётчик концов таймера не тронут')
    h.tick(9900)
    assert.equal(h.common().timerEnds, 0, 'пока время игрока не вышло, счётчик не растёт')
    h.tick(100)
    assert.equal(h.common().timerEnds, 1, 'время игрока вышло — счётчик вырос')
}))

test('Тестовый режим: игрок с «test» в нике видит, кто Нечто и кто заражён', () => testMode(() => {
    const h = kekRoom().start()
    h.fresh({ roles: { nechto: 'kek4', infected: ['kek6', 'test-igor'] }, turn: 'test-igor' })
    h.toPlay('test-igor')
    assert.equal(h.view('test-igor').nechto, 4)
    assert.deepEqual(h.view('test-igor').zarajennie, [6, 1])
    assert.deepEqual(h.view('test-igor').cards.map(item => item.id), h.hand('test-igor'), 'руку он видит только свою')
}))

test('Тестовый режим: игрок без «test» в нике и зритель с «test» в нике ролей не видят', () => testMode(() => {
    const h = createGame()
    sit(h, 'igor', 1)
    h.start()
    h.watch('test-guest')
    assert.equal(h.view('igor').nechto, null)
    assert.equal(h.view('igor').zarajennie, null)
    // свою роль он всё равно видит
    assert.equal(h.view('igor').chelovek, h.slot('igor'))
    assert.deepEqual(h.last('test-guest', 'player-state'), {})
}))

test('Тестовый режим: отметка о роли игрока с «test» в нике следует его роли — человек или заражённый', () => testMode(() => {
    const h = kekRoom().start()
    h.fresh({ roles: {}, turn: 'test-igor' })
    h.draw('test-igor')
    assert.equal(h.view('test-igor').chelovek, h.slot('test-igor'), 'человек видит отметку человека')
    h.fresh({ roles: { nechto: 'kek4', infected: ['test-igor'] }, turn: 'test-igor' })
    // В фазе розыгрыша карту не берут: команда ничего не меняет и лишь повторяет состояние игрокам.
    h.unchanged('test-igor', 'grab-card')
    assert.equal(h.view('test-igor').chelovek, null, 'заражённому отметка не нужна: он видит себя в списке заражённых')
    assert.deepEqual(h.view('test-igor').zarajennie, [h.slot('test-igor')])
}))

test('Тестовый режим: без игрока с «test» в нике партию начинают «кеки» и ходят в ней сами', () => testMode(() => {
    const h = createGame()
    sit(h, 'igor', 1)
    h.start()
    assert.equal(current(h), 'kek0')
    assert.equal(h.common().fullTimer, 400)
}))

test('Тестовый режим: время на ответ — того, кто отвечает: 15 секунд у игрока с «test» в нике, 0,4 у остальных', () => testMode(() => {
    const h = createGame()
    sit(h, 'igor', 1)
    sit(h, 'test-b', 3)
    // Хост убрал «кека» между ними — теперь игроки соседи.
    h.act('host', 'remove-player', 'kek2')
    h.start()
    // Первый ход — у игрока с «test» в нике; дальше «кеки» проходят круг, и очередь доходит до игрока без «test».
    h.toExchange('test-b')
    for (let step = 0; step < 24; step++) h.tick(100)
    assert.equal(current(h), 'igor')
    h.toExchange('igor')
    assert.equal(h.common().phase, 3)
    assert.equal(h.common().target, 3)
    assert.equal(h.common().fullTimer, 400, 'карту на обмен кладёт игрок без «test» в нике')
    h.put('igor', h.hand('igor')[0])
    assert.equal(h.common().fullTimer, 15000, 'отвечает игрок с «test» в нике')
    h.tick(14900)
    assert.equal(h.common().phase, 3, 'сервер не отвечает за него раньше времени')
    h.tick(100)
    assert.equal(h.common().phase, 1, 'время вышло — сервер ответил за него')
    assert.equal(current(h), 'test-b')
}))
