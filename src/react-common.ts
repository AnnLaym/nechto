// Что страница платформы даёт игре через глобали window.
export interface ReactAppWindow<GameState> extends Window {
    socket: {
        of: (namespace: string) => WrappedSocket
        on: (event: string, callback: (data: any) => void) => void
    }
    gameState: GameState
    gameApp: { userId: string }
    commonRoom: {
        getPlayerAvatarURL: (playerId: string) => string
    }
}

export interface WrappedSocket {
    on: (event: string, callback: (data: any) => void) => void
    emit: (event: string, ...args: any[]) => void
}
