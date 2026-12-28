import { afterEach, describe, expect, it } from 'vitest'
import { playing, stoppedOffStart } from '../kit/fake-socket'
import { card, closeScreens, openScreen, players } from '../kit/screen'

// Выключенный звук запоминается между запусками: после каждого теста он снова включён.
afterEach(() => {
    closeScreens()
    localStorage.removeItem('offZvuk')
})

const HAND = [card('ognemet', { target: 'sosed' }), card('topor'), card('viski'), card('analiz')]

const game = {
    teamsLocked: true,
    phase: 1,
    currentPlayer: 1,
    playerSlots: ['p1', 'p2', 'p3', 'p4', ...Array(8).fill(null)],
    playerNames: { p1: 'p1', p2: 'p2', p3: 'p3', p4: 'p4' },
    onlinePlayers: ['p1', 'p2', 'p3', 'p4'],
    survivors: [0, 1, 2, 3],
}

// Звуки, которые сыграли при переходе из одного состояния в другое.
async function soundsBetween(before: object, after: object, ownBefore: object = {}, ownAfter: object = ownBefore) {
    const screen = await openScreen('p1')
    await screen.state({ ...game, ...before })
    await screen.own(ownBefore)
    const heard = screen.sounds().length
    await screen.state({ ...game, ...before, ...after })
    await screen.own(ownAfter)
    return screen.sounds().slice(heard)
}

// Экран в заданном состоянии, затем сообщения сервера по одному — как они приходят в настоящей партии.
// Возвращаются звуки, сыгранные на этих сообщениях.
type Message = [kind: 'state' | 'own', data: object]
async function hear(start: object, own: object, messages: Message[]) {
    const screen = await openScreen('p1')
    await screen.state({ ...game, ...start })
    await screen.own(own)
    const heard = screen.sounds().length
    for (const [kind, data] of messages) {
        if (kind === 'state') await screen.state(data)
        else await screen.own(data)
    }
    return screen.sounds().slice(heard)
}

