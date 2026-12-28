import { Ref, ref, watch } from 'vue'
import { ReactAppWindow } from './react-common'
import { getSeatColorName } from './log'
import { playStateSounds, stopAllSounds } from './sound'

const GAME_CHANNEL = '/bg/nechto'
const DEFAULT_AVATAR = '/nechto/img/defaultAvatar.png'

export type User = string
export type Slot = number
export type CardId = string
// Форма, в которой экран зовёт место за столом: именительный — кто ходит, родительный — «сжигает» кого, дательный —
// «показывает руку» кому, творительный — «обмена с» кем, предложный — «использует на» ком. Ник не склоняется,
// поэтому форма важна только пустому месту.
export type NameForm = 'nom' | 'gen' | 'dat' | 'ins' | 'prep'

export interface Card {
    type: 'card' | 'panika'
    count?: Record<number, number>
    isAttacking?: boolean
    isDefending?: boolean
    action?: boolean
    endTurn?: boolean
    allReady?: boolean
    id: string
    // Номер картинки «Заражения» — файл z<номер>.png. Номер ставит сервер из файлов папки карт.
    zNumber?: number
    target?: 'sosed' | 'any' | 'selfOrSosed'
}

// Адрес картинки карты: у событий и «Паники» файл назван по id, у «Заражения» — по номеру картинки.
// pictures — номера картинок, имеющиеся на сервере (NechtoState.infectionPictures). Номера в этом списке нет —
// партия сохранена, когда файл был другим: берётся запасная картинка из списка, своя для каждого номера.
export function cardPicture(card: Card, pictures: readonly number[] = []) {
    if (card.type === 'panika') return '/nechto/cards/panika.png'
    if (card.id !== 'zarajenie') return `/nechto/cards/${card.id}.png`
    const asked = card.zNumber ?? 0
    const number = Number.isInteger(asked) && asked >= 0 ? asked : 0
    const spare = pictures.length > 0 && !pictures.includes(number) ? pictures[number % pictures.length] : number
    return `/nechto/cards/z${spare}.png`
}

export interface NechtoState {
    inited: boolean
    hostId: string
    playerSlots: (User | null)[]
    playerNames: Record<User, string>
    onlinePlayers: User[]
    spectators: User[]
    teamsLocked: boolean
    phase: 0 | 1 | 2 | 3 // 0 - нет игры, 1 - начало хода, до взятия карты, 2 - разыгрывание карты или паники, 3 - фаза обмена
    currentPlayer: Slot | null
    invertDirection: boolean
    startWithNechto: boolean
    deathFromThreeInfections: boolean // смерть с трёх карт «Заражение»; меняет хост в лобби
    promo: {
        lovecraft: boolean
        dynamite: boolean
        necronomicon: boolean
    }
    currentPanika: Card | null
    action: CardId | null | string
    karantin: Record<Slot, number>
    time: number
    timed: boolean
    // Сколько раз за партию время хода дошло до последней четверти: по росту счётчика звучит сигнал конца таймера.
    // В состоянии старого сервера нет.
    timerEnds?: number
    readyPlayers: Record<Slot, boolean>
    target: Slot | null
    vremyaPriznaniySlot: Slot | null
    dveri: Slot[]
    // Открытый выбор стороны «Динамита»: цель — вторая с обеих сторон, инициатор решает, через кого полетит бросок —
    // через соседа слева (по часовой стрелке) или справа. null — выбора нет.
    dynamiteChoice: { left: Slot; right: Slot } | null
    showAllHand?: Card[]
    gameLog: {
        action?: string
        card?: Card
        actors?: User[]
        // Цвет пустого места — тем же цветом журнал зовёт его вместо имени: игрок встал из-за стола, а его место ходит.
        // Лежит рядом с actors (на месте игрока — null) и только у записи, где есть пустое место. В состоянии старого сервера нет.
        actorColors?: (Slot | null)[]
        // Сторона броска «Динамита»: по часовой стрелке (сосед слева) или против (сосед справа). Имени цели в записи нет.
        side?: 'left' | 'right'
        panika?: boolean
        smetKrinj?: string
        nechto?: boolean
    }[]
    result?: string
    smallTimer: number
    bigTimer: number
    isObmenReady: boolean
    cards?: Card[]
    chekCards?: Card[]
    // Карта, полученная в последнем обмене: место в руке и номер обмена. Уходит только тому, кто её получил;
    // null — отметки нет. На экране карта торчит, как будто на неё нажали, но выбранной не считается.
    receivedCard?: { index: number; exchange: number } | null
    discardSize: number
    deckSize: number
    userId: User
    nechto?: Slot | null
    zarajennie?: Slot[]
    survivors?: Slot[]
    deckList?: Record<string, number>[]
    umerZarajennim?: Slot[]
    umerChelovekom?: Slot[]
    // Отметка «ты человек» — уходит только самому игроку; по ней на его месте значок человека. В состоянии старого сервера нет.
    chelovek?: Slot | null
    umerSlots: Slot[] | null
    userSlot: Slot | null
    currentCardPanik: Card | null
    fullTimer: number
    waitMoveSlot: Slot | null
    // Цвет игрока на партию — место, где он начал: после пересадки плашка и имя в журнале остаются своего цвета.
    startSlotColor: Record<User, Slot>
    // Цвет каждого места в партии — по номеру места: на старте свой, после пересадки — цвет игрока, который на него
    // пересел. Пустое место хранит цвет игрока, который с него встал. В лобби пусто. В состоянии старого сервера нет.
    slotColors?: Slot[]
    playerAvatars: Record<User, string>
    winner: string | null
    normSosed: Slot[]
    normPlayer: Slot[]
    normThirdPlayers: Slot[]
    dveriClient: Record<Slot, { prev: boolean; next: boolean }>
    isNextCardPanika: boolean | null
    isPrevCardPanika: boolean | null
    actionCard: Card | null
    bot: boolean | null
    paused: boolean
    // Номера картинок «Заражения» (файлы z<номер>.png), имеющиеся на сервере; в состоянии старого сервера нет.
    infectionPictures?: number[]
}

