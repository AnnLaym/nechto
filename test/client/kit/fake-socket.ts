type Handler = (data: unknown) => void

// Поддельный сокет: интерфейс шлёт в него команды, тесты кормят его состояниями.
export class FakeSocket {
    handlers = new Map<string, Handler[]>()
    sent: { event: string; args: unknown[] }[] = []

    of() {
        return this
    }
    on(event: string, handler: Handler) {
        this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler])
        return this
    }
    emit(event: string, ...args: unknown[]) {
        // По сети аргументы уходят как JSON: отсутствующие превращаются в null.
        this.sink?.(event, args)
        this.sent.push({ event, args: JSON.parse(JSON.stringify(args)) })
    }
    // Куда уходят команды: в сквозных тестах здесь настоящий сервер.
    sink?: (event: string, args: unknown[]) => void
    request() {
        return Promise.resolve()
    }
    // Сообщение от сервера: как будто оно пришло по сети.
    receive(event: string, data: unknown) {
        for (const handler of this.handlers.get(event) ?? []) handler(JSON.parse(JSON.stringify(data)))
    }
}

// Звуки создаются одним набором при загрузке экрана и помнят, чьи они: журнал игры общий для всех экранов,
// а тесту бывает нужно узнать, какой именно экран что сыграл. Чей экран загружается, сообщает openScreen.
let opening: string | null = null
export function openingScreen(user: string | null) {
    opening = user
}

export const played: FakeAudio[] = []

// Подделка звука: запоминает, что играли, и молчит. Как у настоящего, у остановленного звука
// позиция сохраняется, пока её не смотают на начало.
export class FakeAudio {
    currentTime = 0
    paused = true
    volume = 1
    constructor(
        public src: string,
        readonly owner: string | null = opening,
    ) {
        created.push(this)
    }
    play() {
        played.push(this)
        this.paused = false
        this.currentTime += 1
    }
    pause() {
        this.paused = true
    }
}

export const created: FakeAudio[] = []

const fileOf = (path: string) => path.replace(/\\/g, '/').split('/').pop()
export const soundNames = () => played.map((sound) => fileOf(sound.src))
// Звуки, сыгранные на экране этого игрока; from — с какого места общего журнала (см. mark у стола).
export const soundsOf = (owner: string, from = 0) => played.slice(from).filter((sound) => sound.owner === owner).map((sound) => fileOf(sound.src))
// Звуки, которые играют сейчас.
export const playing = () => created.filter((sound) => !sound.paused).map((sound) => fileOf(sound.src))
// Остановленные звуки, которые стоят не на начале.
export const stoppedOffStart = () => created.filter((sound) => sound.paused && sound.currentTime > 0).map((sound) => fileOf(sound.src))
