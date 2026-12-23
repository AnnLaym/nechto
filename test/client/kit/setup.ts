import { vi } from 'vitest'
import { FakeAudio, FakeSocket } from './fake-socket'

// Подменяет то, что в настоящей игре даёт страница платформы.
vi.stubGlobal('socket', new FakeSocket())
vi.stubGlobal('gameApp', { userId: 'p1' })
vi.stubGlobal('gameState', undefined)
vi.stubGlobal('commonRoom', {
    getPlayerAvatarURL: () => '',
    getPlayerName: (id: string) => id,
})
vi.stubGlobal('createHyphenator', () => () => {
    //
})
vi.stubGlobal('hyphenationPatternsRu', {})
vi.stubGlobal('hyphenationPatternsEnUs', {})
vi.stubGlobal('popup', { prompt: vi.fn(), alert: vi.fn() })
vi.stubGlobal('Audio', FakeAudio)