describe('Звуки на события игры', () => {
    it('начало моего хода', async () => {
        expect(await soundsBetween({ currentPlayer: 1 }, { currentPlayer: 0 })).toEqual(['startRound.mp3'])
    })

    it('чужой ход — без звука', async () => {
        expect(await soundsBetween({ currentPlayer: 0 }, { currentPlayer: 3 })).toEqual([])
    })

    it('старт партии: с «Нечто» в руках и без', async () => {
        expect(await soundsBetween({ phase: 0, currentPlayer: null }, { phase: 1, startWithNechto: true })).toContain('startWithNechto.mp3')
        expect(await soundsBetween({ phase: 0, currentPlayer: null }, { phase: 1, startWithNechto: false })).toContain('startGame.mp3')
    })

    it('появилась «Паника»', async () => {
        expect(await soundsBetween({}, { currentPanika: card('uups', { type: 'panika' }) })).toContain('panika.mp3')
    })

    it('я взял карту', async () => {
        expect(await soundsBetween({ phase: 1, currentPlayer: 0 }, { phase: 2 })).toContain('grabCard.mp3')
    })

    it('игроки пересели', async () => {
        const moved = ['p2', 'p1', 'p3', 'p4', ...Array(8).fill(null)]
        expect(await soundsBetween({ phase: 2, currentPlayer: 3 }, { playerSlots: moved })).toEqual(['swapSeats.mp3'])
    })

    it('в журнале новая запись с «Топором»', async () => {
        expect(await soundsBetween({}, { gameLog: [{ card: card('topor'), actors: ['p1', 'p2'] }] })).toEqual(expect.arrayContaining(['click.mp3', 'topor.mp3']))
    })

    it('меня заразили', async () => {
        expect(await soundsBetween({}, {}, {}, { zarajennie: [0] })).toEqual(['zarajenie.mp3'])
    })

    it('я стал Нечто', async () => {
        expect(await soundsBetween({}, {}, {}, { nechto: 0 })).toEqual(['nechto.mp3'])
    })

    it('поставлен карантин', async () => {
        expect(await soundsBetween({}, { karantin: { 1: 2 } })).toContain('karantin.mp3')
    })

    it('карантин уменьшился на шаг — звук на каждом шаге, до последнего', async () => {
        expect(await soundsBetween({ karantin: { 1: 2 } }, { karantin: { 1: 1 } })).toEqual(['karantin.mp3'])
        // последний шаг: карантина больше нет
        expect(await soundsBetween({ karantin: { 1: 1 } }, { karantin: {} })).toEqual(['karantin.mp3'])
    })

    it('карантин не уменьшался на шаг — звука нет: не изменился или снят целиком', async () => {
        expect(await soundsBetween({ karantin: { 1: 1 } }, { karantin: { 1: 1 } })).toEqual([])
        // «Топор» или «Старые верёвки» снимают карантин сразу, не дожидаясь отсчёта
        expect(await soundsBetween({ karantin: { 1: 2 } }, { karantin: {} })).toEqual([])
    })

    it('сожгли игрока', async () => {
        const log = [{ action: 'start-round' }, { action: 'grab-card' }, { action: 'grab-card' }]
        const heard = await soundsBetween({ phase: 2, action: 'ognemet', gameLog: log }, { umerSlots: [2], gameLog: [...log, { actors: ['p1', 'p3'] }] })
        expect(heard).toContain('ognemet.mp3')
    })

    it('звук смерти — только тому, кого убили: на 12 игроках слоты 1 и 12 не путаются', async () => {
        const names = players(12)
        const twelve = { playerSlots: names, onlinePlayers: names, playerNames: Object.fromEntries(names.map((name) => [name, name])), survivors: names.map((_, slot) => slot) }
        const log = [{ action: 'start-round' }, { action: 'grab-card' }, { action: 'grab-card' }]
        // в журнале цель — p2 (слот 1), а выбыл p13 (слот 12)
        const heard = await soundsBetween({ ...twelve, phase: 2, action: 'ognemet', gameLog: log }, { umerSlots: [12], gameLog: [...log, { actors: ['p1', 'p2'] }] })
        // только щелчок журнала, звука смерти нет
        expect(heard).toEqual(['click.mp3'])
    })

    it('победа Нечто', async () => {
        const gameLog = Array.from({ length: 8 }, () => ({ action: 'grab-card' }))
        expect(await soundsBetween({ gameLog }, { phase: 0, winner: 'nechto and team' })).toContain('nechtoWin.mp3')
    })

    // Когда подавать сигнал, решает сервер: счётчик растёт за четверть до конца времени хода. Слышит его только тот,
    // кого партия ждёт на этом шаге, — см. «Сигнал конца таймера» ниже.
    it('сигнал конца таймера — по росту счётчика; счётчик не вырос — сигнала нет', async () => {
        expect(await soundsBetween({ waitMoveSlot: 0, timerEnds: 0 }, { waitMoveSlot: 0, timerEnds: 1 })).toEqual(['timerEnd.wav'])
        expect(await soundsBetween({ waitMoveSlot: 0, timerEnds: 3 }, { waitMoveSlot: 0, timerEnds: 3 })).toEqual([])
    })

    it('выключение звука сразу останавливает то, что играет; включение обратно ничего не возобновляет', async () => {
        const screen = await openScreen('p1')
        await screen.state({ ...game, currentPlayer: 1 })
        await screen.state({ ...game, currentPlayer: 0 })
        expect(playing()).toEqual(['startRound.mp3'])

        await screen.clickIcon('volume_up')
        expect(playing()).toEqual([])
        // остановленный звук смотан на начало: после включения он пойдёт сначала, а не с того места, где его выключили
        expect(stoppedOffStart()).toEqual([])

        await screen.clickIcon('volume_off')
        expect(playing()).toEqual([])
    })

    it('выключенный звук не играет', async () => {
        const screen = await openScreen('p1')
        await screen.state({ ...game, currentPlayer: 1 })
        await screen.clickIcon('volume_up')
        const heard = screen.sounds().length
        await screen.state({ ...game, currentPlayer: 0, currentPanika: card('uups', { type: 'panika' }) })
        expect(screen.sounds().slice(heard)).toEqual([])
    })
})