declare const window: ReactAppWindow<NechtoState>

const nechtoState = ref<NechtoState>(window.gameState || ({ inited: false } as NechtoState))
// Сколько общих состояний пришло с открытия страницы. По каждому рамки таймера начинают отсчёт заново:
// личное состояние время шага не несёт, и рамка на нём назад не отходит.
export const commonStates = ref(0)
let stateMaintained = false
let nechtoService: ReturnType<typeof createNechtoService> | undefined

// Аватар игрока; если своего нет — картинка по умолчанию.
export function avatarUrl(user: User) {
    return window.commonRoom.getPlayerAvatarURL(user) || DEFAULT_AVATAR
}

// Имя игрока по его id.
export function playerName(user: User | undefined): string {
    return (user !== undefined && nechtoState.value.playerNames[user]) || ''
}

// Цвет места — каким цветом покрашен стул и каким цветом экран зовёт пустое место (PlayerSeat, подсказки). В партии это
// цвет игрока — места, где он начал партию: после пересадки цвет уезжает вместе с ним, а вставший оставляет свой цвет
// на стуле, ведь партия продолжает ходить по его месту. В лобби у места свой цвет.
export function slotColorAt(slot: Slot): Slot {
    const seated = nechtoState.value.playerSlots[slot]
    return (seated !== null ? nechtoState.value.startSlotColor[seated] : undefined) ?? nechtoState.value.slotColors?.[slot] ?? slot
}

// Цвет игрока — как у его плашки за столом. Вставший из-за стола остаётся своего цвета до конца партии.
export function playerColorSlot(user: User): number {
    const seat = nechtoState.value.playerSlots.indexOf(user)
    return seat >= 0 ? slotColorAt(seat) : nechtoState.value.startSlotColor[user] ?? -1
}

// Имя, которым экран зовёт место за столом: ник сидящего на нём игрока, а пустое место — цвет стула (slotColorAt). Игрок
// может встать из-за стола посреди партии, а партия продолжает ходить по его месту, и подсказка должна говорить, чей ход.
export function playerNameAt(slot: Slot | null | undefined, form: NameForm = 'nom'): string {
    if (slot === null || slot === undefined) return ''
    const user = nechtoState.value.playerSlots[slot]
    return user === null || user === undefined ? getSeatColorName(slotColorAt(slot), form) : playerName(user)
}

// Показ карт всем: «Виски» и «Уупс» открывают руку ходящего, «Время признаний» — выбранные карты того, кто их показывает.
export function isSharedShow(state: NechtoState) {
    const panika = state.currentPanika?.id
    return Boolean(state.showAllHand) && (state.action === 'viski' || panika === 'uups' || panika === 'vremyaPriznaniy')
}

// Тот, чьи карты открыты на показе всем: на «Времени признаний» — показывающий, на остальных показах — ходящий.
export function shownSlot(state: NechtoState): Slot | null {
    return state.currentPanika?.id === 'vremyaPriznaniy' ? state.vremyaPriznaniySlot : state.currentPlayer
}

