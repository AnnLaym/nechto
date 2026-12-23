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

export const played: string[] = []

// Подделка звука: запоминает, что играли, и молчит.
export class FakeAudio {
    currentTime = 0
    volume = 1
    constructor(public src: string) {}
    play() {
        played.push(this.src)
    }
    pause() {}
}

export const soundNames = () => played.map((path) => path.replace(/\\/g, '/').split('/').pop())