describe('Сигнал конца таймера', () => {
    // Счётчик сигналов вырос: сервер разослал его всем, но услышать его должен только тот, чьё время вышло.
    const signal = (step: object) => soundsBetween({ ...step, timerEnds: 0 }, { ...step, timerEnds: 1 })

    it('мой шаг — сигнал звучит: взятие карты, розыгрыш, ответ на карту, обмен', async () => {
        expect(await signal({ phase: 1, currentPlayer: 0, waitMoveSlot: 0 })).toEqual(['timerEnd.wav'])
        expect(await signal({ phase: 2, currentPlayer: 0, action: 'analiz', waitMoveSlot: 0 })).toEqual(['timerEnd.wav'])
        expect(await signal({ phase: 2, currentPlayer: 1, action: 'ognemet', target: 0, waitMoveSlot: 0 })).toEqual(['timerEnd.wav'])
        expect(await signal({ phase: 3, currentPlayer: 1, target: 0, waitMoveSlot: 0 })).toEqual(['timerEnd.wav'])
    })

    it('ждут другого игрока — сигнала нет', async () => {
        expect(await signal({ waitMoveSlot: 1 })).toEqual([])
        expect(await signal({ waitMoveSlot: 3 })).toEqual([])
    })

    it('сигнал пришёл вместе со сменой шага: считается тот, кого ждут теперь', async () => {
        // за одним сообщением шаг сменился: было моё время, теперь ждут соседа — и наоборот
        expect(await soundsBetween({ waitMoveSlot: 0, timerEnds: 0 }, { waitMoveSlot: 1, timerEnds: 1 })).toEqual([])
        expect(await soundsBetween({ waitMoveSlot: 1, timerEnds: 0 }, { waitMoveSlot: 0, timerEnds: 1 })).toEqual(['timerEnd.wav'])
    })

    it('после пересадки моё место смотрится по новой рассадке', async () => {
        // p1 пересадили с места 0 на место 1
        const moved = ['p2', 'p1', 'p3', 'p4', ...Array(8).fill(null)]
        // ждут место 1 — теперь это p1
        const mine = { currentPlayer: 0, playerSlots: moved, waitMoveSlot: 1 }
        expect(await soundsBetween({ ...mine, timerEnds: 0 }, { ...mine, timerEnds: 1 })).toEqual(['timerEnd.wav'])
        // ждут место 0 — там теперь сидит p2
        const theirs = { currentPlayer: 0, playerSlots: moved, waitMoveSlot: 0 }
        expect(await soundsBetween({ ...theirs, timerEnds: 0 }, { ...theirs, timerEnds: 1 })).toEqual([])
    })

    it('«Цепная реакция»: сигнал тем, кто ещё не выбрал карту; кто выбрал или выбыл — не слышит', async () => {
        const chain = { phase: 2, currentPanika: card('tsepnayaReaksia', { type: 'panika' }) }
        expect(await signal({ ...chain, readyPlayers: {} })).toEqual(['timerEnd.wav'])
        expect(await signal({ ...chain, readyPlayers: { 1: true, 2: true } })).toEqual(['timerEnd.wav'])
        expect(await signal({ ...chain, readyPlayers: { 0: true } })).toEqual([])
        expect(await signal({ ...chain, readyPlayers: {}, umerSlots: [0] })).toEqual([])
    })

    it('«Виски»: сигнал остальным живым, кто ещё не нажал «ок»; показавший и нажавшие не слышат', async () => {
        const viski = { phase: 2, currentPlayer: 0, action: 'viski', showAllHand: HAND, waitMoveSlot: 0 }
        expect(await signal({ ...viski, readyPlayers: {} })).toEqual([])
        expect(await signal({ ...viski, readyPlayers: { 1: true } })).toEqual([])
        // p1 показывает руку p4: у p1 сигнал, пока он не нажал «ок»
        const other = { ...viski, currentPlayer: 3, waitMoveSlot: 3 }
        expect(await signal({ ...other, readyPlayers: { 1: true, 2: true } })).toEqual(['timerEnd.wav'])
        expect(await signal({ ...other, readyPlayers: { 0: true, 1: true, 2: true } })).toEqual([])
        // показ уже закрыт — сигнал этого сообщения не мой
        expect(await signal({ ...other, showAllHand: null, action: null, readyPlayers: {} })).toEqual([])
    })

    it('«Уупс»: то же, что на «Виски»', async () => {
        const uups = { phase: 2, currentPlayer: 0, currentPanika: card('uups', { type: 'panika' }), showAllHand: HAND, waitMoveSlot: 0 }
        expect(await signal({ ...uups, readyPlayers: {} })).toEqual([])
        expect(await signal({ ...uups, currentPlayer: 3, waitMoveSlot: 3, readyPlayers: {} })).toEqual(['timerEnd.wav'])
        expect(await signal({ ...uups, currentPlayer: 3, waitMoveSlot: 3, readyPlayers: { 0: true } })).toEqual([])
    })

    it('я выбыл или смотрю партию со стороны — сигнала нет', async () => {
        expect(await signal({ phase: 2, waitMoveSlot: 0, umerSlots: [0] })).toEqual([])
        // p1 не сидит за столом: он зритель
        const watching = ['p2', 'p3', 'p4', ...Array(9).fill(null)]
        expect(await soundsBetween({ playerSlots: watching, waitMoveSlot: 0, timerEnds: 0 }, { playerSlots: watching, waitMoveSlot: 0, timerEnds: 1 })).toEqual([])
    })

    it('в лобби сигнала нет, даже если в состоянии остаётся прежнее место хода', async () => {
        expect(await signal({ phase: 0, waitMoveSlot: 0 })).toEqual([])
    })
})