// Ждёт ли партия действия этого игрока на текущем шаге: для него идёт время, на его месте рамка таймера,
// и только ему звучит сигнал конца таймера. Большинство шагов ждут одного игрока — waitMoveSlot.
// Где действуют несколько: «Цепная реакция» — каждый живой, кто ещё не выбрал карту; показ всем — каждый живой,
// кроме того, чьи карты показали (он их и так знает), кто ещё не нажал «ок». Зрителя (slot null) партия не ждёт.
export function isAwaited(state: NechtoState, slot: Slot | null) {
    if (slot === null || state.phase === 0 || state.umerSlots?.includes(slot)) return false
    if (state.currentPanika?.id === 'tsepnayaReaksia') return !state.readyPlayers[slot]
    if (isSharedShow(state)) return slot !== shownSlot(state) && !state.readyPlayers[slot]
    return state.waitMoveSlot === slot
}

export function useNechtoService() {
    if (!nechtoService) nechtoService = createNechtoService()
    return nechtoService
}
export type UserLang = 'ua' | 'ru' | 'en'
export const userLang: Ref<UserLang> = ref(localStorage.userLang || 'ru')
// Языки идут по кругу: украинский, русский, английский.
const NEXT_LANGUAGE: Record<UserLang, UserLang> = { ua: 'ru', ru: 'en', en: 'ua' }
export function cycleLanguage() {
    const next = NEXT_LANGUAGE[userLang.value]
    // Незнакомое значение из хранилища не трогаем.
    if (next) userLang.value = next
    localStorage.userLang = userLang.value
}

export function createNechtoService() {
    const socket = window.socket.of(GAME_CHANNEL)
    // Что игрок выбрал на экране: карту в руке, цель и до трёх карт для «Паник» с выбором нескольких карт.
    const selectedCard = ref<number | null>(null)
    const selectedTarget = ref<Slot | null>(null)
    const extraSelection = ref<(number | null)[]>([null, null, null])
    // Карта, полученная в последнем обмене: торчит в руке, как будто на неё нажали. Это только подсветка:
    // выбранной картой для стола она не считается — чтобы сыграть или отдать её, нужно выбрать её кликом.
    const receivedCard = ref<number | null>(null)
    const clearCards = () => {
        selectedCard.value = null
        extraSelection.value = [null, null, null]
    }
    return {
        selectedCard,
        selectedTarget,
        extraSelection,
        receivedCard,
        clearCards,
        // Снять выбор карт и цели.
        clearSelection: () => {
            clearCards()
            selectedTarget.value = null
        },
        // Клик по карте в руке: подсветка полученной гаснет, карта выбирается; повторный клик снимает выбор.
        toggleCard: (index: number) => {
            receivedCard.value = null
            selectedCard.value = selectedCard.value === index ? null : index
        },
        // Клик по подсвеченной полученной карте: подсветка гаснет, серверу ничего не уходит.
        dismissReceivedCard: () => {
            receivedCard.value = null
        },
        // Клик по карте в «Панике», где выбирают несколько: повторный клик снимает выделение,
        // иначе карта занимает первое свободное место. Основное место — карта, которая выбирается и в обычном ходу.
        toggleForPanic: (index: number, useMainCard: boolean) => {
            receivedCard.value = null
            const places = useMainCard ? [selectedCard.value, ...extraSelection.value] : [...extraSelection.value]
            const chosen = places.indexOf(index)
            if (chosen !== -1) {
                places[chosen] = null
            } else {
                const free = places.indexOf(null)
                if (free !== -1) places[free] = index
            }
            const [main, ...extra] = places
            if (useMainCard) selectedCard.value = main
            extraSelection.value = useMainCard ? extra : places
        },

        toggleLock: () => socket.emit('toggle-lock'),
        dropCard: (index: number) => socket.emit('drop-card', index),
        playCard: (index: number, target?: null | Slot) => socket.emit('play-card', index, target),
        grabCard: () => socket.emit('grab-card'),
        resolveObmen: (index: number) => socket.emit('resolve-obmen', index),
        offerCard: (index: number | null) => socket.emit('vilojit-kartu-na-obmen', index),
        resolveAction: (index: number | null) => socket.emit('resolve-action', index),
        resolvePassAction: () => socket.emit('resolve-pass-action'),
        // «Ок» на показ всем: игрок подтвердил, что посмотрел чужую руку.
        confirmView: () => socket.emit('confirm-view'),
        // Сторона броска «Динамита»: через какого соседа бросок летит в цель.
        throwDynamite: (middle: Slot) => socket.emit('throw-dynamite', middle),
        // Событие всегда несёт пять аргументов: незаданные номера карт заменяются на null.
        panicAction: (index: number | null, target?: Slot | null, ...extra: (number | null)[]) => {
            const [first = null, second = null, third = null] = extra
            socket.emit('panic-action', target, index, first, second, third)
        },
        startGame: () => socket.emit('start-game'),
        abortGame: () => socket.emit('abort-game'),
        playersJoin: (target: Slot) => socket.emit('players-join', target),
        spectatorsJoin: () => socket.emit('spectators-join'),
        removePlayer: (target: User | null) => socket.emit('remove-player', target),
        giveHost: (target: User) => socket.emit('give-host', target),
        setRoomMode: () => socket.emit('set-room-mode', false),
        startWithNechto: () => socket.emit('start-with-nechto'),
        toggleDeathFromThree: () => socket.emit('toggle-death-from-three'),
        changeName: (name: string) => socket.emit('change-name', name),
        soblaznResolve: (index: number) => socket.emit('resolve-soblazn', index),
        shufflePlayers: () => socket.emit('shuffle-players'),
        pauseGame: () => socket.emit('toggle-pause'),
        setTimer: (smallTimer: number, bigTimer: number) => socket.emit('set-timer', smallTimer, bigTimer),
        setPromo: (lovecraft: boolean, necronomicon: boolean, dynamite: boolean) => socket.emit('set-promo', lovecraft, necronomicon, dynamite),
    }
}

