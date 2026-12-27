import analizFile from './components/zvuki/analiz.mp3'
import clickFile from './components/zvuki/click.mp3'
import dynamiteFile from './components/zvuki/dynamite.mp3'
import glyadiPoStoronamFile from './components/zvuki/glyadiPoStoronam.mp3'
import grabCardFile from './components/zvuki/grabCard.mp3'
import karantinFile from './components/zvuki/karantin.mp3'
import lovecraftFile from './components/zvuki/lovecraft.mp3'
import mimoFile from './components/zvuki/mimo.mp3'
import mneIZdesNePlohaFile from './components/zvuki/mneIZdesNePloha.mp3'
import nechtoFile from './components/zvuki/nechto.mp3'
import nechtoWinFile from './components/zvuki/nechtoWin.mp3'
import necronomiconFile from './components/zvuki/necronomicon.mp3'
import nikakogoShahlikaFile from './components/zvuki/nikakogoShahlika.mp3'
import ognemetFile from './components/zvuki/ognemet.mp3'
import panikaFile from './components/zvuki/panika.mp3'
import podozrenieFile from './components/zvuki/podozrenie.mp3'
import soblaznFile from './components/zvuki/soblazn.mp3'
import startGameFile from './components/zvuki/startGame.mp3'
import startRoundFile from './components/zvuki/startRound.mp3'
import startWithNechtoFile from './components/zvuki/startWithNechto.mp3'
import strahFile from './components/zvuki/strah.mp3'
import swapSeatsFile from './components/zvuki/swapSeats.mp3'
import timerEndFile from './components/zvuki/timerEnd.wav'
import toporFile from './components/zvuki/topor.mp3'
import uporstvoFile from './components/zvuki/uporstvo.mp3'
import viskiFile from './components/zvuki/viski.mp3'
import zakolchennayDverFile from './components/zvuki/zakolchennayDver.mp3'
import zarajenieFile from './components/zvuki/zarajenie.mp3'
import { isAwaited, NechtoState, soundOff } from './service'

// Звуки карт названы по id карты, звуки событий — по событию.
// Звуки «Мимо!», «Никакого шашлыка!» и «Соблазна» записаны, но пока ни на что не назначены.
const sounds = {
    startRound: new Audio(startRoundFile),
    startGame: new Audio(startGameFile),
    startGameWithNechto: new Audio(startWithNechtoFile),
    panika: new Audio(panikaFile),
    drawCard: new Audio(grabCardFile),
    swapSeats: new Audio(swapSeatsFile),
    click: new Audio(clickFile),
    timerEnd: new Audio(timerEndFile),
    nechtoWin: new Audio(nechtoWinFile),
    nechto: new Audio(nechtoFile),
    zarajenie: new Audio(zarajenieFile),
    karantin: new Audio(karantinFile),
    zakolchennayDver: new Audio(zakolchennayDverFile),
    topor: new Audio(toporFile),
    ognemet: new Audio(ognemetFile),
    nikakogoShahlika: new Audio(nikakogoShahlikaFile),
    analiz: new Audio(analizFile),
    mimo: new Audio(mimoFile),
    podozrenie: new Audio(podozrenieFile),
    soblazn: new Audio(soblaznFile),
    strah: new Audio(strahFile),
    uporstvo: new Audio(uporstvoFile),
    viski: new Audio(viskiFile),
    glyadiPoStoronam: new Audio(glyadiPoStoronamFile),
    mneIZdesNePloha: new Audio(mneIZdesNePlohaFile),
    lovecraft: new Audio(lovecraftFile),
    necronomicon: new Audio(necronomiconFile),
    dynamite: new Audio(dynamiteFile),
}

type SoundName = keyof typeof sounds

sounds.startGame.volume = 0.3
sounds.startGameWithNechto.volume = 0.3
sounds.startRound.volume = 0.3
sounds.panika.volume = 0.3

// Эти звуки играются тише остальных.
const quietSounds = new Set<SoundName>([
    'mneIZdesNePloha',
    'glyadiPoStoronam',
    'viski',
    'uporstvo',
    'strah',
    'soblazn',
    'podozrenie',
    'nikakogoShahlika',
    'mimo',
    'analiz',
    'topor',
    'lovecraft',
    'necronomicon',
    'dynamite',
])

function playSound(name: SoundName) {
    if (soundOff.value) return
    if (quietSounds.has(name)) {
        sounds[name].volume = 0.5
    }
    // Браузер не даёт звук до первого клика игрока: его отказ ошибкой не считается.
    Promise.resolve(sounds[name].play()).catch(() => {})
}

// Остановить всё, что играет сейчас, и смотать на начало: после включения звука играющее пойдёт сначала,
// а не с того места, где его выключили.
export function stopAllSounds() {
    for (const sound of Object.values(sounds)) {
        sound.pause()
        sound.currentTime = 0
    }
}

// Роли приходят только личным сообщением, и в нём они сходятся с рассадкой. В общем сообщении место игрока уже новое,
// а роли ещё прежние: после пересадки выходило, что роль сменилась, — свой звук слышал и Нечто, пересаженный на другое
// место, и переехавший на прежнее место Нечто или заражённого. Поэтому роль сравнивается только по личным сообщениям:
// новое — с прошедшим личным. lastPersonal — последнее пришедшее личное состояние; null, пока после загрузки страницы
// не пришло ни одного.
let lastPersonal: NechtoState | null = null

