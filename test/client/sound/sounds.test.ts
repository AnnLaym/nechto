import { afterEach, describe, expect, it } from 'vitest'
import { playing, stoppedOffStart } from '../kit/fake-socket'
import { card, closeScreens, openScreen, players } from '../kit/screen'

// Выключенный звук запоминается между запусками: после каждого теста он снова включён.
afterEach(() => {
    closeScreens()
    localStorage.removeItem('offZvuk')
})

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

    // Когда подавать сигнал, решает сервер: счётчик растёт за четверть до конца времени хода.
    it('сигнал конца таймера — по росту счётчика; счётчик не вырос — сигнала нет', async () => {
        expect(await soundsBetween({ timerEnds: 0 }, { timerEnds: 1 })).toEqual(['timerEnd.wav'])
        expect(await soundsBetween({ timerEnds: 3 }, { timerEnds: 3 })).toEqual([])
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