describe('Пересадка игроков', () => {
    // Сервер рассылает пересадку двумя сообщениями: общее меняет игроков местами, личное следом — слоты ролей.
    const playing = { ...game, phase: 2, currentPlayer: 3 }
    // p1 (место 0) и p2 (место 1) поменялись местами
    const swapped = ['p2', 'p1', 'p3', 'p4', ...Array(8).fill(null)]

    // Экран до пересадки: партия идёт, у игрока — заданные роли и карантин.
    async function screenBeforeReseat(own: object, common: object = {}) {
        const screen = await openScreen('p1')
        await screen.state({ ...playing, ...common })
        await screen.own(own)
        return screen
    }
    // Пересадка, как её рассылает сервер: общее состояние с новыми местами, затем личное с новыми ролями.
    async function reseat(screen: Awaited<ReturnType<typeof screenBeforeReseat>>, ownAfter: object = {}, common: object = {}) {
        const heard = screen.sounds().length
        await screen.state({ ...common, playerSlots: swapped })
        await screen.own(ownAfter)
        return screen.sounds().slice(heard)
    }

    it('Нечто пересадили на другое место — звук «стал Нечто» не повторяется', async () => {
        const screen = await screenBeforeReseat({ nechto: 0 })
        // p1 — Нечто; после пересадки Нечто сидит на месте 1
        expect(await reseat(screen, { nechto: 1 })).toEqual(['swapSeats.mp3'])
    })

    it('заражённого пересадили на другое место — звук заражения не повторяется', async () => {
        const screen = await screenBeforeReseat({ zarajennie: [0] })
        expect(await reseat(screen, { zarajennie: [1] })).toEqual(['swapSeats.mp3'])
    })

    it('Нечто переезжает на прежнее место заражённого — звук заражения не звучит', async () => {
        // p1 — Нечто на месте 0, на месте 1 — заражённый (Нечто видит всех заражённых).
        // После пересадки p1 на месте 1, заражённый — на месте 0
        const screen = await screenBeforeReseat({ nechto: 0, zarajennie: [1] })
        expect(await reseat(screen, { nechto: 1, zarajennie: [0] })).toEqual(['swapSeats.mp3'])
    })

    it('заражённый переезжает на прежнее место Нечто — звук «стал Нечто» не звучит', async () => {
        // p1 — заражённый на месте 0, Нечто — на месте 1. После пересадки p1 на месте 1, Нечто — на месте 0
        const screen = await screenBeforeReseat({ nechto: 1, zarajennie: [0] })
        expect(await reseat(screen, { nechto: 0, zarajennie: [1] })).toEqual(['swapSeats.mp3'])
    })

    it('карантин едет вместе с игроком — звук карантина не повторяется', async () => {
        // в карантине p2 (место 1); после пересадки p2 — на месте 0, карантин там же
        const screen = await screenBeforeReseat({}, { karantin: { 1: 2 } })
        expect(await reseat(screen, {}, { karantin: { 0: 2 } })).toEqual(['swapSeats.mp3'])
        // карантин из двух шагов в один шаг — это пересадка игрока с карантином из одного шага, а не отсчёт
        const shorter = await screenBeforeReseat({}, { karantin: { 1: 1 } })
        expect(await reseat(shorter, {}, { karantin: { 0: 1 } })).toEqual(['swapSeats.mp3'])
    })

    it('после пересадки роль по-прежнему слышна, когда она и правда меняется', async () => {
        // p1 — человек; после пересадки p1 на месте 1
        const infected = await screenBeforeReseat({ zarajennie: null })
        await reseat(infected)
        await infected.own({ zarajennie: [1] })
        expect(infected.sounds().slice(-1)).toEqual(['zarajenie.mp3'])

        // Нечто не было; после пересадки им стал p1
        const nechto = await screenBeforeReseat({ nechto: null })
        await reseat(nechto)
        await nechto.own({ nechto: 1 })
        expect(nechto.sounds().slice(-1)).toEqual(['nechto.mp3'])
    })

    it('после пересадки карантин слышен, когда его ставят и когда он отсчитывает шаг', async () => {
        // p2 в карантине переехал на место 0
        const screen = await screenBeforeReseat({}, { karantin: { 1: 2 } })
        await reseat(screen, {}, { karantin: { 0: 2 } })
        const heard = screen.sounds().length
        // карантин p2 отсчитал шаг, а p1 на месте 1 получили карантин
        await screen.state({ karantin: { 0: 1, 1: 2 } })
        expect(screen.sounds().slice(heard)).toEqual(['karantin.mp3', 'karantin.mp3'])
    })
})