// Ключ localStorage оставлен прежним: по нему игроки уже сохранили настройку звука.
const savedSoundOff = localStorage.getItem('offZvuk')
export const soundOff = ref(savedSoundOff !== null ? savedSoundOff === 'true' : false)

export function toggleSound() {
    soundOff.value = !soundOff.value
    localStorage.setItem('offZvuk', soundOff.value ? 'true' : 'false')
    // Выключили звук — то, что уже играет, смолкает сразу, а не доигрывает до конца.
    if (soundOff.value) stopAllSounds()
}

function maintainState() {
    if (!stateMaintained) {
        stateMaintained = true
        // Каким было последнее сообщение: личным — в нём роли сходятся с рассадкой — или общим.
        let personal = false
        window.socket.of(GAME_CHANNEL).on('state', (state: NechtoState) => {
            personal = false
            nechtoState.value = {
                ...nechtoState.value,
                ...state,
                userId: window.gameApp.userId,
                userSlot: getUserSlot(state),
            }
            commonStates.value += 1
        })
        window.socket.of(GAME_CHANNEL).on('player-state', (state: NechtoState) => {
            personal = true
            nechtoState.value = {
                ...nechtoState.value,
                ...state,
                userId: window.gameApp.userId,
            }
        })
        watch(nechtoState, (state, before) => {
            if (!nechtoService) return
            const service = nechtoService
            // Ход или роль цели ушла от игрока к другому.
            const turnPassed =
                (before.target === before.userSlot && state.target !== state.userSlot) || (before.currentPlayer === before.userSlot && state.currentPlayer !== state.userSlot)
            const panicOver = Boolean(before.currentPanika && !state.currentPanika)
            const hasPanicCards = service.extraSelection.value.some((index) => index !== null)

            // Выбор карт снимается, когда игроку больше нечего в них выбирать.
            if (service.selectedCard.value !== null || hasPanicCards) {
                if (
                    turnPassed ||
                    (before.phase === 2 && state.phase === 3) ||
                    (!before.showAllHand && state.showAllHand) ||
                    (!before.chekCards && state.chekCards) ||
                    panicOver ||
                    state.phase === 1 ||
                    before.cards !== state.cards
                ) {
                    service.selectedCard.value = null
                }
            }
            if (panicOver) service.extraSelection.value = [null, null, null]

            // Подсветка полученной в обмене карты живёт, пока рука та же: место в отметке верно только для той руки,
            // в которую карта пришла. Новое сообщение с той же рукой подсветку не трогает.
            if (service.receivedCard.value !== null && !sameHand(before.cards, state.cards)) service.receivedCard.value = null
            // Новый обмен подсвечивает полученную карту: номер обмена отличает его от прежнего, даже если карта легла
            // на то же место. Состояние, пришедшее при открытии страницы, подсветки не даёт: обмен был раньше, и рука
            // с тех пор могла измениться.
            const received = state.receivedCard
            if (received === null) service.receivedCard.value = null
            if (received && before.receivedCard !== undefined && received.exchange !== before.receivedCard?.exchange) {
                service.receivedCard.value = received.index
            }

            if (service.selectedTarget.value !== null) {
                if (turnPassed || (before.phase === 1 && state.phase === 2) || (before.phase === 2 && state.phase === 3)) {
                    service.selectedTarget.value = null
                }
            }
            playStateSounds(before, state, personal)
        })
    }
}

// Одна и та же рука по картам: те же карты в том же порядке. Сама рука могла прийти новым сообщением.
function sameHand(before: Card[] | undefined, after: Card[] | undefined) {
    if (before === after) return true
    return before?.length === after?.length && (before ?? []).every((card, index) => card.id === after?.[index].id && card.zNumber === after?.[index].zNumber)
}

function getUserSlot(state: NechtoState) {
    const slot = state.playerSlots.indexOf(window.gameApp.userId)
    return slot === -1 ? null : slot
}

export function useNechtoState() {
    maintainState()
    return nechtoState
}
