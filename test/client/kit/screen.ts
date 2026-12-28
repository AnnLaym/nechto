import { DOMWrapper, mount, VueWrapper } from '@vue/test-utils'
import { vi } from 'vitest'
import { nextTick } from 'vue'
import { created, FakeSocket, openingScreen, played, soundNames } from './fake-socket'

export const players = (count: number) => Array.from({ length: count }, (_, index) => `p${index + 1}`)
export const card = (id: string, extra: object = {}) => ({ type: 'card', id, ...extra })

// Общее состояние комнаты по умолчанию: лобби на четверых, p1 — хост.
export function roomState(overrides: object = {}) {
    const names = players(4)
    return {
        inited: true,
        hostId: 'p1',
        playerSlots: [...names, ...Array(8).fill(null)],
        playerNames: Object.fromEntries(names.map((name) => [name, name])),
        onlinePlayers: names,
        spectators: [],
        teamsLocked: false,
        phase: 0,
        currentPlayer: null,
        invertDirection: false,
        startWithNechto: true,
        deathFromThreeInfections: false,
        promo: { lovecraft: false, necronomicon: false, dynamite: false },
        currentPanika: null,
        action: null,
        karantin: {},
        time: 0,
        fullTimer: 0,
        timed: true,
        paused: false,
        readyPlayers: {},
        target: null,
        vremyaPriznaniySlot: null,
        dveri: [],
        dynamiteChoice: null,
        showAllHand: null,
        gameLog: [],
        smallTimer: 15,
        bigTimer: 35,
        isObmenReady: false,
        deckSize: 0,
        discardSize: 0,
        umerSlots: [],
        survivors: [],
        umerZarajennim: [],
        umerChelovekom: [],
        dveriClient: {},
        isNextCardPanika: null,
        isPrevCardPanika: null,
        waitMoveSlot: null,
        startSlotColor: {},
        slotColors: [],
        playerAvatars: {},
        normSosed: [],
        normPlayer: [],
        normThirdPlayers: [],
        deckList: [],
        winner: null,
        ...overrides,
    }
}

// Личное состояние игрока по умолчанию: человек без ролей.
export function ownState(overrides: object = {}) {
    return { nechto: null, zarajennie: null, cards: [], chekCards: null, receivedCard: null, ...overrides }
}

const screens: Screen[] = []

export class Screen {
    // Каждое новое состояние накладывается на предыдущее: так меняется состояние в настоящей партии.
    private roomOverrides: object = {}
    private ownOverrides: object = {}

    constructor(readonly wrapper: VueWrapper, readonly socket: FakeSocket, readonly user: string) {}

