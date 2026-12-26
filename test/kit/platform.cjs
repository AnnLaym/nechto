'use strict'
// Подделка ядра платформы для серверных тестов.
// Игровой модуль получает платформу параметром init(wsServer, path), поэтому
// в тестах вместо неё подаётся эта подделка, а код игры не меняется.
const { EventEmitter } = require('node:events')
const path = require('node:path')

const ROOT = path.join(__dirname, '..', '..')
const init = require(path.join(ROOT, 'module.cjs'))

// Возвращает платформу и всё, что игра через неё отправила наружу.
function createPlatform() {
    const platform = { sent: [], logs: [], pages: [], GameState: null }

    // Как в базовом классе платформы: смена имени — его обработчик, и он сам рассылает общее состояние
    // комнаты игрокам как есть.
    class RoomState extends EventEmitter {
        constructor(hostId, hostData, userRegistry) {
            super()
            this.userRegistry = userRegistry
            this.room = {}
            this.eventHandlers = {
                'change-name': (user, value) => {
                    this.room.playerNames[user] = value.substr(0, 60)
                    this.updatePublicState()
                },
            }
        }

        send(target, event, data) {
            this.userRegistry.send(target, event, data)
        }

        updatePublicState() {
            this.send(this.room.onlinePlayers, 'state', this.room)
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

    init(wsServer, '/nechto')

    platform.userRegistry = userRegistry
    platform.registry = registry
    return platform
}

// Подменяет настройки модуля (module.exports.settings) на время run.
// Так комната создаётся с заданным режимом: на настоящей платформе модуль запускается один раз,
// а комнаты создаются позже и запоминают настройку.
function withSettings(settings, run) {
    const saved = { ...init.settings }
    Object.assign(init.settings, settings)
    try {
        return run()
    } finally {
        Object.assign(init.settings, saved)
    }
}

module.exports = { createPlatform, withSettings, ROOT }