describe('Вставание из-за стола и возврат', () => {
    const playing = { phase: 2, currentPlayer: 1 }
    const seated = ['p1', 'p2', 'p3', 'p4', ...Array(8).fill(null)]
    const noRoles = { nechto: null, zarajennie: null }
    // Встал и вернулся, как это рассылает сервер: общее состояние без него, следом личное без ролей;
    // затем общее с ним и личное с его ролями.
    const away = [null, 'p2', 'p3', 'p4', ...Array(8).fill(null)]
    const leaveAndReturn = (own: object): Message[] => [
        ['state', { playerSlots: away }],
        ['own', noRoles],
        ['state', { playerSlots: seated }],
        ['own', own],
    ]

    it('человек, заражённый и Нечто встали и вернулись посреди партии — без звука', async () => {
        const human = { nechto: null, zarajennie: null }
        const infected = { nechto: null, zarajennie: [0] }
        const nechto = { nechto: 0, zarajennie: [1] }
        for (const own of [human, infected, nechto]) {
            expect(await hear(playing, own, leaveAndReturn(own)), JSON.stringify(own)).toEqual([])
        }
    })

    it('на любом шаге партии — взятие карты, розыгрыш, обмен — без звука', async () => {
        const own = { nechto: null, zarajennie: [0] }
        for (const step of [{ phase: 1, currentPlayer: 1 }, playing, { phase: 3, currentPlayer: 1, target: 0 }]) {
            expect(await hear(step, own, leaveAndReturn(own)), JSON.stringify(step)).toEqual([])
        }
    })

    it('встал и вернулся на своём ходе — начало хода не звучит: партия ждала его всё это время', async () => {
        expect(await hear({ ...playing, currentPlayer: 0 }, noRoles, leaveAndReturn(noRoles))).toEqual([])
    })

    it('сосед встал и вернулся — без звука', async () => {
        const neighbourAway = ['p1', 'p2', 'p3', null, ...Array(8).fill(null)]
        expect(await hear(playing, noRoles, [['state', { playerSlots: neighbourAway }], ['state', { playerSlots: seated }]])).toEqual([])
    })

    it('в лобби роли раскрыты всем — и там вставание и возврат без звука', async () => {
        // после партии p1 был заражён
        const shown = { nechto: 1, zarajennie: [0, 2] }
        expect(await hear({ phase: 0, currentPlayer: null }, shown, leaveAndReturn(shown))).toEqual([])
    })

    it('конец партии — не начало хода: ни у зрителя, ни у того, кто ходил последним', async () => {
        const watching = ['p2', 'p3', 'p4', ...Array(9).fill(null)]
        expect(await soundsBetween({ ...playing, playerSlots: watching }, { phase: 0, currentPlayer: null })).toEqual([])
        expect(await soundsBetween({ ...playing, currentPlayer: 0 }, { phase: 0, currentPlayer: null })).toEqual([])
    })

    it('пересел сам на другое место — без звука пересадки и без звука роли этого места', async () => {
        // p4 — Нечто на месте 3: встал, и p1 сел на его место
        const neighbourAway = ['p1', 'p2', 'p3', null, ...Array(8).fill(null)]
        expect(await hear(playing, noRoles, [['state', { playerSlots: neighbourAway }], ['state', { playerSlots: [null, 'p2', 'p3', 'p1', ...Array(8).fill(null)] }], ['own', { nechto: 3, zarajennie: null }]])).toEqual([])
        // p1 пересел на пустое пятое место
        expect(await hear(playing, { nechto: 3, zarajennie: null }, [['state', { playerSlots: [null, 'p2', 'p3', 'p4', null, 'p1', ...Array(6).fill(null)] }]])).toEqual([])
    })

    it('после возврата настоящие события звучат: смена роли и начало хода', async () => {
        expect(await hear(playing, noRoles, [...leaveAndReturn(noRoles), ['own', { zarajennie: [0] }]])).toEqual(['zarajenie.mp3'])
        expect(await hear(playing, noRoles, [...leaveAndReturn(noRoles), ['own', { nechto: 0 }]])).toEqual(['nechto.mp3'])
        expect(await hear({ ...playing, currentPlayer: 3 }, noRoles, [...leaveAndReturn(noRoles), ['state', { currentPlayer: 0 }]])).toEqual(['startRound.mp3'])
    })
})