// Звуки на то, что изменилось в партии: before — прежнее состояние, after — новое.
// personal — after пришло личным сообщением: звуки роли играются только по нему.
export function playStateSounds(before: NechtoState, after: NechtoState, personal: boolean) {
    if (!before.inited) {
        // Состояние, с которого страница начала: нынешняя роль из него станет прежней для следующих сообщений.
        if (personal) lastPersonal = after
        return
    }

    // Сервер считает сигналы конца таймера — время шага дошло до последней четверти: на росте счётчика звучит сигнал.
    // Счётчик уходит всем игрокам, а слышит его только тот, кого партия ждёт на этом шаге.
    if ((after.timerEnds ?? 0) > (before.timerEnds ?? 0) && isAwaited(after, after.userSlot)) {
        playSound('timerEnd')
    }

    const lastLog = after.gameLog[after.gameLog.length - 1]
    const lastCard = lastLog?.card?.id

    if (before.currentPlayer !== before.userSlot && after.currentPlayer === after.userSlot && !after.spectators.includes(after.userId)) {
        playSound('startRound')
    }

    if (before.phase === 0 && after.phase === 1) {
        playSound(after.startWithNechto ? 'startGameWithNechto' : 'startGame')
    }

    if (!before.currentPanika && after.currentPanika) {
        playSound('panika')
    }

    if (before.phase === 1 && after.phase === 2 && after.currentPlayer === after.userSlot) {
        playSound('drawCard')
    }

    if (before.phase === 2 && before.playerSlots.join('') !== after.playerSlots.join('')) {
        playSound('swapSeats')
    }

    if (before.gameLog.length !== after.gameLog.length) {
        playSound('click')
        if (lastCard === 'topor') {
            playSound('topor')
        }
    }

    // Цель последней записи журнала выбывает: слот сравнивается как число, а не как строка,
    // иначе на 11–12 игроках слоты 1 и 12 неразличимы.
    const killed = lastLog?.actors?.[1]
    const killedSlot = killed === undefined ? -1 : after.playerSlots.indexOf(killed)
    if (after.gameLog.length > 2) {
        if (after.umerSlots?.includes(killedSlot) && !before.umerSlots?.includes(killedSlot) && before.umerSlots?.length !== after.umerSlots?.length) {
            if (after.action === 'ognemet') {
                playSound('ognemet')
            } else if (after.action === 'necronomicon') {
                playSound('necronomicon')
            } else if (after.action === 'dynamite') {
                playSound('dynamite')
            }
        }

        if (lastCard === 'glyadiPoStoronam' && before.invertDirection !== after.invertDirection) {
            playSound('glyadiPoStoronam')
        }

        if (lastCard === 'viski' && after.showAllHand?.length !== before.showAllHand?.length && after.showAllHand !== null) {
            playSound('viski')
        }

        if (lastCard === 'uporstvo' && before.gameLog[before.gameLog.length - 1]?.card?.id !== 'uporstvo') {
            playSound('uporstvo')
        }

        if (lastCard === 'mneIZdesNePloha' && before.phase === 2 && after.phase === 3) {
            playSound('mneIZdesNePloha')
        }

        if (lastCard === 'strah' && after.action === 'strah') {
            playSound('strah')
        }

        if (lastCard === 'podozrenie' && after.action === 'podozrenie') {
            playSound('podozrenie')
        }

        if (lastCard === 'analiz' && after.action === 'analiz') {
            playSound('analiz')
        }

        if (lastCard === 'lovecraft' && after.action === 'lovecraft') {
            playSound('lovecraft')
        }
    }

    if (Object.values(before.readyPlayers).filter((it) => it === true).length !== Object.values(after.readyPlayers).filter((it) => it === true).length) {
        playSound('click')
    }

    if (!soundOff.value) {
        // Карантин звучит, когда его поставили, и на каждый шаг отсчёта — до последнего.
        // Карантин стоит у игрока и при пересадке едет вместе с ним: сравнивается по игрокам, а не по местам.
        const seated = new Set([...before.playerSlots, ...after.playerSlots])
        for (const player of seated) {
            if (player === null) continue
            const wasSlot = before.playerSlots.indexOf(player)
            const nowSlot = after.playerSlots.indexOf(player)
            // игрока не было или не стало — сравнивать не с чем
            if (wasSlot === -1 || nowSlot === -1) continue
            const now = after.karantin?.[nowSlot] ?? 0
            const was = before.karantin?.[wasSlot] ?? 0
            if ((now === 2 && was !== 2) || now === was - 1) {
                playSound('karantin')
            }
        }
        for (const [slot, door] of Object.entries(after.dveriClient)) {
            if (door?.next && !before.dveriClient?.[Number(slot)]?.next) {
                playSound('zakolchennayDver')
            }
        }
    }

    if (after.phase === 0 && after.gameLog.length > 7 && after.winner === 'nechto and team' && after.phase !== before.phase) {
        playSound('nechtoWin')
    }

    if (personal) {
        // Первое личное состояние после загрузки страницы приносит нынешнюю роль — прежней не было, и смена не звучит.
        // Иначе Нечто и заражённый слышали свой звук после каждой перезагрузки страницы, а в лобби после партии —
        // и заражённый, открывший страницу.
        if (lastPersonal) {
            const was = lastPersonal
            if (after.nechto === after.userSlot && was.nechto !== was.userSlot && (before.phase === 1 || before.phase === 2 || before.phase === 3)) {
                playSound('nechto')
            }

            if (!was.zarajennie?.includes(was.userSlot!) && after.zarajennie?.includes(after.userSlot!)) {
                playSound('zarajenie')
            }
        }

        lastPersonal = after
    }
}