    // Общее состояние от сервера.
    async state(overrides: object = {}) {
        this.roomOverrides = { ...this.roomOverrides, ...overrides }
        this.receive('state', roomState(this.roomOverrides))
        await nextTick()
    }
    // Личное состояние игрока от сервера.
    async own(overrides: object = {}) {
        this.ownOverrides = { ...this.ownOverrides, ...overrides }
        this.receive('player-state', ownState(this.ownOverrides))
        await nextTick()
    }
    // Экран узнаёт себя через window.gameApp: на время сообщения окно считает себя его игроком.
    // В одном тесте несколько экранов, и иначе все они считали бы себя последним открытым.
    private receive(event: string, data: unknown) {
        const game = window.gameApp as { userId: string }
        const previous = game.userId
        game.userId = this.user
        this.socket.receive(event, data)
        game.userId = previous
    }
    get text() {
        return this.wrapper.text()
    }
    buttons() {
        return this.wrapper.findAll('.control').map((button) => button.text())
    }
    async clickButton(text: string) {
        const button = this.wrapper.findAll('.control').find((item) => item.text() === text)
        if (!button) throw new Error(`кнопки «${text}» нет на экране; есть: ${this.buttons().join(', ')}`)
        await button.trigger('click')
        await nextTick()
    }
    // Кнопка нижнего меню по имени значка.
    async clickIcon(name: string) {
        const icon = this.wrapper.findAll('i.material-icons').find((item) => item.text() === name)
        if (!icon) throw new Error(`значка «${name}» нет на экране`)
        await icon.trigger('click')
        await nextTick()
    }
    // Карта в руке по номеру.
    async clickCard(index: number) {
        const item = this.wrapper.findAll('.hand .game-card')[index]
        if (!item) throw new Error(`карты №${index} нет в руке`)
        await item.trigger('click')
        await nextTick()
    }
    // Место за столом, где сидит игрок.
    seatOf(name: string) {
        const seat = this.wrapper.findAll('.seat').find((item) => item.text().includes(name))
        if (!seat) throw new Error(`игрока «${name}» нет за столом`)
        return seat
    }
    // Первое свободное место с кнопкой «сесть».
    freeSeat() {
        const seat = this.wrapper.findAll('.seat').find((item) => item.text().includes('сесть'))
        if (!seat) throw new Error('свободных мест нет')
        return seat
    }
    // Классы места, где сидит игрок: подсветка цели.
    seatClasses(name: string) {
        return this.seatOf(name).classes()
    }
    // Цвет места, где сидит игрок: значение переменной, которое место ставит само из палитры по своему цвету.
    seatColor(name: string) {
        return this.seatColorAt(this.whereIs(name))
    }
    // Цвета имён в журнале в порядке записей: стиль, который имя ставит само из палитры мест.
    logActorColors() {
        return this.wrapper.findAll('.log .actor').map((actor) => actor.attributes('style') ?? '')
    }
    // Место за столом в положении whereIs («top#0», «right#0») — на нём может никого не быть.
    seatAt(where: string) {
        const seat = this.wrapper.findAll('.seat').find((item) => this.positionOf(item) === where)
        if (!seat) throw new Error(`места «${where}» нет за столом`)
        return seat
    }
    // Цвет места в положении whereIs: значение переменной, которое место ставит само из палитры по своему цвету.
    seatColorAt(where: string) {
        return this.seatAt(where).element.style.getPropertyValue('--slot-color').trim()
    }
    // Положение места за столом: ряд стола и место в нём, например «top#0» или «right#0».
    private positionOf(seat: DOMWrapper<Element>) {
        const row = seat.element.closest('.row-top, .row-bottom, .side-column')
        if (!row) return 'вне стола'
        if (!row.classList.contains('side-column')) return `${row.classList.contains('row-top') ? 'top' : 'bottom'}#${[...row.children].indexOf(seat.element)}`
        const siblings = [...row.parentElement.children]
        const table = siblings.findIndex((sibling) => sibling.classList.contains('table-space'))
        const side = siblings.indexOf(row) < table ? 'left' : 'right'
        return `${side}#${siblings.filter((sibling, index) => sibling.classList.contains('side-column') && index < table === (side === 'left')).indexOf(row)}`
    }
    // Где сидит игрок: положение его места за столом.
    whereIs(name: string) {
        return this.positionOf(this.seatOf(name))
    }
    // Карты в руке: обозначение по картинке; «Заражение» показывается как z<номер>.
    handIds() {
        return this.wrapper.findAll('.hand .game-card .art').map((picture) => (picture.attributes('style').match(/cards\/([^/)]+)\.png/) ?? [])[1])
    }
    // Номера карт в руке, которые торчат как выбранные.
    raisedCards() {
        return this.wrapper.findAll('.hand .game-card').flatMap((item, index) => (item.classes().includes('picked') ? [index] : []))
    }
    // Закрытые карты на столе («рубашкой вверх»): по какой картинке каждая нарисована.
    closedCardPictures() {
        return this.wrapper.findAll('.face-down-card').map((item) => (item.attributes('style')?.match(/cards\/([^/)]+)\.png/) ?? [])[1])
    }
    // Карты, показанные на столе лично игроку или всем.
    shownIds() {
        return this.wrapper.findAll('.shown-cards .game-card .art').map((picture) => (picture.attributes('style').match(/cards\/([^/)]+)\.png/) ?? [])[1])
    }
    // Карту в руке по обозначению.
    async clickHand(id: string) {
        const index = this.handIds().indexOf(id)
        if (index === -1) throw new Error(`карты «${id}» нет в руке: ${this.handIds().join(', ')}`)
        await this.clickCard(index)
    }
    // Подсказка: кто сейчас что должен сделать.
    hint() {
        return this.wrapper.get('.side-panel .turn-hint .text').text().replace(/\s+/g, ' ').trim()
    }
    // Команды, которые интерфейс отправил серверу.
    sent(event?: string) {
        return this.socket.sent.filter((message) => !event || message.event === event).map((message) => message.args)
    }
    sounds() {
        return soundNames()
    }
    close() {
        this.wrapper.unmount()
    }
}

// Открывает настоящий интерфейс для игрока. Каждый экран получает собственную копию модулей игры.
export async function openScreen(user = 'p1'): Promise<Screen> {
    vi.resetModules()
    ;(window as any).gameApp = { userId: user }
    played.length = 0
    created.length = 0
    // Звуки, созданные при загрузке этого экрана, считаются его: так тест узнаёт, какой экран что сыграл.
    openingScreen(user)
    const socket = new FakeSocket()
    ;(window as any).socket = socket
    document.body.innerHTML = '<div id="app"></div>'
    const { default: App } = await import('../../../src/App.vue')
    openingScreen(null)
    const wrapper = mount(App, { attachTo: '#app' })
    const screen = new Screen(wrapper, socket, user)
    screens.push(screen)
    return screen
}

export function closeScreens() {
    for (const screen of screens.splice(0)) screen.close()
}
