'use strict'
// Подделка ядра платформы для серверных тестов.
// Игровой модуль получает платформу параметром init(wsServer, path), поэтому
// в тестах вместо неё подаётся эта подделка, а код игры не меняется.
const { EventEmitter } = require('node:events')
const path = require('node:path')

const ROOT = path.join(__dirname, '..', '..')
const init = require(path.join(ROOT, 'module.cjs'))

// Возвращает платформу и всё, что игра через неё отправила наружу.
// settings — настройки модуля (module.exports.settings) на время создания комнаты: комната запоминает их.
function createPlatform(settings) {
    const platform = { sent: [], logs: [], pages: [], GameState: null }

    class RoomState extends EventEmitter {
        constructor() {
            super()
            this.room = {}
            this.eventHandlers = {}
        }
    }

    const userRegistry = {
        // Сообщение игрокам в том виде, в каком оно уходит в сеть.
        send(target, event, data) {
            const many = typeof target === 'object' && target !== null && typeof target[Symbol.iterator] === 'function'
            const users = many ? [...target] : [target]
            let wire
            try {
                wire = JSON.parse(JSON.stringify(data))
            } catch {
                wire = { ...data }
            }
            for (const user of users) platform.sent.push({ user, event, data: wire })
        },
    }

    // В модуле реестр — это wsServer.users: там и базовый класс комнаты, и методы реестра.
    const registry = {
        games: { citadels: { id: 'citadels' } },
        handleAppPage: (...args) => platform.pages.push(args),
        log: (message) => platform.logs.push(String(message)),
        createRoomManager: (roomPath, GameState) => {
            platform.GameState = GameState
        },
        RoomState,
    }

    const wsServer = {
        app: { use() {} },
        static: (dir) => `static:${dir}`,
        users: registry,
    }

    const saved = { ...init.settings }
    Object.assign(init.settings, settings)
    init(wsServer, '/nechto')
    Object.assign(init.settings, saved)

    platform.userRegistry = userRegistry
    platform.registry = registry
    return platform
}

module.exports = { createPlatform, ROOT }
