const utils = require('./utils.cjs')

// Настройки модуля.
// deathFromThreeInfections — режим новых комнат: true — смерть с трёх карт «Заражение» в руке,
// false — с четырёх, как в исходной игре. Дальше режим комнаты переключает хост.
// testMode — тестовый режим: true — в каждой новой комнате уже сидят боты «кеки», а игрок,
// у которого в нике есть «test», ходит не спеша и видит все роли; остальные ходят сами за 0,4 секунды.
// Действуют только при включённом testMode:
// testDeck — true — партии идут на короткой тестовой колоде, false — на обычной, полной;
// testBotSlots — места, на которые садятся «кеки»;
// testBotQuarantine — на сколько своих ходов «кеки» попадают в карантин (0 — без карантина).
const settings = {
    deathFromThreeInfections: false,
    testMode: false,
    testDeck: true,
    testBotSlots: [0, 2, 4, 6],
    testBotQuarantine: 10,
}

function init(wsServer, path) {
    const app = wsServer.app
    const registry = wsServer.users

    app.use('/nechto', wsServer.static(`${__dirname}/dist`))
    registry.handleAppPage(path, `${__dirname}/dist/index.html`, `${__dirname}/dist/manifest.json`, '/nechto/')

    class GameState extends wsServer.users.RoomState {
        constructor(hostId, hostData, userRegistry, registry) {
            // Ключ citadels — так игра записана в реестре платформы, у самого модуля другой записи нет.
            super(hostId, hostData, userRegistry, registry.games.citadels.id, path)
            let interval
            // Флаги текущего хода: «Карантин» сыгран на себя, круг «Времени признаний» пройден до конца.
            const flags = {
                quarantineOnSelf: false,
                confessionsFinished: false,
            }
            // Игроки тестового режима — у кого в нике есть «test». Список собирается на старте партии.
            let testUserId = []
            // room — публичное состояние: целиком уходит игрокам и в снимок комнаты.
            const room = {
                ...this.room,
                inited: true,
                hostId: hostId,
                playerSlots: Array(12).fill(null),
                playerNames: {},
                onlinePlayers: new JSONSet(),
                spectators: new JSONSet(),
                teamsLocked: false,
                phase: 0,
                currentPlayer: null,
                invertDirection: false, // true - против часовой
                startWithNechto: true,
                // Смерть с трёх «Заражений». Переключает хост в лобби; во время партии не меняется.
                deathFromThreeInfections: settings.deathFromThreeInfections === true,
                promo: {
                    lovecraft: false,
                    necronomicon: false,
                    dynamite: false,
                },
                // Номера картинок «Заражения» этой партии — файлы z<номер>.png в папке карт; список обновляется на старте партии.
                infectionPictures: utils.infectionPictures(),
                action: null,
                karantin: {},
                time: 20,
                timed: true,
                // Счётчик сигналов конца таймера: растёт, когда время шага дошло до последней четверти.
                // По его росту на экране звучит сигнал конца таймера.
                timerEnds: 0,
                readyPlayers: {},
                target: null,
                dveri: [],
                // Открытый выбор стороны «Динамита»: через кого из соседов бросок летит в цель —
                // через того, кто слева (по часовой стрелке), или через того, кто справа. null — выбора нет.
                dynamiteChoice: null,
                showAllHand: null,
                vremyaPriznaniySlot: null,
                gameLog: [],
                smallTimer: 15,
                bigTimer: 35,
                isObmenReady: false,
                currentPanika: null,
                fullTimer: 0,
                waitMoveSlot: null,
                startSlotColor: {},
                // Цвет каждого места в партии — номер цвета по номеру места: на старте свой, после пересадки — цвет игрока,
                // который на него пересел. Стул остаётся этого цвета и после того, как игрок с него встал: партия ходит по месту.
                slotColors: [],
                playerAvatars: {},
                normSosed: null,
                normPlayer: null,
                normThirdPlayers: null,
                deckList: [],
                winner: null,
            }
            this.room = room
            // Тестовый режим: боты «кеки» садятся за стол вместе с созданием комнаты.
            if (settings.testMode === true) {
                settings.testBotSlots.forEach(slot => {
                    room.playerSlots[slot] = `kek${slot}`
                    room.playerNames[`kek${slot}`] = `kek${slot}`
                    if (settings.testBotQuarantine > 0) room.karantin[slot] = settings.testBotQuarantine
                })
            }
            this.lastInteraction = new Date()
            // state — приватное: карты, роли и сброс. Игрокам уходят только разрешённые им части.
            const state = {
                nechto: null,
                zarajennie: [],
                survivors: [],
                umerZarajennim: [],
                umerChelovekom: [],
                deck: [],
                discard: [],
                playerHand: {},
                obmenCardIndex: null,
                showCard: {},
                uporstvoCards: [],
                tsepnayaReaksiaObmenKard: {},
                // По местам за столом: какая карта пришла игроку в последнем обмене — { index, exchange }.
                receivedCard: {},
            }
            this.state = state

            // Ошибка внутри обработчика не роняет сервер: она пишется в консоль и в лог платформы,
            // а изменения, сделанные до неё, остаются.
            const logServerError = (error) => {
                console.error(error)
                registry.log(error.message)
            }

            // Таймер хода: каждые 100 мс отнимает прошедшее время; когда время вышло, ход делает сервер.
            // На паузе время стоит только у обычного таймера хода.
            // botStep — шаг, где живого игрока не ждали (шаг бота тестового режима): сигнал конца таймера на нём не подаётся.
            // Сигнал конца таймера звучит не в последний момент, а заранее: когда от времени шага осталась четверть.
            // За шаг он подаётся один раз: время шага только убывает.
            const runTimer = (stopsOnPause, botStep = false) => {
                let lastTick = new Date()
                const signalAt = room.time / 4
                interval = setInterval(() => {
                    if (stopsOnPause && room.paused) return
                    const left = room.time - (new Date() - lastTick)
                    lastTick = new Date()
                    const reachedSignal = !botStep && left > 0 && room.time > signalAt && left <= signalAt
                    room.time = left
                    if (reachedSignal) {
                        room.timerEnds += 1
                        // Игрокам уходит только общее состояние: по нему экран сверяет остаток времени и слышит сигнал,
                        // а выбранная ходящим игроком карта и цель остаются — их снимает лишь личное состояние с рукой.
                        try {
                            sendCommonState()
                        } catch (error) {
                            logServerError(error)
                        }
                    }
                    if (room.time <= 0) {
                        clearInterval(interval)
                        // Ход по таймеру — тот же обработчик, что и событие игрока: его ошибка пишется в лог
                        // и не роняет сервер.
                        try {
                            resolvePassAction()
                        } catch (error) {
                            logServerError(error)
                        }
                    }
                }, 100)
            }

            const startTimer = () => {
                // Тестовый режим: время даётся тому, чьего действия ждут.
                let botStep = false
                if (settings.testMode === true) {
                    const isTestTurn = testUserId.includes(room.playerSlots[room.waitMoveSlot])
                        || testUserId.includes(room.playerSlots[room.vremyaPriznaniySlot])
                        // На показе всем ждут смотрящих: пока показ не закрыт, они его смотрят.
                        || (isSharedShow() && awaitingViewers().some(slot => testUserId.includes(room.playerSlots[slot])))
                    room.smallTimer = isTestTurn ? 10 : 0.4
                    room.bigTimer = isTestTurn ? 15 : 0.4
                    // Шаг бота идёт 0,4 секунды: сигнал конца таймера на каждом шаге — не сигнал, а треск.
                    botStep = !isTestTurn
                }
                // Короткий таймер — у действий, где игрок только смотрит карты.
                const isShortTimer = room.action === utils.cardsDeck.strah.id
                    || room.action === utils.cardsDeck.viski.id
                    || (room.currentPanika?.id === utils.cardsDeck.uups.id && room.showAllHand !== null)
                    || (room.currentPanika?.id === utils.cardsDeck.vremyaPriznaniy.id && room.showAllHand !== null)
                if (room.timed && !room.paused) {
                    clearInterval(interval)
                    if (room.phase === 0) return

                    // Взятие карты идёт по короткому таймеру, розыгрыш — по длинному, если это не просмотр.
                    const isLongTimer = room.phase === 3 || (room.phase === 2 && !isShortTimer)
                    room.time = (isLongTimer ? room.bigTimer : room.smallTimer) * 1000
                    runTimer(true, botStep)
                    room.fullTimer = room.time
                    broadcast()
                } else if (isShortTimer) {
                    // Таймер хода выключен или стоит на паузе, а время на просмотр всё равно нужно.
                    room.time = room.smallTimer * 1000
                    runTimer(false, botStep)
                    // Полная длина шага уходит на экран единицей рамки таймера: без этого рамка считалась бы
                    // от длины прошлого шага.
                    room.fullTimer = room.time
                    broadcast()
                }
            }
            // Актёры записи журнала — игроки на местах slots: id игрока, а на пустом месте null. Игрок может встать
            // из-за стола, а его место продолжает ходить: чтобы строка журнала не осталась без имени, экран зовёт такое
            // место цветом стула. Цвет места берётся в момент записи и уходит в actorColors (параллельно actors, на месте
            // игрока — null): после смены мест цвет с места может уехать, а записанная строка остаться прежней.
            // actorColors лежит только в записи, где есть пустое место.
            const logActors = (slots) => {
                const actors = []
                const actorColors = []
                let vacant = false
                for (const slot of slots) {
                    const user = slot === null ? null : room.playerSlots[slot]
                    const color = user || slot === null ? null : room.slotColors[slot] ?? null
                    actors.push(user)
                    actorColors.push(color)
                    vacant = vacant || color !== null
                }
                return vacant ? { actors: actors, actorColors: actorColors } : { actors: actors }
            }
            const startGame = () => {
                const playersCount = room.playerSlots.filter((user) => user !== null).length
                if (playersCount > 3) {
                    room.timed = true
                    state.playerHand = {}
                    room.normSosed = null
                    room.normPlayer = null
                    room.normThirdPlayers = null
                    room.teamsLocked = true
                    state.tsepnayaReaksiaObmenKard = {}
                    room.currentPanika = null
                    // Тестовый режим: рассадка и карантин «кеков» остаются как были.
                    if (settings.testMode !== true) {
                        shufflePlayerSlots()
                        room.karantin = {}
                    }
                    room.currentPlayer = utils.shuffleArray(room.playerSlots.map((_, slot) => slot).filter(slot => room.playerSlots[slot]))[0]
                    room.invertDirection = (Math.floor(Math.random() * 10) + 1) % 2 !== 0
                    room.gameLog = []
                    state.showCard = {}
                    room.isObmenReady = false
                    state.obmenCardIndex = null
                    state.discard = []
                    room.winner = null
                    room.gameLog.push({ action: 'start-game', nechto: room.startWithNechto })
                    state.nechto = null
                    state.zarajennie = []
                    state.survivors = room.playerSlots.map((_, slot) => slot).filter(slot => room.playerSlots[slot])
                    room.deckList = Object.keys(utils.cardsDeck)
                        .filter(key => {
                            if (utils.cardsDeck[key].promo) {
                                return room.promo[key]
                            }
                            return true
                        })
                        .map(key => ({
                            [key]: utils.cardsDeck[key].count[state.survivors.length],
                        }))
                    state.umerZarajennim = []
                    state.umerChelovekom = []
                    room.action = null
                    room.dveri = []
                    room.showAllHand = null
                    room.vremyaPriznaniySlot = null
                    state.receivedCard = {}
                    // Картинки «Заражения» берутся из папки карт на старте партии: файл, добавленный между партиями, попадает в колоду сам.
                    room.infectionPictures = utils.infectionPictures()
                    state.deck = utils.createDeck(
                        playersCount,
                        room.startWithNechto,
                        room.promo,
                        settings.testMode === true && settings.testDeck === true,
                        room.infectionPictures
                    )
                    room.playerSlots.forEach((player, slot) => {
                        if (player !== null) {
                            state.playerHand[slot] = state.deck.splice(0, 4)
                        } else {
                            delete state.playerHand[slot]
                        }
                    })
                    // Цвет игрока на партию — место, где он начал: после пересадки плашка и имя в журнале остаются своего цвета.
                    room.playerSlots.forEach((player, slot) => {
                        room.startSlotColor[player] = slot
                    })
                    room.slotColors = room.playerSlots.map((_, slot) => slot)
                    if (settings.testMode === true) {
                        // Партия отмечена в журнале; первым ходит игрок тестового режима, вошедший раньше других.
                        room.gameLog.push({ action: 'test-mode' })
                        testUserId = Object.keys(room.playerNames).filter(user => room.playerNames[user].includes('test'))
                        const firstTestPlayer = testUserId.find(user => room.playerSlots.includes(user))
                        if (firstTestPlayer) {
                            room.currentPlayer = room.playerSlots.indexOf(firstTestPlayer)
                        }
                    }
                    if (room.startWithNechto) {
                        Object.keys(state.playerHand).map(Number).forEach(slot => {
                            state.playerHand[slot].forEach(card => {
                                if (card.id === utils.cardsDeck.nechto.id) {
                                    becomeNechto(slot)
                                }
                            })
                        })
                    }
                    startRound()
                }
            }
            const endGameUnexpected = () => {
                room.gameLog.push({ action: 'pizdets' })
                endGame()
            }
            const checkEndGame = (target) => {
                const hasNechto = state.nechto !== null && state.nechto !== undefined
                if (state.zarajennie.length + (hasNechto ? 1 : 0) === Object.keys(state.playerHand).length) {
                    endGame()
                } else if (target === state.nechto) {
                    endGame(true)
                } else if (Object.keys(state.playerHand).length === 1 && !hasNechto) {
                    endGameUnexpected()
                }
            }
            const endGame = (nechtoKilled) => {
                const hasNechto = state.nechto !== null && state.nechto !== undefined
                // Партия может кончиться, пока чей-то таймер ещё шёл (цель сама отказалась защищаться): таймер
                // останавливается, иначе он дойдёт до последней четверти уже в лобби и подаст сигнал.
                clearInterval(interval)
                room.timed = false
                room.currentPlayer = null
                room.phase = 0
                room.currentPanika = null
                room.action = null
                room.dynamiteChoice = null
                room.target = null
                room.showAllHand = null
                room.vremyaPriznaniySlot = null
                room.isObmenReady = false
                state.uporstvoCards = []
                // Цвета нужны только партии: после пересадки плашка остаётся своего цвета, а пустой стул — цвета вставшего.
                // В лобби место красит его позиция. Без сброса стулья после партии стоят с цветами её старта, и пересадка
                // в лобби цвет плашки не меняет.
                room.startSlotColor = {}
                room.slotColors = []
                if (hasNechto && nechtoKilled) {
                    room.winner = 'ebanati'
                } else if (state.zarajennie.length + (hasNechto ? 1 : 0) === Object.keys(state.playerHand).length) {
                    room.winner = 'nechto and team'
                }
                state.survivors = state.survivors.filter(slot => ![...state.zarajennie, ...state.umerZarajennim, ...state.umerChelovekom, state.nechto].includes(slot))
                room.gameLog.push({ action: 'end-game' })
                flags.quarantineOnSelf = false
                flags.confessionsFinished = false
                broadcast()
            }
            const startRound = () => {
                room.phase = 1
                state.uporstvoCards = []
                state.showCard = {}
                room.target = null
                room.currentPanika = null
                room.waitMoveSlot = room.currentPlayer
                room.gameLog.push({ action: 'start-round', ...logActors([room.currentPlayer]) })
                state.tsepnayaReaksiaObmenKard = {}
                room.readyPlayers = {}
                flags.quarantineOnSelf = false
                flags.confessionsFinished = false
                Object.keys(state.playerHand).map(Number).forEach(player => {
                    if (player !== room.currentPlayer) {
                        checkInfectionDeath(player)
                    }
                })
                findEligiblePlayers()
                startTimer()
                broadcast()
            }
            const endRound = () => {
                room.target = null
                Object.keys(state.playerHand).map(Number).forEach(player => {
                    checkInfectionDeath(player)
                })
                if (room.karantin[room.currentPlayer] && !flags.quarantineOnSelf) {
                    room.karantin[room.currentPlayer]--
                    if (room.karantin[room.currentPlayer] <= 0) {
                        delete room.karantin[room.currentPlayer]
                        returnQuarantineToDiscard()
                    }
                }
                checkEndGame()
                if (room.phase === 0) {
                    return
                }
                room.currentPlayer = getNextPlayer()
                room.currentPanika = null
                room.action = null
                state.obmenCardIndex = null
                room.isObmenReady = false
                room.normSosed = null
                room.normPlayer = null
                room.normThirdPlayers = null
                room.showAllHand = null
                room.vremyaPriznaniySlot = null
                state.tsepnayaReaksiaObmenKard = {}
                room.readyPlayers = {}
                flags.quarantineOnSelf = false
                flags.confessionsFinished = false
                broadcast()
                if (room.phase !== 0) {
                    startRound()
                }
            }
            const restartExchange = () => {
                state.showCard = {}
                room.waitMoveSlot = room.currentPlayer
                room.action = null
                room.currentPanika = null
                room.isObmenReady = null
                state.obmenCardIndex = null
                startTimer()
                broadcast()
                startExchange()
            }
            const becomeNechto = (slot) => {
                if (state.nechto !== null && state.nechto !== undefined) {
                    endGameUnexpected()
                } else {
                    state.nechto = slot
                }
            }
            // Живой игрок — человек: не Нечто и не заражённый.
            const isChelovek = (slot) => state.playerHand[slot] !== undefined && state.nechto !== slot && !state.zarajennie.includes(slot)
            const sendCommonState = () => {
                let freshUmerSlots = []
                if (room.phase !== 0) {
                    freshUmerSlots = Object.keys(room.playerSlots)
                        .map(Number)
                        .filter(slot => (!state.playerHand[slot] && room.playerSlots[slot] !== null) || state.umerZarajennim.includes(slot) || state.umerChelovekom.includes(slot))
                }
                userRegistry.send(room.onlinePlayers, 'state', {
                    ...room,
                    discardSize: state.discard.length,
                    deckSize: state.deck.length,
                    umerSlots: freshUmerSlots,
                    survivors: state.survivors,
                    dveriClient: doorsForClients(),
                    isNextCardPanika: nextCardIsPanika(),
                    isPrevCardPanika: prevCardIsPanika(),
                })
            }
            // Личное состояние игрока: его рука, показанные лично ему карты, роли, которые он знает, и карта, полученная в обмене.
            const sendPersonalState = (user) => {
                if (room.phase === 0) {
                    // В лобби роли раскрыты всем — так показывается итог партии.
                    userRegistry.send(user, 'player-state', {
                        nechto: state.nechto,
                        zarajennie: state.zarajennie,
                        umerZarajennim: state.umerZarajennim,
                        umerChelovekom: state.umerChelovekom,
                        chelovek: null,
                        cards: null,
                        chekCards: null,
                        receivedCard: null,
                    })
                    return
                }
                if (!room.playerSlots.includes(user)) {
                    // Зрителю личного состояния нет: личные поля приходят пустыми, а не пропущенными. Экран накладывает
                    // новое сообщение на прежнее, и игрок, вставший из-за стола посреди партии, иначе остался бы
                    // с прежней рукой, ролями и картами, показанными лично ему.
                    userRegistry.send(user, 'player-state', {
                        nechto: null,
                        zarajennie: null,
                        umerZarajennim: null,
                        chelovek: null,
                        cards: null,
                        chekCards: null,
                        receivedCard: null,
                    })
                    return
                }
                const slot = room.playerSlots.indexOf(user)
                // Пока игроку пришло время выбрать карту руки, отметки о полученной у него нет: подсветка прежней
                // выглядела бы как уже сделанный выбор.
                const received = state.receivedCard[slot]
                const ownReceivedCard = choosesHandCard(slot) || received?.cleared ? null : received ?? null
                // Тестовый режим: игрок с «test» в нике видит все роли.
                if (settings.testMode === true && testUserId.includes(user)) {
                    userRegistry.send(user, 'player-state', {
                        nechto: state.nechto,
                        zarajennie: state.zarajennie,
                        umerZarajennim: state.umerZarajennim,
                        chelovek: isChelovek(slot) ? slot : null,
                        cards: state.playerHand[slot],
                        chekCards: state.showCard[slot] ?? null,
                        receivedCard: ownReceivedCard,
                    })
                    return
                }
                const isNechto = state.nechto === slot
                const isInfected = state.zarajennie.includes(slot)
                const isDeadInfected = state.umerZarajennim.includes(slot)
                // Нечто знает всех заражённых, заражённый — только себя, человек — никого.
                // Умершие заражёнными тоже известны одному Нечто — всю партию, а не только в итогах.
                // Сам умерший заражённый видит себя среди них — и только себя; кем было Нечто, он не узнаёт.
                userRegistry.send(user, 'player-state', {
                    nechto: isNechto || isInfected ? state.nechto : null,
                    zarajennie: isNechto ? state.zarajennie : isInfected ? [slot] : null,
                    umerZarajennim: isNechto ? state.umerZarajennim : isDeadInfected ? [slot] : null,
                    // Отметка «ты человек»: по ней игрок видит значок человека на своём месте.
                    chelovek: isChelovek(slot) ? slot : null,
                    cards: state.playerHand[slot],
                    chekCards: state.showCard[slot] ?? null,
                    receivedCard: ownReceivedCard,
                })
            }
            const sendPersonalStates = () => [...room.onlinePlayers].forEach(user => sendPersonalState(user))
            // Рассылает всем общее состояние, а каждому игроку — его личное.
            const broadcast = () => {
                dismissReceivedCards()
                sendCommonState()
                sendPersonalStates()
            }
            const startExchange = () => {
                checkEndGame()
                // Партия только что закончилась: обмена не будет.
                if (room.phase === 0) return
                // У ходящего уже смертельное число «Заражений»: обмена не будет, в конце хода он выбывает.
                if (!hasLethalInfections(room.currentPlayer)) {
                    room.phase = 3
                    room.target = getNextPlayer()
                    room.action = null
                    room.currentPanika = null
                    room.showAllHand = null
                    if (isDoorMissing(room.target)
                        && !room.karantin[room.target]
                        && !room.karantin[room.currentPlayer]
                    ) {
                        startTimer()
                        broadcast()
                    } else {
                        endRound()
                    }
                } else {
                    endRound()
                }
            }
            // Этому игроку пришло время выбрать карту руки для стола: обмен, «Соблазн» или ход внутри «Паники».
            const choosesHandCard = (slot) => {
                // Обмен идёт, только когда цель назначена: в конце раунда состояние уходит на экран ещё с фазой обмена,
                // но уже без цели и с новым ходящим.
                if (room.phase === 3) return room.target !== null && [room.currentPlayer, room.target].includes(slot)
                if (room.phase !== 2) return false
                // На показе всем выбирают не карту, а смотрят.
                if (room.showAllHand) return false
                const panika = room.currentPanika?.id
                if (panika) {
                    if (panika === utils.cardsDeck.tsepnayaReaksia.id) return !room.readyPlayers[slot]
                    if (panika === utils.cardsDeck.davaiDrujit.id) return slot === (room.isObmenReady ? room.target : room.currentPlayer)
                    if (panika === utils.cardsDeck.vremyaPriznaniy.id) return slot === room.vremyaPriznaniySlot
                    return [utils.cardsDeck.svidanieVSlepuyu.id, utils.cardsDeck.zabivchivost.id].includes(panika)
                        && slot === room.currentPlayer
                }
                // «Соблазн»: ходящий предлагает свою карту, цель отвечает своей — тот же обмен.
                return room.action === utils.cardsDeck.soblazn.id && slot === (room.isObmenReady ? room.target : room.currentPlayer)
            }
            // Отметка полученной карты гаснет навсегда, как только её владельцу пришло время выбрать карту руки:
            // подсветка прежней выглядела бы как уже сделанный выбор, а после шага возвращаться ей нечем — руку могли
            // и поменять («Забывчивость», «Свидание вслепую», «Цепная реакция»), и место в отметке стало бы чужим.
            // Обычного хода и защиты картой здесь нет: перед ходом игрок берёт карту из колоды, рука меняется,
            // и экран гасит подсветку сам; на защите картой её можно и не играть — отметка остаётся.
            const dismissReceivedCards = () => {
                for (const slot of Object.keys(state.receivedCard)) {
                    if (choosesHandCard(Number(slot))) state.receivedCard[slot].cleared = true
                }
            }
            // Полученная в обмене карта торчит на экране того, кто её получил, как будто на неё нажали, — выбранной
            // картой для стола она от этого не становится. Игроку уходит только место этой карты в руке.
            // places — пары «место за столом, карта в руке». Место верно сразу после обмена; с новым обменом отметка
            // сменяется. Номер обмена растёт с каждым обменом: так экран отличает новый обмен от прежнего,
            // даже если карта легла на то же место.
            const noteReceivedCards = (places) => {
                const exchange = 1 + Math.max(0, ...Object.values(state.receivedCard).map(received => received.exchange))
                for (const [slot, index] of places) state.receivedCard[slot] = { index, exchange }
            }
            const completeExchange = (index, bot) => {
                room.gameLog.push({
                    action: 'obmen',
                    ...logActors([room.currentPlayer, room.target]),
                    bot: bot,
                })
                if (typeof state.obmenCardIndex !== 'number' || isNaN(state.obmenCardIndex)) {
                    endGameUnexpected()
                    return
                }
                let firstCard = state.playerHand[room.currentPlayer][state.obmenCardIndex]
                let secondCard = state.playerHand[room.target][index]
                if (firstCard.id !== utils.cardsDeck.nechto.id && secondCard.id !== utils.cardsDeck.nechto.id) {
                    if (firstCard.id === utils.cardsDeck.zarajenie.id
                        && room.currentPlayer === state.nechto
                        && !state.zarajennie.includes(room.target)
                    ) {
                        state.zarajennie.push(room.target)
                    } else if (secondCard.id === utils.cardsDeck.zarajenie.id
                        && room.target === state.nechto
                        && !state.zarajennie.includes(room.currentPlayer)
                    ) {
                        state.zarajennie.push(room.currentPlayer)
                    }
                    state.playerHand[room.currentPlayer][state.obmenCardIndex] = secondCard
                    state.playerHand[room.target][index] = firstCard
                    // Карты поменялись местами: у каждого на месте отданной лежит полученная.
                    noteReceivedCards([[room.currentPlayer, state.obmenCardIndex], [room.target, index]])
                    // После «Давай дружить» идёт обычный обмен. Взявший смертельное число «Заражений» до него не доживает.
                    const hasSecondExchange = room.currentPanika?.id === utils.cardsDeck.davaiDrujit.id
                        && !hasLethalInfections(room.currentPlayer)
                        && !hasLethalInfections(room.target)
                    if (hasSecondExchange) {
                        restartExchange()
                    } else {
                        endRound()
                    }
                }
            }
            // Столько карт «Заражение» в руке выбивает игрока: три в режиме «смерть с трёх «Заражений»», иначе четыре.
            const lethalInfections = () => room.deathFromThreeInfections ? 3 : 4
            // В руке смертельное число «Заражений». Нечто это не касается.
            const hasLethalInfections = (slot) => state.nechto !== slot && countInfections(slot) >= lethalInfections()
            const checkInfectionDeath = (slot) => {
                if (hasLethalInfections(slot)) {
                    room.gameLog.push({ smetKrinj: 'smetKrinj', ...logActors([slot]) })
                    eliminatePlayer(slot)
                }
            }
            const eliminatePlayer = (target) => {
                if (target === state.nechto) {
                    checkEndGame(target)
                    return
                }
                state.discard.push(...state.playerHand[target])
                delete state.playerHand[target]
                // Руки больше нет — отмечать полученную карту нечего.
                delete state.receivedCard[target]
                if (room.dveri.includes(target)) {
                    room.dveri.splice(room.dveri.indexOf(target), 1)
                    const prevPlayer = getNextPlayer(true, target)
                    if (!room.dveri.includes(prevPlayer)) {
                        room.dveri.push(prevPlayer)
                    }
                }
                if (room.karantin[target]) {
                    delete room.karantin[target]
                    returnQuarantineToDiscard()
                }
                if (state.zarajennie.includes(target)) {
                    state.zarajennie.splice(state.zarajennie.indexOf(target), 1)
                    state.umerZarajennim.push(target)
                } else if (target !== state.nechto) {
                    state.umerChelovekom.push(target)
                }
            }
            // doors
            const doorsForClients = () => {
                const result = {}
                for (let slot of Object.keys(state.playerHand).map(Number)) {
                    result[slot] = {
                        prev: !isDoorMissing(getNextPlayer(true, slot), slot),
                        next: room.dveri.includes(slot),
                    }
                }
                return result
            }
            const isDoorMissing = (target, slot) => {
                const nextPlayer = slot ?? room.currentPlayer
                const prevPlayer = getNextPlayer(true, nextPlayer)
                return prevPlayer === target ? !room.dveri.includes(prevPlayer) : !room.dveri.includes(nextPlayer)
            }
            const returnDoorToDiscard = () => {
                state.discard.push(utils.cardsDeck.zakolchennayDver)
            }
            const removeDoor = (target, slot) => {
                if (!isDoorMissing(target, slot)) {
                    room.dveri.splice(room.dveri.indexOf(getNextPlayer(true, slot) === target ? target : slot), 1)
                    returnDoorToDiscard()
                }
            }
            // Бросок «Динамита» летит в цель через соседа middle: двери на этом пути снесены,
            // дальше цель отвечает как обычно.
            const throwDynamite = (middle) => {
                // В журнале — сторона броска, налево или направо от инициатора, как на кнопках выбора; имени цели нет.
                room.gameLog.push({
                    card: utils.cardsDeck.dynamite,
                    ...logActors([room.currentPlayer]),
                    side: middle === getNextPlayer(false, room.currentPlayer) ? 'left' : 'right',
                })
                removeDoor(middle, room.currentPlayer)
                removeDoor(room.target, middle)
                room.dynamiteChoice = null
                room.waitMoveSlot = room.target
                startTimer()
                broadcast()
            }
            // phase step
            const randomExchangeCardIndex = (slot, target) => {
                target = target ?? room.target
                let result
                if (slot === state.nechto) {
                    result = indexesWithoutNechto(state.playerHand[slot])
                } else if (state.zarajennie.includes(slot) && target === state.nechto) {
                    result = indexesSkippingOneInfection(state.playerHand[slot])
                } else {
                    result = state.playerHand[slot]
                        .map((card, index) => card.id !== utils.cardsDeck.zarajenie.id ? index : null)
                        .filter(index => index !== null)
                }
                if (result.length === 0 || result.some(index => getHandCard(slot, index).id === utils.cardsDeck.nechto.id)) {
                    endGameUnexpected()
                }
                return utils.shuffleArray(result)[0]
            }
            const randomDropCardIndex = (slot) => {
                let result
                if (slot === state.nechto) {
                    result = indexesWithoutNechto(state.playerHand[slot])
                } else if (state.zarajennie.includes(slot)) {
                    result = indexesSkippingOneInfection(state.playerHand[slot])
                } else {
                    result = state.playerHand[slot].map((card, index) => index)
                }
                if (result.length === 0 || result.some(index => getHandCard(slot, index).id === utils.cardsDeck.nechto.id)) {
                    endGameUnexpected()
                }
                return utils.shuffleArray(result)[0]
            }
            // Выбор наугад может не удаться: игроку нечего положить, ответить или сбросить — тогда партия
            // непредвиденно кончается без победителя (endGameUnexpected). Ход за игрока на этом обрывается:
            // после конца партии карты и очередь больше не меняются.
            const gameOver = () => room.phase === 0
            const resolvePassAction = () => {
                if (room.dynamiteChoice) {
                    // Инициатор не успел выбрать, куда кинуть «Динамит»: бросок наугад, цель отвечает дальше.
                    throwDynamite(utils.shuffleArray(Object.values(room.dynamiteChoice))[0])
                } else if (room.phase === 1) {
                    grabCard(true)
                } else if (room.phase === 3 && room.action !== utils.cardsDeck.strah.id) {
                    if (room.isObmenReady) {
                        startTimer()
                        broadcast()
                        const answer = randomExchangeCardIndex(room.target)
                        if (gameOver()) return
                        completeExchange(answer)
                    } else {
                        const offered = randomExchangeCardIndex(room.currentPlayer)
                        if (gameOver()) return
                        state.obmenCardIndex = offered
                        room.isObmenReady = true
                        room.waitMoveSlot = room.target
                        room.target = getNextPlayer(room.invertDirection, room.currentPlayer)
                        startTimer()
                        broadcast()
                    }
                } else if (room.action) {
                    if ([utils.cardsDeck.ognemet.id, utils.cardsDeck.dynamite.id, utils.cardsDeck.necronomicon.id].includes(room.action)) {
                        eliminatePlayer(room.target)
                        room.gameLog.push({
                            actors: [room.playerSlots[room.currentPlayer], room.playerSlots[room.target]],
                            bot: true,
                        })
                        if (room.phase !== 0) {
                            room.waitMoveSlot = room.currentPlayer
                            room.target = null
                            broadcast()
                            startExchange()
                        }
                    } else if (room.action === utils.cardsDeck.soblazn.id) {
                        if (room.isObmenReady) {
                            const answer = randomExchangeCardIndex(room.target)
                            if (gameOver()) return
                            // Карта для обмена уже отмечена: completeExchange берёт её сам. Вторым аргументом
                            // он ждёт отметку «обмен сделал сервер» — с индексом карты она попадала в запись журнала.
                            completeExchange(answer)
                        } else {
                            const offered = randomExchangeCardIndex(room.currentPlayer)
                            if (gameOver()) return
                            room.isObmenReady = true
                            state.obmenCardIndex = offered
                            startTimer()
                            broadcast()
                        }
                    } else if (room.action === utils.cardsDeck.analiz.id || room.action === utils.cardsDeck.lovecraft.id) {
                        state.showCard = {}
                        startExchange()
                    } else if (room.action === utils.cardsDeck.podozrenie.id) {
                        state.showCard = {}
                        startExchange()
                    } else if ([utils.cardsDeck.menyaemsyaMestami.id, utils.cardsDeck.smativayUdochki.id].includes(room.action)) {
                        swapSeats(room.currentPlayer, room.target)
                        startExchange()
                    } else if (room.action === utils.cardsDeck.strah.id) {
                        if (room.currentPanika?.id === utils.cardsDeck.davaiDrujit.id) {
                            restartExchange()
                        } else {
                            state.showCard = {}
                            endRound()
                        }
                    } else if (room.action === utils.cardsDeck.viski.id) {
                        // Время показа вышло: кто не успел нажать «ок», уже не считается.
                        room.showAllHand = null
                        startExchange()
                    } else if (room.action === utils.cardsDeck.uporstvo.id) {
                        let index = state.uporstvoCards.findIndex(card => card.id === utils.cardsDeck.nechto.id)
                        if (index === -1) {
                            index = utils.shuffleArray(state.uporstvoCards.map((card, position) => position))[0]
                        }
                        state.playerHand[room.currentPlayer].push(...state.uporstvoCards.splice(index, 1))
                        state.discard.push(...state.uporstvoCards)
                        state.showCard = {}
                        room.action = null
                        startTimer()
                        broadcast()
                    }

                    if (room.currentPanika) {
                        if (room.currentPanika.id === utils.cardsDeck.tsepnayaReaksia.id) {
                            for (const slot of Object.keys(state.playerHand).map(Number)) {
                                if (room.readyPlayers[slot]) continue
                                state.tsepnayaReaksiaObmenKard[slot] = randomExchangeCardIndex(slot, getNextPlayer(room.invertDirection, slot))
                                if (gameOver()) return
                            }
                            startTsepnayaReaksia()
                        } else if (room.currentPanika.id === utils.cardsDeck.tolkoMejduNami.id) {
                            if (room.target === null) {
                                tolkoMejduNamiPanika(room.currentPlayer, utils.shuffleArray(getNeighbours())[0])
                            } else {
                                room.waitMoveSlot = room.currentPlayer
                                state.showCard = {}
                                startExchange()
                            }
                        } else if (room.currentPanika.id === utils.cardsDeck.razDva.id) {
                            if (room.target !== null && !room.karantin[room.target] && room.target !== room.currentPlayer) {
                                if (!getThirdPlayers().includes(room.target)) {
                                    endGameUnexpected()
                                }
                                swapSeats(room.target, room.currentPlayer)
                            } else if (room.target === null) {
                                const target = utils.shuffleArray(getThirdPlayers()).find(slot => !room.karantin[slot])

                                if (target !== null && target !== undefined) {
                                    room.target = target
                                    swapSeats(target, room.currentPlayer)
                                }
                            }
                            startExchange()
                        } else if (room.currentPanika.id === utils.cardsDeck.iViEtoNazivaeteVecherinkoy.id) {
                            iViEtoNazivaeteVecherinkoyPanika()
                            room.currentPanika = null
                            startExchange()
                        } else if (room.currentPanika.id === utils.cardsDeck.davaiDrujit.id) {
                            if (room.isObmenReady) {
                                const answer = randomExchangeCardIndex(room.target, room.currentPlayer)
                                if (gameOver()) return
                                completeExchange(answer)
                            } else {
                                const canBeTarget = Object.keys(state.playerHand).map(Number).filter(player => player !== room.currentPlayer)
                                if (canBeTarget.length > 1) {
                                    room.target = utils.shuffleArray(canBeTarget)[0]
                                    if (!room.karantin[room.target]) {
                                        const offered = randomExchangeCardIndex(room.currentPlayer)
                                        if (gameOver()) return
                                        state.obmenCardIndex = offered
                                        room.isObmenReady = true
                                        room.waitMoveSlot = room.target
                                        startTimer()
                                        broadcast()
                                    } else {
                                        room.gameLog.push({
                                            action: 'ne-obmen',
                                            ...logActors([room.currentPlayer, room.target]),
                                        })
                                        restartExchange()
                                    }
                                }
                            }
                        } else if (room.currentPanika.id === utils.cardsDeck.svidanieVSlepuyu.id) {
                            const dropped = randomDropCardIndex(room.currentPlayer)
                            if (gameOver()) return
                            svidanieVSlepuyuPanika(room.currentPlayer, dropped)
                        } else if (room.currentPanika.id === utils.cardsDeck.ubiraysyaProch.id) {
                            const slots = Object.keys(state.playerHand).map(Number).filter(player => player !== room.currentPlayer && !room.karantin[player])
                            if (slots.length === 0) {
                                startExchange()
                                return
                            }
                            room.target = utils.shuffleArray(slots)[0]
                            ubiraysyaProchPanika(room.target, room.currentPlayer)
                        } else if (room.currentPanika.id === utils.cardsDeck.zabivchivost.id) {
                            zabivchivostAutoDrop(room.currentPlayer)
                        } else if (room.currentPanika.id === utils.cardsDeck.triChetyre.id) {
                            triChetyrePanika()
                        } else if (room.currentPanika.id === utils.cardsDeck.starieVerevki.id) {
                            starieVerevkiPanika()
                        } else if (room.currentPanika.id === utils.cardsDeck.uups.id) {
                            if (!room.showAllHand) {
                                uupsPanika()
                            } else {
                                room.showAllHand = null
                                startExchange()
                            }
                        } else if (room.currentPanika.id === utils.cardsDeck.vremyaPriznaniy.id) {
                            if (room.vremyaPriznaniySlot === null) {
                                vremyaPriznaniyPanika()
                            } else {
                                nextConfession()
                            }
                        }
                    }
                } else if (room.phase === 2 && !room.currentPanika) {
                    const cardIndex = randomDropCardIndex(room.currentPlayer)
                    if (gameOver()) return
                    state.discard.push(...state.playerHand[room.currentPlayer].splice(cardIndex, 1))
                    room.gameLog.push({ action: 'drop-card', ...logActors([room.currentPlayer]) })
                    broadcast()
                    startExchange()
                }
            }
            // utils
            const resetTable = () => {
                room.karantin = {}
                room.dveri = []
                room.winner = null
                state.nechto = null
                state.zarajennie = []
                state.survivors = []
                state.umerZarajennim = []
                state.umerChelovekom = []
            }
            const reshuffle = () => {
                // Сброс переходит в колоду, только когда там есть что перекладывать.
                if (state.deck.length === 0 && state.discard.length > 0) {
                    state.deck = [...state.discard]
                    utils.shuffleArray(state.deck)
                    state.discard = []
                    room.gameLog.push({ action: 'reshuffle' })
                }
            }
            const getNextPlayer = (invert, slot) => {
                invert = invert ?? room.invertDirection
                slot = slot ?? room.currentPlayer
                if (invert === false) {
                    slot++
                    while (!state.playerHand[slot]) {
                        if (slot > 11)
                            slot = 0
                        else
                            slot++
                    }
                    return slot
                } else {
                    slot--
                    while (!state.playerHand[slot]) {
                        if (slot < 0)
                            slot = 11
                        else
                            slot--
                    }
                    return slot
                }
            }
            const getNeighbours = () => {
                return [getNextPlayer(room.invertDirection), getNextPlayer(!room.invertDirection)]
            }
            const getThirdPlayers = () => {
                const ind = 3
                let slot = room.currentPlayer
                let i = 0
                while (i < ind) {
                    do {
                        slot++
                        if (slot > 11) {
                            slot = 0
                        }
                    } while (!state.playerHand[slot])
                    i++
                }
                let slotA = room.currentPlayer
                let o = 0
                while (o < ind) {
                    do {
                        slotA--
                        if (slotA < 0) {
                            slotA = 11
                        }
                    } while (!state.playerHand[slotA])
                    o++
                }
                return [slot, slotA]
            }
            const findEligiblePlayers = () => {
                room.normSosed = []
                room.normPlayer = []
                room.normThirdPlayers = []
                Object.keys(state.playerHand).map(Number).forEach(player => {
                    if ((getNeighbours().includes(player)) && !room.karantin[player]) {
                        room.normSosed.push(player)
                    }
                    if (getThirdPlayers().includes(player) && !room.karantin[player]) {
                        room.normThirdPlayers.push(player)
                    }
                    if (!room.karantin[player]) {
                        room.normPlayer.push(player)
                    }
                })
            }
            const refreshWaitMoveSlot = () => {
                if (room.phase === 3 && room.isObmenReady) {
                    room.waitMoveSlot = room.target
                } else if (room.phase === 3 && !room.isObmenReady) {
                    room.waitMoveSlot = room.currentPlayer
                } else if (room.phase === 2) {
                    room.waitMoveSlot = room.currentPlayer
                }
            }
            const swapSeats = (slot1, slot2) => {
                if (slot1 === slot2) {
                    refreshWaitMoveSlot()
                    return
                }

                if (room.currentPlayer === slot1) {
                    room.currentPlayer = slot2
                } else if (room.currentPlayer === slot2) {
                    room.currentPlayer = slot1
                }

                if (room.target === slot1) {
                    room.target = slot2
                } else if (room.target === slot2) {
                    room.target = slot1
                }

                if (slot1 === state.nechto) {
                    state.nechto = slot2
                } else if (slot2 === state.nechto) {
                    state.nechto = slot1
                }

                const quarantine1 = room.karantin[slot1]
                const quarantine2 = room.karantin[slot2]
                if (quarantine2 !== undefined) {
                    room.karantin[slot1] = quarantine2
                } else {
                    delete room.karantin[slot1]
                }
                if (quarantine1 !== undefined) {
                    room.karantin[slot2] = quarantine1
                } else {
                    delete room.karantin[slot2]
                }

                // Отметка полученной карты — про руку игрока: едет вместе с ней.
                const received1 = state.receivedCard[slot1]
                const received2 = state.receivedCard[slot2]
                if (received2 !== undefined) {
                    state.receivedCard[slot1] = received2
                } else {
                    delete state.receivedCard[slot1]
                }
                if (received1 !== undefined) {
                    state.receivedCard[slot2] = received1
                } else {
                    delete state.receivedCard[slot2]
                }

                const wasInfectedFirst = state.zarajennie.includes(slot1)
                const wasInfectedSecond = state.zarajennie.includes(slot2)
                if (wasInfectedFirst && !wasInfectedSecond) {
                    state.zarajennie.splice(state.zarajennie.indexOf(slot1), 1)
                    state.zarajennie.push(slot2)
                } else if (wasInfectedSecond && !wasInfectedFirst) {
                    state.zarajennie.splice(state.zarajennie.indexOf(slot2), 1)
                    state.zarajennie.push(slot1)
                }

                const firstPlayer = room.playerSlots[slot1]
                const secondPlayer = room.playerSlots[slot2]
                const firstHand = state.playerHand[slot1]
                const secondHand = state.playerHand[slot2]
                room.playerSlots[slot1] = secondPlayer
                room.playerSlots[slot2] = firstPlayer
                state.playerHand[slot1] = secondHand
                state.playerHand[slot2] = firstHand
                // Цвет места едет вместе с игроком: на новом месте стул остаётся его цвета.
                const firstColor = room.slotColors[slot1]
                const secondColor = room.slotColors[slot2]
                room.slotColors[slot1] = secondColor
                room.slotColors[slot2] = firstColor
                refreshWaitMoveSlot()
            }
            // Верхняя карта колоды; если колода пуста, в неё перетасовывается сброс.
            const takeDeckCard = () => {
                reshuffle()
                return state.deck.shift()
            }
            const grabCard = (bot) => {
                room.phase = 2
                room.gameLog.push({ action: 'grab-card', ...logActors([room.currentPlayer]) })
                let card = takeDeckCard()
                reshuffle()
                // Колода и сброс пусты: карта не достаётся, ход продолжается.
                if (card && card.type === utils.cardTypes.panika.id) {
                    room.currentPanika = card
                    room.action = card.id
                    room.gameLog.push({ card: card, panika: true, bot: bot })
                    state.discard.push(card)
                } else if (card) {
                    state.playerHand[room.currentPlayer].push(card)
                    if (card.id === utils.cardsDeck.nechto.id) {
                        becomeNechto(room.currentPlayer)
                    }
                }
                startTimer()
                broadcast()
            }
            const drawToHand = (player) => {
                const card = dealNewCard(player)
                if (card) state.playerHand[player].push(card)
            }
            // Добор вне взятия карты: «Паника» не разыгрывается, а уходит в сброс.
            const dealNewCard = (player) => {
                player = player ?? room.currentPlayer
                let card = takeDeckCard()
                let skipped = 0
                const available = state.deck.length + state.discard.length
                while (card && card.type === utils.cardTypes.panika.id) {
                    state.discard.push(card)
                    // В колоде и сбросе одни «Паники»: брать нечего.
                    if (++skipped >= available) return undefined
                    card = takeDeckCard()
                }
                if (card && card.id === utils.cardsDeck.nechto.id) {
                    becomeNechto(player)
                }
                return card
            }
            const canDropCard = (slot, index) => {
                const card = getHandCard(slot, index)
                if (card.id === utils.cardsDeck.nechto.id) {
                    return false
                } else if (state.nechto === slot || !state.zarajennie.includes(slot) || (countInfections(slot) >= 2 || card.id !== utils.cardsDeck.zarajenie.id)) {
                    return true
                }
            }
            const indexesWithoutNechto = (hand) => {
                return hand
                    .map((card, index) => card.id !== utils.cardsDeck.nechto.id ? index : null)
                    .filter(index => index !== null)
            }
            const indexesSkippingOneInfection = (hand) => {
                let skippedInfection
                return hand
                    .map((card, index) => {
                        if (card.id === utils.cardsDeck.zarajenie.id && !skippedInfection) {
                            skippedInfection = true
                            return null
                        } else {
                            return index
                        }
                    })
                    .filter(index => index !== null)
            }
            const countInfections = (slot) => {
                return Object.values(state.playerHand[slot]).filter(card => card.id === utils.cardsDeck.zarajenie.id).length
            }
            const returnQuarantineToDiscard = () => {
                state.discard.push(utils.cardsDeck.karantin)
            }
            const canOfferCard = (slot, index, target) => {
                if (![0, 1, 2, 3].includes(index)) return false

                const card = getHandCard(slot, index)
                if (card.id === utils.cardsDeck.nechto.id) {
                    return false
                } else if (card.id === utils.cardsDeck.zarajenie.id && slot === state.nechto) {
                    return true
                } else if (
                    card.id === utils.cardsDeck.zarajenie.id && target === state.nechto
                    && state.zarajennie.includes(slot) && countInfections(slot) > 1
                ) {
                    return true
                } else if (card.id !== utils.cardsDeck.zarajenie.id) {
                    return true
                }
            }
            // Карту в руке; у игрока без руки, например выбывшего, карты нет.
            const getHandCard = (slot, index) => {
                return state.playerHand[slot]?.[index]
            }
            const userJoin = (data) => {
                const user = data.userId
                if (!room.playerNames[user])
                    room.spectators.add(user)
                room.onlinePlayers.add(user)
                room.playerNames[user] = data.userName.substr && data.userName.substr(0, 60)
                broadcast()
            }
            const userLeft = (user) => {
                room.onlinePlayers.delete(user)
                if (room.spectators.has(user))
                    delete room.playerNames[user]
                room.spectators.delete(user)
                broadcast()
            }
            const userEvent = (user, event, data) => {
                this.lastInteraction = new Date()
                try {
                    const own = (handlers, name) => Object.prototype.hasOwnProperty.call(handlers, name)
                    if (own(this.userEventHandlers, event))
                        this.userEventHandlers[event](user, data[0], data[1], data[2], data[3])
                    else if (own(this.slotEventHandlers, event) && room.playerSlots.includes(user))
                        this.slotEventHandlers[event](room.playerSlots.indexOf(user), data[0], data[1], data[2], data[3], data[4])
                } catch (error) {
                    logServerError(error)
                }
            }
            const isAllPlayersReady = () => {
                return Object.keys(room.readyPlayers).length === Object.keys(state.playerHand).length
            }
            // Показ всем: «Виски» и «Уупс» открывают руку ходящего, «Время признаний» — выбранные карты того, кто их показывает.
            const isSharedShow = () => Boolean(room.showAllHand)
                && (room.action === utils.cardsDeck.viski.id
                    || [utils.cardsDeck.uups.id, utils.cardsDeck.vremyaPriznaniy.id].includes(room.currentPanika?.id))
            // Тот, чьи карты смотрят на показе всем.
            const shownSlot = () => room.currentPanika?.id === utils.cardsDeck.vremyaPriznaniy.id
                ? room.vremyaPriznaniySlot : room.currentPlayer
            // Живые игроки, которых ждёт открытый показ всем: все, кроме того, чьи карты показали, — кто ещё не нажал «ок».
            const awaitingViewers = () => Object.keys(state.playerHand)
                .map(Number).filter(slot => slot !== shownSlot() && !room.readyPlayers[slot])
            // Последний из ждущих закрыл показ: «Виски» и «Уупс» ведут к обмену, «Время признаний» — дальше по кругу.
            const closeSharedShow = () => {
                if (room.currentPanika?.id === utils.cardsDeck.vremyaPriznaniy.id) {
                    nextConfession()
                } else {
                    room.showAllHand = null
                    startExchange()
                }
            }
            const shufflePlayerSlots = () => {
                room.playerSlots = utils.shuffleArray(room.playerSlots)
            }
            const removePlayer = (playerId) => {
                if (room.spectators.has(playerId)) {
                    this.emit('user-kicked', playerId)
                    room.spectators.delete(playerId)
                } else {
                    room.playerSlots[room.playerSlots.indexOf(playerId)] = null
                    if (room.onlinePlayers.has(playerId)) {
                        room.spectators.add(playerId)
                        sendPersonalStates()
                    }
                }
            }
            // panika step
            const nextCardIsPanika = () => {
                return state.deck.length > 0 ? state.deck[0].type === utils.cardTypes.panika.id : null
            }
            const prevCardIsPanika = () => {
                return state.discard.length > 0
                    ? state.discard[state.discard.length - 1].type === utils.cardTypes.panika.id : null
            }
            // Снять все карантины: в сброс возвращается по карте «Карантин» на каждый действующий карантин.
            const dropAllQuarantines = () => {
                Object.values(room.karantin).filter((turns) => turns > 0).forEach(returnQuarantineToDiscard)
                room.karantin = {}
            }
            const starieVerevkiPanika = () => {
                dropAllQuarantines()
                room.currentPanika = null
                broadcast()
                startExchange()
            }
            const triChetyrePanika = () => {
                for (let i = room.dveri.length; i > 0; i--) {
                    returnDoorToDiscard()
                }
                room.dveri = []
                room.currentPanika = null
                startExchange()
            }
            const uupsPanika = () => {
                room.showAllHand = state.playerHand[room.currentPlayer]
                // Показ держится, пока остальные живые не подтвердят, что посмотрели, или пока не выйдет время.
                room.readyPlayers = {}
                startTimer()
                broadcast()
            }
            const iViEtoNazivaeteVecherinkoyPanika = () => {
                room.dveri.forEach(() => returnDoorToDiscard())
                room.dveri = []
                dropAllQuarantines()
                broadcast()

                const clockwise = false
                let swapsLeft = Math.floor(Object.keys(state.playerHand).length / 2)
                let first = room.currentPlayer
                let second = getNextPlayer(clockwise, first)
                while (swapsLeft-- > 0) {
                    swapSeats(first, second)
                    first = getNextPlayer(clockwise, second)
                    second = getNextPlayer(clockwise, first)
                }
                broadcast()
            }
            const razDvaPanika = (target) => {
                if (target !== null && !room.karantin[target] && getThirdPlayers().includes(target)) {
                    room.target = target
                    resolvePassAction()
                }
            }
            const ubiraysyaProchPanika = (target, slot) => {
                swapSeats(slot, target)
                room.currentPanika = null
                broadcast()
                startExchange()
            }
            const tolkoMejduNamiPanika = (slot, target) => {
                state.showCard[target] = state.playerHand[slot]
                room.target = target
                room.waitMoveSlot = room.target
                room.gameLog.push({
                    action: 'pokaz',
                    ...logActors([room.currentPlayer, room.target]),
                })
                startTimer()
                broadcast()
            }
            const davaiDrujitPanika = (slot, target, index) => {
                if (room.karantin[target]) {
                    room.gameLog.push({
                        action: 'ne-obmen',
                        ...logActors([room.currentPlayer, target]),
                    })
                    restartExchange()
                } else if (slot === room.currentPlayer && !room.isObmenReady) {
                    // Меняться можно только с другим живым игроком: иначе обмен некому завершить.
                    if (state.playerHand[target] && target !== slot && canOfferCard(slot, index, target)) {
                        room.target = target
                        state.obmenCardIndex = index
                        room.isObmenReady = true
                        room.waitMoveSlot = room.target
                        startTimer()
                        broadcast()
                    }
                } else if (slot === room.target && room.isObmenReady) {
                    if (canOfferCard(slot, index, target)) {
                        completeExchange(index)
                    }
                }
            }
            const startTsepnayaReaksia = () => {
                room.readyPlayers = {}
                Object.keys(state.playerHand).map(Number).forEach(slot => {
                    const firstCard = state.playerHand[slot][state.tsepnayaReaksiaObmenKard[slot]]
                    const nextPlayer = getNextPlayer(room.invertDirection, slot)
                    if (firstCard.id === utils.cardsDeck.zarajenie.id && slot === state.nechto && !state.zarajennie.includes(nextPlayer)) {
                        state.zarajennie.push(nextPlayer)
                    }
                    state.playerHand[nextPlayer].push(firstCard)
                    state.playerHand[slot].splice(state.tsepnayaReaksiaObmenKard[slot], 1)
                })
                // Когда все отдали и получили, у каждого пришедшая карта — последняя в руке.
                noteReceivedCards(Object.keys(state.playerHand).map(Number).map(slot => [slot, state.playerHand[slot].length - 1]))
                Object.keys(state.playerHand).map(Number).forEach(slot => {
                    checkInfectionDeath(slot)
                })
                room.currentPanika = null
                endRound()
            }
            const tsepnayaReaksiaPanika = (slot, index) => {
                // Выбрать карту можно один раз: пока все не готовы, запись остаётся на месте.
                if (state.playerHand[slot] && state.tsepnayaReaksiaObmenKard[slot] === undefined
                    && canOfferCard(slot, index, getNextPlayer(room.invertDirection, slot))) {
                    state.tsepnayaReaksiaObmenKard[slot] = index
                    room.readyPlayers[slot] = true
                    if (isAllPlayersReady()) {
                        startTsepnayaReaksia()
                    } else {
                        sendPersonalState(room.playerSlots[slot])
                    }
                    sendCommonState()
                }
            }
            const svidanieVSlepuyuPanika = (slot, index) => {
                const handSize = state.playerHand[slot].length
                drawToHand(slot)
                state.deck.unshift(getHandCard(slot, index))
                state.playerHand[slot].splice(index, 1)
                // Взятая из колоды карта ложится в конец руки; когда отданная ушла, она остаётся последней.
                // Брать было нечего — рука только уменьшилась, отмечать нечего.
                if (state.playerHand[slot].length === handSize) noteReceivedCards([[slot, handSize - 1]])
                room.currentPanika = null
                endRound()
            }
            const zabivchivostAutoDrop = (slot) => {
                const handCopy = [...state.playerHand[slot]]
                let result

                if (slot === state.nechto) {
                    result = indexesWithoutNechto(handCopy)
                } else if (state.zarajennie.includes(slot)) {
                    result = indexesSkippingOneInfection(handCopy)
                } else {
                    result = handCopy.map((card, index) => index)
                }

                if (result.length < 3) {
                    endGameUnexpected()
                    return
                }
                result = utils.shuffleArray(result)
                zabivchivostPanika(slot, result[0], result[1], result[2])
            }
            const zabivchivostPanika = (slot, index1, index2, index3) => {
                const indexes = [index1, index2, index3]
                const hand = state.playerHand[slot]
                if (new Set(indexes).size !== 3 || slot !== room.currentPlayer || !hand) return
                // Нечто нельзя сбрасывать карту «Нечто»,
                const forbidden = indexes.some(
                    (ind) => ![0, 1, 2, 3].includes(ind) || hand[ind].id === utils.cardsDeck.nechto.id,
                )
                // а заражённый не может избавиться от последней карты «Заражение».
                const dropsLastInfection = state.zarajennie.includes(slot) && countInfections(slot)
                    === indexes.filter((ind) => [0, 1, 2, 3].includes(ind) && hand[ind].id === utils.cardsDeck.zarajenie.id).length
                if (forbidden || dropsLastInfection) return
                state.discard.push(...indexes.map((ind) => hand[ind]))
                for (const ind of [...indexes].sort((a, b) => b - a)) {
                    hand.splice(ind, 1)
                }
                for (let i = 0; i < 3; i++) {
                    drawToHand(slot)
                }
                room.currentPanika = null
                broadcast()
                startExchange()
            }
            const vremyaPriznaniyPanika = () => {
                room.vremyaPriznaniySlot = room.currentPlayer
                room.waitMoveSlot = room.vremyaPriznaniySlot
                startTimer()
                broadcast()
            }
            // Шаг круга «Времени признаний» закрыт — карты показали, и все их посмотрели, либо показывающий промолчал:
            // круг идёт дальше. После полного круга или показанного «Заражения» начинается обмен.
            const nextConfession = () => {
                room.showAllHand = null
                // Подтверждения с показанного шага больше ни на что не влияют: следующий показ смотрят заново.
                room.readyPlayers = {}
                if (room.vremyaPriznaniySlot === getNextPlayer(!room.invertDirection, room.currentPlayer) || flags.confessionsFinished) {
                    room.waitMoveSlot = room.currentPlayer
                    room.vremyaPriznaniySlot = null
                    room.currentPanika = null // это надо
                    room.action = null
                    startTimer()
                    broadcast()
                    startExchange()
                } else {
                    room.vremyaPriznaniySlot = getNextPlayer(room.invertDirection, room.vremyaPriznaniySlot)
                    room.waitMoveSlot = room.vremyaPriznaniySlot
                    startTimer()
                    broadcast()
                }
            }

            this.userJoin = userJoin
            this.userLeft = userLeft
            this.userEvent = userEvent
            // Платформа рассылает общее состояние и сама — после смены имени, аватара или режима комнаты, —
            // но без служебных полей игры. Поэтому её рассылку заменяет рассылка модуля.
            this.updatePublicState = sendCommonState
            this.slotEventHandlers = {
                'grab-card': (slot) => {
                    if (room.currentPlayer === slot && room.phase === 1) {
                        grabCard()
                    }
                    broadcast()
                },
                'drop-card': (slot, index) => {
                    if (room.currentPlayer === slot && room.phase === 2 && room.action === null && [0, 1, 2, 3, 4].includes(index)) {
                        if (canDropCard(slot, index)) {
                            state.discard.push(...state.playerHand[slot].splice(index, 1))
                            room.gameLog.push({ action: 'drop-card', ...logActors([room.currentPlayer]) })
                            startExchange()
                        } else {
                            broadcast()
                        }
                    }
                },
                'play-card': (slot, index, target) => {
                    if (
                        (room.phase === 2 || room.action)
                        && room.currentPlayer === slot
                        && !room.karantin[slot]
                        && [0, 1, 2, 3, 4].includes(index)
                        && Object.keys(state.playerHand[slot]).length === 5
                    ) {
                        const card = getHandCard(slot, index)
                        const discardPlayedCard = () => {
                            state.discard.push(card)
                            state.playerHand[slot].splice(index, 1)
                        }
                        const logCard = (target) => {
                            target = target ?? room.target
                            room.gameLog.push({
                                card: card,
                                ...logActors([room.currentPlayer, target ?? null]),
                            })
                        }
                        const nextPlayer = getNextPlayer(room.invertDirection)
                        const prevPlayer = getNextPlayer(!room.invertDirection)
                        // Рука цели: так отсекаются и цель без руки, и цель не номером слота.
                        const targetHand = Number.isInteger(target) ? state.playerHand[target] : undefined
                        if (card.target === utils.targets.any.id && target !== room.currentPlayer && target !== null && targetHand) {
                            if (!room.karantin[target]) {
                                if (card.id === utils.cardsDeck.smativayUdochki.id) {
                                    room.action = utils.cardsDeck.smativayUdochki.id
                                    room.waitMoveSlot = target
                                    room.target = target
                                    discardPlayedCard()
                                    logCard(target)
                                    startTimer()
                                    broadcast()
                                } else if (card.id === utils.cardsDeck.soblazn.id) {
                                    room.action = utils.cardsDeck.soblazn.id
                                    room.target = target
                                    discardPlayedCard()
                                    logCard(target)
                                    startTimer()
                                    broadcast()
                                } else if (card.id === utils.cardsDeck.necronomicon.id) {
                                    room.action = utils.cardsDeck.necronomicon.id
                                    room.target = target
                                    room.waitMoveSlot = target
                                    discardPlayedCard()
                                    logCard(target)
                                    startTimer()
                                    broadcast()
                                } else if (card.id === utils.cardsDeck.lovecraft.id) {
                                    room.action = utils.cardsDeck.lovecraft.id
                                    room.target = target
                                    logCard(target)
                                    state.showCard[room.currentPlayer] = state.playerHand[room.target]
                                    discardPlayedCard()
                                    startTimer()
                                    broadcast()
                                }
                            }
                        } else if (card.target === utils.targets.sosed.id && (prevPlayer === target || nextPlayer === target) && targetHand) {
                            if (card.id === utils.cardsDeck.topor.id) {
                                if (!isDoorMissing(target)) {
                                    removeDoor(target, slot)
                                    logCard(target)
                                    discardPlayedCard()
                                    startExchange()
                                } else if (room.karantin[target]) {
                                    delete room.karantin[target]
                                    logCard(target)
                                    discardPlayedCard()
                                    returnQuarantineToDiscard()
                                    startExchange()
                                }
                            } else if (card.id === utils.cardsDeck.zakolchennayDver.id) {
                                if (isDoorMissing(target)) {
                                    room.dveri.push(getNextPlayer(true, slot) === target ? target : slot)
                                    logCard(target)
                                    state.playerHand[slot].splice(index, 1)
                                    startExchange()
                                }
                            } else if (!room.karantin[target] && isDoorMissing(target)) {
                                if (card.id === utils.cardsDeck.ognemet.id) {
                                    room.action = utils.cardsDeck.ognemet.id
                                    room.target = target
                                    room.waitMoveSlot = target
                                    discardPlayedCard()
                                    logCard(target)
                                    startTimer()
                                    broadcast()
                                } else if (card.id === utils.cardsDeck.analiz.id) {
                                    room.action = utils.cardsDeck.analiz.id
                                    room.target = target
                                    logCard(target)
                                    state.showCard[room.currentPlayer] = state.playerHand[room.target]
                                    discardPlayedCard()
                                    startTimer()
                                    broadcast()
                                } else if (card.id === utils.cardsDeck.podozrenie.id) {
                                    room.action = utils.cardsDeck.podozrenie.id
                                    room.target = target
                                    room.waitMoveSlot = room.currentPlayer
                                    logCard(target)
                                    discardPlayedCard()
                                    const showedCard = [state.playerHand[room.target][utils.shuffleArray([0, 1, 2, 3])[0]]]
                                    state.showCard[room.currentPlayer] = showedCard
                                    state.showCard[room.target] = showedCard
                                    startTimer()
                                    broadcast()
                                } else if (card.id === utils.cardsDeck.menyaemsyaMestami.id) {
                                    room.action = utils.cardsDeck.menyaemsyaMestami.id
                                    room.target = target
                                    room.waitMoveSlot = target
                                    discardPlayedCard()
                                    logCard(target)
                                    startTimer()
                                    broadcast()
                                }
                            }
                        } else if (card.target === utils.targets.selfOrSosed.id && [prevPlayer, nextPlayer, slot].includes(target) && targetHand) {
                            if (card.id === utils.cardsDeck.karantin.id) {
                                if ((isDoorMissing(target) && !room.karantin[target]) || slot === target) {
                                    room.target = target
                                    room.karantin[target] = 2
                                    state.playerHand[slot].splice(index, 1)
                                    flags.quarantineOnSelf = true
                                    logCard(target)
                                    startExchange()
                                }
                            }
                        } else if (
                            card.target === utils.targets.overSosed.id
                            && target !== room.currentPlayer
                            && !room.karantin[target]
                            && targetHand
                        ) {
                            const prevPrevPlayer = getNextPlayer(!room.invertDirection, prevPlayer)
                            const nextNextPlayer = getNextPlayer(room.invertDirection, nextPlayer)
                            if ([prevPrevPlayer, nextNextPlayer].includes(target) && card.id === utils.cardsDeck.dynamite.id) {
                                let middle
                                if (prevPrevPlayer === nextNextPlayer) {
                                    // Цель — второй и слева, и справа. Через кого полетит бросок, решает инициатор,
                                    // если на одном из путей есть дверь; без дверей путь ничего не меняет — бросок наугад.
                                    const choices = { left: getNextPlayer(false, slot), right: getNextPlayer(true, slot) }
                                    const hasDoorOnPath = Object.values(choices).some(
                                        neighbour => !isDoorMissing(neighbour, slot) || !isDoorMissing(target, neighbour)
                                    )
                                    if (hasDoorOnPath) {
                                        room.action = utils.cardsDeck.dynamite.id
                                        room.target = target
                                        room.waitMoveSlot = slot
                                        room.dynamiteChoice = choices
                                        discardPlayedCard()
                                        startTimer()
                                        broadcast()
                                        return
                                    }
                                    middle = utils.shuffleArray(Object.values(choices))[0]
                                } else if (target === prevPrevPlayer) {
                                    middle = prevPlayer
                                } else if (target === nextNextPlayer) {
                                    middle = nextPlayer
                                } else {
                                    endGameUnexpected()
                                }
                                room.action = utils.cardsDeck.dynamite.id
                                room.target = target
                                discardPlayedCard()
                                throwDynamite(middle)
                            }
                        } else {
                            if (card.id === utils.cardsDeck.uporstvo.id) {
                                // Брать нечего: колода и сброс пусты — карта не играется.
                                const drawn = [dealNewCard(), dealNewCard(), dealNewCard()].filter(Boolean)
                                if (drawn.length > 0) {
                                    room.action = utils.cardsDeck.uporstvo.id
                                    room.target = null
                                    logCard()
                                    discardPlayedCard()
                                    state.uporstvoCards = drawn
                                    state.showCard[slot] = drawn
                                    startTimer()
                                    broadcast()
                                }
                            } else if (card.id === utils.cardsDeck.glyadiPoStoronam.id) {
                                room.invertDirection = !room.invertDirection
                                logCard()
                                discardPlayedCard()
                                startExchange()
                            } else if (card.id === utils.cardsDeck.viski.id) {
                                room.showAllHand = state.playerHand[room.currentPlayer]
                                room.action = utils.cardsDeck.viski.id
                                // Показ держится, пока остальные живые не подтвердят, что посмотрели, или пока не выйдет время.
                                room.readyPlayers = {}
                                logCard()
                                discardPlayedCard()
                                startTimer()
                                broadcast()
                            }
                        }
                    }
                },
                'resolve-soblazn': (slot, index) => {
                    if (
                        slot === room.target && [0, 1, 2, 3].includes(index)
                        && room.action === utils.cardsDeck.soblazn.id
                        && room.isObmenReady
                        && canOfferCard(slot, index, room.currentPlayer)
                    ) {
                        completeExchange(index)
                    }
                },
                'resolve-obmen': (slot, index) => {
                    if (slot === room.target && [0, 1, 2, 3].includes(index)) {
                        if (room.isObmenReady && canOfferCard(slot, index, room.currentPlayer)) {
                            room.gameLog.push({ actors: room.currentPlayer, act: 'resolve-obmenivatsa' })
                            completeExchange(index)
                        }
                    }
                },
                'vilojit-kartu-na-obmen': (slot, index) => {
                    // Положить карту на обмен можно только в фазе обмена.
                    if (room.phase === 3 && slot === room.currentPlayer && [0, 1, 2, 3].includes(index) && canOfferCard(slot, index, room.target)) {
                        room.isObmenReady = true
                        state.obmenCardIndex = index
                        room.showAllHand = null
                        room.waitMoveSlot = room.target
                        room.gameLog.push({ actors: room.currentPlayer, act: 'start-obmenivatsa' })
                        startTimer()
                        broadcast()
                    }
                },
                'resolve-action': (slot, index) => {
                    let targetHand
                    // Карту читаем, только когда номер верный: иначе обращение по индексу падает.
                    const card = [0, 1, 2, 3].includes(index) ? getHandCard(slot, index) : undefined
                    if (room.action !== utils.cardsDeck.uporstvo.id) {
                        targetHand = state.playerHand[room.target]
                    }
                    if (card && slot === room.target && targetHand) {
                        // Новую карту игрок берёт до того, как сыгранная уйдёт в сброс:
                        // иначе при пустой колоде он тут же вытянет её же обратно.
                        const discardPlayedCard = () => {
                            state.playerHand[room.target].splice(index, 1)
                            drawToHand(room.target)
                            state.discard.push(card)
                        }
                        const logDefense = () => {
                            room.gameLog.push({ card: card, ...logActors([room.target]) })
                        }
                        if (room.action === utils.cardsDeck.ognemet.id) {
                            if (card.id === utils.cardsDeck.nikakogoShahlika.id) {
                                room.waitMoveSlot = room.currentPlayer
                                logDefense()
                                discardPlayedCard()
                                startExchange()
                            }
                        } else if (room.action === utils.cardsDeck.menyaemsyaMestami.id || room.action === utils.cardsDeck.smativayUdochki.id) {
                            if (card.id === utils.cardsDeck.mneIZdesNePloha.id) {
                                room.waitMoveSlot = room.currentPlayer
                                discardPlayedCard()
                                logDefense()
                                startExchange()
                            }
                        } else if (
                            room.phase === 3 || room.action === utils.cardsDeck.soblazn.id
                            || room.currentPanika?.id === utils.cardsDeck.davaiDrujit.id
                        ) {
                            if (
                                (card.id === utils.cardsDeck.mimo.id && room.target !== state.nechto)
                                || (card.id === utils.cardsDeck.mimo.id && room.target === state.nechto && !state.zarajennie.includes(room.currentPlayer))
                            ) {
                                logDefense()
                                discardPlayedCard()
                                room.target = getNextPlayer(room.invertDirection, room.target)
                                if (
                                    isDoorMissing(room.target, getNextPlayer(!room.invertDirection, room.target))
                                    && !room.karantin[room.target] && room.target !== room.currentPlayer
                                ) {
                                    room.waitMoveSlot = room.target
                                    startTimer()
                                    broadcast()
                                } else {
                                    endRound()
                                }
                            } else if (card.id === utils.cardsDeck.strah.id) {
                                discardPlayedCard()
                                logDefense()
                                state.showCard[room.target] = [state.playerHand[room.currentPlayer][state.obmenCardIndex]]
                                room.action = utils.cardsDeck.strah.id
                                room.waitMoveSlot = room.target
                                startTimer()
                                broadcast()
                            } else if (card.id === utils.cardsDeck.netUjSpasibo.id) {
                                room.waitMoveSlot = room.currentPlayer
                                logDefense()
                                discardPlayedCard()
                                if (room.currentPanika?.id === utils.cardsDeck.davaiDrujit.id) {
                                    restartExchange()
                                } else {
                                    endRound()
                                }
                            }
                        }
                    } else if (slot === room.currentPlayer && room.action === utils.cardsDeck.soblazn.id) {
                        if (canOfferCard(slot, index, room.target)) {
                            state.obmenCardIndex = index
                            room.isObmenReady = true
                            room.waitMoveSlot = room.target
                            startTimer()
                            broadcast()

                        }
                    } else if (room.action === utils.cardsDeck.uporstvo.id) {
                        if (slot === room.currentPlayer && [0, 1, 2].includes(index)) {
                            const nechtoIndex = state.uporstvoCards.findIndex(c => c.id === utils.cardsDeck.nechto.id)
                            // Если среди взятых карт есть «Нечто», выбрать можно только её.
                            if (nechtoIndex !== -1 && nechtoIndex !== index) return
                            if (index >= state.uporstvoCards.length) return
                            state.playerHand[slot].push(...state.uporstvoCards.splice(index, 1))
                            state.discard.push(...state.uporstvoCards)
                            room.action = null
                            state.showCard = {}
                            startTimer()
                            broadcast()
                        }
                    }
                },
                'resolve-pass-action': (slot) => {
                    // Пас цели «Динамита» не принимается, пока инициатор выбирает сторону броска: двери ещё не снесены.
                    if (
                        ([utils.cardsDeck.podozrenie.id, utils.cardsDeck.analiz.id, utils.cardsDeck.lovecraft.id].includes(room.action) && slot === room.currentPlayer)
                        || (slot === room.target && !room.dynamiteChoice)
                        // Пас в круге «Времени признаний» — от того, чей круг, и только пока карты не показаны: показ
                        // закрывают остальные, посмотрев его.
                        || (slot === room.vremyaPriznaniySlot && room.showAllHand === null)
                    ) {
                        resolvePassAction()
                    }
                },
                'throw-dynamite': (slot, middle) => {
                    // Сторону броска выбирает инициатор «Динамита»: только соседа и только пока выбор открыт.
                    const sides = Object.values(room.dynamiteChoice ?? {})
                    if (room.phase === 2 && slot === room.currentPlayer && sides.includes(middle)) {
                        throwDynamite(middle)
                    }
                },
                'confirm-view': (slot) => {
                    // «Ок» на показ всем нажимает каждый живой игрок один раз, кроме того, чьи карты показали: он их
                    // и так знает, его «ок» ничего не меняет. Последний из остальных закрывает показ, и партия идёт
                    // дальше, не дожидаясь таймера: «Виски» и «Уупс» — к обмену, «Время признаний» — по кругу.
                    if (room.phase === 2 && isSharedShow() && awaitingViewers().includes(slot)) {
                        room.readyPlayers[slot] = true
                        if (awaitingViewers().length === 0) {
                            closeSharedShow()
                        } else {
                            broadcast()
                        }
                    }
                },
                'panic-action': (slot, target, index, index1, index2, index3) => {
                    const panika = room.currentPanika
                    if (room.phase === 2 && panika && panika.type === utils.cardTypes.panika.id) {
                        // «Панику» разыгрывает тот, кто её вытянул; исключения отмечены в ветках.
                        if (panika.id === utils.cardsDeck.iViEtoNazivaeteVecherinkoy.id) {
                            if (slot !== room.currentPlayer) return
                            iViEtoNazivaeteVecherinkoyPanika()
                            room.currentPanika = null
                            startExchange()
                        } else if (panika.id === utils.cardsDeck.razDva.id) {
                            if (slot === room.currentPlayer) razDvaPanika(target)
                        } else if (panika.id === utils.cardsDeck.ubiraysyaProch.id) {
                            if (slot === room.currentPlayer && Number.isInteger(target) && state.playerHand[target] && !room.karantin[target] && target !== slot) {
                                room.target = target
                                ubiraysyaProchPanika(target, slot)
                            }
                        } else if (panika.id === utils.cardsDeck.starieVerevki.id) {
                            if (slot === room.currentPlayer) starieVerevkiPanika()
                        } else if (panika.id === utils.cardsDeck.tolkoMejduNami.id) {
                            if (slot === room.currentPlayer && target !== null && getNeighbours().includes(target)) {
                                tolkoMejduNamiPanika(slot, target)
                            }
                        } else if (panika.id === utils.cardsDeck.davaiDrujit.id) {
                            if ((target !== null && index !== null && slot === room.currentPlayer) || slot === room.target) {
                                davaiDrujitPanika(slot, target, index)
                            }
                        } else if (panika.id === utils.cardsDeck.vremyaPriznaniy.id) {
                            if (room.vremyaPriznaniySlot === null) {
                                if (slot === room.currentPlayer) vremyaPriznaniyPanika()
                                return
                            }
                            // Карты показывает тот, чей сейчас круг.
                            if (slot !== room.vremyaPriznaniySlot) return
                            const shownIndexes = [...new Set([index, index1, index2, index3].filter(index => index !== null))].sort((a, b) => a - b)
                            const playerHand = state.playerHand[room.vremyaPriznaniySlot]
                            const infectionIndexes = playerHand.map((card, index) => card.id === utils.cardsDeck.zarajenie.id ? index : null).filter(index => index !== null)
                            if (
                                shownIndexes.length === 0
                                || (shownIndexes.length < 4 && infectionIndexes.length === 0)
                                || !shownIndexes.every(index => [0, 1, 2, 3].includes(index))
                                || (infectionIndexes.length !== 0 && !infectionIndexes.some(index => shownIndexes.includes(index)))
                            ) {
                                return
                            }
                            room.showAllHand = shownIndexes.map(index => playerHand[index])
                            // Показ держится, пока остальные живые не подтвердят, что посмотрели, или пока не выйдет время:
                            // готовность с прошлого шага не считается.
                            room.readyPlayers = {}
                            if (infectionIndexes.length > 0 || room.vremyaPriznaniySlot === getNextPlayer(!room.invertDirection, room.currentPlayer)) {
                                flags.confessionsFinished = true
                            }
                            startTimer()
                            broadcast()
                        } else if (panika.id === utils.cardsDeck.tsepnayaReaksia.id) {
                            if ([0, 1, 2, 3].includes(index))
                                tsepnayaReaksiaPanika(slot, index)
                        } else if (panika.id === utils.cardsDeck.triChetyre.id) {
                            if (slot === room.currentPlayer) triChetyrePanika()
                        } else if (panika.id === utils.cardsDeck.uups.id) {
                            if (slot === room.currentPlayer && !room.showAllHand) {
                                uupsPanika()
                            }
                        } else if (panika.id === utils.cardsDeck.svidanieVSlepuyu.id) {
                            // Карту читаем, только когда номер верный: иначе обращение по индексу падает.
                            if (slot === room.currentPlayer && [0, 1, 2, 3].includes(index)) {
                                const card = getHandCard(slot, index)
                                if (
                                    card.id !== utils.cardsDeck.nechto.id &&
                                    (card.id !== utils.cardsDeck.zarajenie.id || !state.zarajennie.includes(slot) || countInfections(slot) > 1)
                                ) {
                                    svidanieVSlepuyuPanika(slot, index)
                                }
                            }
                        } else if (panika.id === utils.cardsDeck.zabivchivost.id) {
                            zabivchivostPanika(slot, index1, index2, index3)
                        }
                    }
                },
            }
            this.userEventHandlers = {
                ...this.eventHandlers,
                'start-game': (user) => {
                    if (user === room.hostId && room.phase === 0) {
                        startGame()
                    }
                },
                'abort-game': (user) => {
                    if (user === room.hostId) {
                        if (room.phase === 0) {
                            resetTable()
                            broadcast()
                        } else {
                            endGame()
                        }
                    }
                },
                'toggle-lock': (user) => {
                    if (user === room.hostId) {
                        room.teamsLocked = !room.teamsLocked
                        sendCommonState()
                    }
                },
                'players-join': (user, slot) => {
                    if (!room.teamsLocked && Number.isInteger(slot) && room.playerSlots[slot] === null) {
                        if (~room.playerSlots.indexOf(user)) {
                            room.playerSlots[room.playerSlots.indexOf(user)] = null
                        }
                        room.playerSlots[slot] = user
                        room.spectators.delete(user)
                        broadcast()
                    }
                },
                'start-with-nechto': (user) => {
                    if (room.hostId === user && room.phase === 0) {
                        room.startWithNechto = !room.startWithNechto
                        sendCommonState()
                    }
                },
                'toggle-death-from-three': (user) => {
                    if (room.hostId === user && room.phase === 0) {
                        room.deathFromThreeInfections = !room.deathFromThreeInfections
                        sendCommonState()
                    }
                },
                'spectators-join': (user) => {
                    if (!room.teamsLocked && ~room.playerSlots.indexOf(user)) {
                        room.playerSlots[room.playerSlots.indexOf(user)] = null
                        room.spectators.add(user)
                        broadcast()
                    }
                },
                'give-host': (user, playerId) => {
                    // Хоста можно передать только тому, кто зашёл в комнату.
                    if (room.hostId === user && playerId && user !== playerId && playerId in room.playerNames) {
                        room.hostId = playerId
                        this.emit('host-changed', user, playerId)
                        sendCommonState()
                    }
                },
                'remove-player': (user, playerId) => {
                    if (room.hostId === user && playerId !== null) {
                        removePlayer(playerId)
                        broadcast()
                    }
                },
                'update-avatar': (user, id) => {
                    room.playerAvatars[user] = id
                    sendCommonState()
                },
                'shuffle-players': (user) => {
                    if (room.hostId === user && room.phase === 0) {
                        shufflePlayerSlots()
                        resetTable()
                        broadcast()
                    }
                },
                'toggle-pause': (user) => {
                    if (user === room.hostId) {
                        room.paused = !room.paused
                        if (!room.paused) {
                            startTimer()
                        }
                        sendCommonState()
                    }
                },
                'set-timer': (user, smallTimer, bigTimer) => {
                    const inRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max
                    // Пределы те же, что в меню хоста: 5–69 секунд на взятие карты и 10–99 на остальное.
                    if (user === room.hostId && inRange(smallTimer, 5, 69) && inRange(bigTimer, 10, 99)) {
                        room.smallTimer = smallTimer
                        room.bigTimer = bigTimer
                        sendCommonState()
                    }
                },
                'set-promo': (user, lovecraft, necronomicon, dynamite) => {
                    if (user === room.hostId && room.phase === 0) {
                        room.promo.lovecraft = Boolean(lovecraft)
                        room.promo.necronomicon = Boolean(necronomicon)
                        room.promo.dynamite = Boolean(dynamite)
                        sendCommonState()
                    }
                },
            }
        }


        getPlayerCount() {
            return Object.keys(this.room.playerNames).length
        }

        getActivePlayerCount() {
            return this.room.onlinePlayers.size
        }

        getLastInteraction() {
            return this.lastInteraction
        }

        getSnapshot() {
            return {
                room: this.room,
                state: this.state,
            }
        }

        setSnapshot(snapshot) {
            if (!snapshot) return
            Object.assign(this.room, snapshot.room || {})
            Object.assign(this.state, snapshot.state || {})
            this.room.onlinePlayers = new JSONSet()
            this.room.spectators = new JSONSet()
            this.room.onlinePlayers.clear()
        }
    }

    class JSONSet extends Set {
        constructor(iterable) {
            super(iterable)
        }

        toJSON() {
            return [...this]
        }
    }

    registry.createRoomManager(path, GameState)
}

module.exports = init
// Настройки вынесены наружу: тесты задают режим новых комнат.
module.exports.settings = settings