describe('Карантин — только события партии', () => {
    const noRoles = { nechto: null, zarajennie: null }
    // p1 пересел с места 0 на пустое пятое место
    const moved = [null, 'p2', 'p3', 'p4', null, 'p1', ...Array(6).fill(null)]

    it('в лобби пересел на место с карантином прошлой партии — без звука', async () => {
        expect(await hear({ phase: 0, currentPlayer: null, karantin: { 5: 2 } }, noRoles, [['state', { playerSlots: moved }]])).toEqual([])
    })

    it('карантин прошлой партии ушёл с началом новой — без звука отсчёта', async () => {
        // Первый ход — p1: начало хода звучит вместе со стартом партии, как всегда.
        expect(await hear({ phase: 0, currentPlayer: null, karantin: { 0: 1 } }, noRoles, [['state', { phase: 1, currentPlayer: 0, karantin: {} }]])).toEqual([
            'startRound.mp3',
            'startWithNechto.mp3',
        ])
    })

    it('посреди партии пересел сам на место с карантином — без звука', async () => {
        expect(await hear({ phase: 2, currentPlayer: 1, karantin: { 5: 2 } }, noRoles, [['state', { playerSlots: moved }]])).toEqual([])
    })
})

describe('Звук карты — один раз, пока действие висит', () => {
    // «Страх», «Подозрение», «Анализ» и «Лавкрафт» остаются в состоянии, пока игрок смотрит руку или цель отвечает.
    const record = (id: string) => ({ card: card(id), actors: ['p1', 'p2'] })
    const playing = (id: string, log: object[]) => ({ phase: 2, currentPlayer: 0, action: id, waitMoveSlot: 0, gameLog: log })

    it.each(['strah', 'podozrenie', 'analiz', 'lovecraft'])('«%s»: звук — вместе с записью в журнале и больше не повторяется', async (id) => {
        const log = [{ action: 'start-round' }, { action: 'grab-card' }, record(id)]
        expect(await soundsBetween({ phase: 2, currentPlayer: 0, gameLog: log.slice(0, -1) }, { action: id, gameLog: log })).toEqual(['click.mp3', `${id}.mp3`])

        // Действие висит, состояние приходит снова — с посторонними изменениями: пауза, сосед встал, сигнал таймера.
        expect(await soundsBetween(playing(id, log), { paused: true })).toEqual([])
        expect(await soundsBetween(playing(id, log), { playerSlots: ['p1', 'p2', 'p3', null, ...Array(8).fill(null)] })).toEqual([])
        expect(await soundsBetween({ ...playing(id, log), timerEnds: 0 }, { timerEnds: 1 })).toEqual(['timerEnd.wav'])

        // Карта сыграна снова — новая запись в журнале, и звук снова
        expect(await soundsBetween(playing(id, log), { gameLog: [...log, record(id)] })).toEqual(['click.mp3', `${id}.mp3`])
    })
})

