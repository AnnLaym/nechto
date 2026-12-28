import { vi } from 'vitest'
import { FakeAudio, FakeSocket } from './fake-socket'

// Подменяет то, что в настоящей игре даёт страница платформы.
vi.stubGlobal('socket', new FakeSocket())
vi.stubGlobal('gameApp', { userId: 'p1' })
vi.stubGlobal('gameState', undefined)
vi.stubGlobal('commonRoom', {
    getPlayerAvatarURL: () => '',
})
vi.stubGlobal('popup', { prompt: vi.fn(), alert: vi.fn(), confirm: vi.fn() })
vi.stubGlobal('Audio', FakeAudio)