describe('Звук карты — на каждой сыгранной карте', () => {
    // Карты, чей звук назван по id карты.
    const CARDS = ['topor', 'glyadiPoStoronam', 'viski', 'uporstvo', 'mneIZdesNePloha', 'strah', 'podozrenie', 'analiz', 'lovecraft']
    const record = (id: string) => ({ card: card(id), actors: ['p1', 'p2'] })
    const log = [{ action: 'start-round' }, { action: 'grab-card' }]

    it.each(CARDS)('«%s» сыграна следом за такой же — звук снова', async (id) => {
        // За «Упорством» в руке остаются пять карт, и в тот же ход играется ещё карта, часто второе «Упорство».
        expect(await soundsBetween({ gameLog: [...log, record(id)] }, { gameLog: [...log, record(id), record(id)] })).toEqual(['click.mp3', `${id}.mp3`])
    })

    it.each(CARDS)('«%s» сыграна в тот же ход следом за «Упорством» — звук', async (id) => {
        const before = { phase: 2, currentPlayer: 0, action: null, gameLog: [...log, record('uporstvo')] }
        expect(await soundsBetween(before, { gameLog: [...log, record('uporstvo'), record(id)] })).toEqual(['click.mp3', `${id}.mp3`])
    })

    it('запись о карте без своего звука и бросок «Динамита» — только щелчок журнала', async () => {
        // «Карантин» и «Заколоченная дверь» звучат, когда карантин поставлен и дверь заколочена; «Огнемёт» — когда цель выбыла.
        const entries = [
            { card: card('karantin'), actors: ['p1', 'p2'] },
            { card: card('zakolchennayDver'), actors: ['p1', 'p2'] },
            { card: card('ognemet'), actors: ['p1', 'p2'] },
            { card: card('necronomicon'), actors: ['p1', 'p2'] },
            { card: card('dynamite'), actors: ['p1'], side: 'left' },
            { card: card('uups', { type: 'panika' }), panika: true },
        ]
        for (const entry of entries) {
            expect(await soundsBetween({ gameLog: log }, { gameLog: [...log, entry] }), JSON.stringify(entry.card.id)).toEqual(['click.mp3'])
        }
    })
})

describe('Загрузка страницы', () => {
    // Страница загрузилась посреди партии или в лобби после неё: сервер присылает общее состояние и следом личное —
    // с текущими ролями (в лобби роли раскрыты всем). Прежней роли у страницы ещё нет, и её приход — не смена роли.
    const playing = { ...game, phase: 2, currentPlayer: 3 }

    async function loadPage(lobby: boolean, own: object) {
        const screen = await openScreen('p1')
        await screen.state(lobby ? { ...game, phase: 0 } : { ...playing })
        await screen.own(own)
        return screen
    }

    it('Нечто обновил страницу посреди партии — «стал Нечто» не звучит', async () => {
        const screen = await loadPage(false, { nechto: 0 })
        expect(screen.sounds()).toEqual([])
    })

    it('заражённый обновил страницу посреди партии — заражение не звучит', async () => {
        const screen = await loadPage(false, { zarajennie: [0] })
        expect(screen.sounds()).toEqual([])
    })

    it('в лобби после партии, где игрок был заражён, — заражение не звучит', async () => {
        const screen = await loadPage(true, { nechto: 1, zarajennie: [0, 2] })
        expect(screen.sounds()).toEqual([])
    })

    it('после загрузки смена роли слышна', async () => {
        const infected = await loadPage(false, { zarajennie: null })
        await infected.own({ zarajennie: [0] })
        expect(infected.sounds()).toEqual(['zarajenie.mp3'])

        const nechto = await loadPage(false, { nechto: 1 })
        await nechto.own({ nechto: 0 })
        expect(nechto.sounds()).toEqual(['nechto.mp3'])
    })

    it('первым пришло личное состояние — роль из него считается прежней', async () => {
        const screen = await openScreen('p1')
        await screen.own({ nechto: 1, zarajennie: null })
        await screen.state({ ...playing })
        await screen.own({ nechto: 0 })
        expect(screen.sounds()).toEqual(['nechto.mp3'])
    })
})
