<template>
    <div v-if="state.inited" class="game-screen">
        <ScreenFrame />
        <BetaBanner />
        <Spectators />
        <Seating />
        <SidePanel />
        <Hand />
        <HostMenu :buttons="buttons" />
        <div v-if="showTimerPopup" class="timer-popup">
            <div class="timer-inputs">
                <i class="material-icons timer-icon" :title="getButtonLabel('timerToDraw')">timer</i>
                <!-- Поля показывают таймеры прямо из состояния комнаты: окно открывается уже с текущими значениями. -->
                <input :value="state.smallTimer" type="number" :min="TIMER_LIMITS.small.min" :max="TIMER_LIMITS.small.max" :title="getButtonLabel('timerToDraw')" @input="onTimerChange('small', $event)" />
                <i class="material-icons timer-icon" :title="getButtonLabel('timerToPlay')">hourglass_full</i>
                <input :value="state.bigTimer" type="number" :min="TIMER_LIMITS.big.min" :max="TIMER_LIMITS.big.max" :title="getButtonLabel('timerToPlay')" @input="onTimerChange('big', $event)" />
            </div>
        </div>
        <div v-if="promoMenu" class="promo-popup" @mouseleave="previewedPromo = null">
            <!-- Предпросмотр промокарты, на которой стоит курсор: картинка, название, описание и с какого числа игроков она входит в колоду. -->
            <div v-if="previewedPromo" class="promo-preview">
                <Card :card="{ type: 'card', id: previewedPromo.id }" preview />
                <div class="promo-preview-note">{{ getActionLog('players', previewedPromo.fromPlayers) }}</div>
            </div>
            <div class="promo-list">
                <button
                    v-for="card in PROMO_CARDS"
                    :key="card.id"
                    class="card-btn"
                    :class="{ active: state.promo[card.id] }"
                    @mouseenter="previewedPromo = card"
                    @click="togglePromoCard(card.id)">
                    {{ getCardName(card.id) }}
                </button>
            </div>
        </div>
    </div>
</template>
<script setup lang="ts">
    import { computed, ref, watch } from 'vue'
    import BetaBanner from '../components/BetaBanner.vue'
    import Card from '../components/Card.vue'
    import Hand from '../components/Hand.vue'
    import ScreenFrame from '../components/ScreenFrame.vue'
    import Seating from '../components/Seating.vue'
    import SidePanel from '../components/SidePanel.vue'
    import Spectators from '../components/Spectators.vue'
    import HostMenu from '../components/common/HostMenu.vue'
    import { HostMenuButton } from '../components/common/host-menu'
    import { getActionLog, getButtonLabel, getCardName } from '../log'
    import { toggleSound, soundOff, cycleLanguage, useNechtoService, useNechtoState } from '../service'

    const state = useNechtoState()
    const service = useNechtoService()

    const showTimerPopup = ref(false)
    const promoMenu = ref(false)

    // Кнопка меню: закрывает всплывающие окна и выполняет действие.
    const run = (action: () => void) => () => {
        closePopups()
        action()
    }
    // Кнопка, которая открывает всплывающее окно: остальные закрывает, своё переключает.
    const togglePopup = (name: 'timer' | 'promo') => () => {
        closePopups(name)
        if (name === 'timer') {
            showTimerPopup.value = !showTimerPopup.value
        } else {
            promoMenu.value = !promoMenu.value
        }
    }

    // Смерть с трёх «Заражений»: режим меняет хост между партиями, остальные только видят его.
    function toggleDeathFromThree() {
        if (state.value.phase === 0 && state.value.hostId === state.value.userId) {
            service.toggleDeathFromThree()
        }
    }

    // Подсказка каждой кнопки говорит, что делает нажатие; у правил партии («старт с Нечто», режим смерти) — их текущее состояние.
    const buttons = computed<HostMenuButton[]>(() => [
        { icon: 'store', title: getButtonLabel('roomSettings'), onClick: run(() => service.setRoomMode()) },
        { icon: 'language', title: getButtonLabel('switchLanguage'), onClick: run(cycleLanguage) },
        {
            icon: state.value.teamsLocked ? 'lock_outline' : 'lock_open',
            title: getButtonLabel(state.value.teamsLocked ? 'unlockSeats' : 'lockSeats'),
            onClick: run(() => service.toggleLock()),
        },
        { icon: 'play_arrow', title: getButtonLabel('startGame'), onClick: run(() => service.startGame()) },
        { icon: 'stop_circle', title: getButtonLabel('abortGame'), onClick: run(() => service.abortGame()) },
        {
            icon: state.value.startWithNechto ? '/nechto/icons/nechto_home.svg' : '/nechto/icons/nechto_home_off.svg',
            title: getButtonLabel(state.value.startWithNechto ? 'startWithNechtoOn' : 'startWithNechtoOff'),
            onClick: run(() => service.startWithNechto()),
        },
        {
            icon: state.value.deathFromThreeInfections ? '/nechto/icons/infection_death_3.svg' : '/nechto/icons/infection_death_4.svg',
            title: getButtonLabel(state.value.deathFromThreeInfections ? 'deathFromThree' : 'deathFromFour'),
            onClick: run(toggleDeathFromThree),
        },
        {
            icon: soundOff.value ? 'volume_off' : 'volume_up',
            title: getButtonLabel(soundOff.value ? 'unmuteSound' : 'muteSound'),
            onClick: run(toggleSound),
        },
        { icon: 'shuffle', title: getButtonLabel('shufflePlayers'), onClick: run(() => service.shufflePlayers()) },
        // Пока пауза стоит, кнопка показывает «продолжить» и остаётся подсвеченной: по таймерам игроков паузу не видно.
        {
            icon: state.value.paused ? 'play_circle_filled' : 'pause_circle_filled',
            title: getButtonLabel(state.value.paused ? 'resumeGame' : 'pauseGame'),
            active: state.value.paused,
            onClick: run(() => service.pauseGame()),
        },
        { icon: 'timer', title: getButtonLabel('turnTimers'), onClick: togglePopup('timer') },
        { icon: 'library_add', title: getButtonLabel('promoCards'), onClick: togglePopup('promo') },
    ])

    // Пределы те же, что на сервере: 5–69 секунд на взятие карты и 10–99 на остальное.
    const TIMER_LIMITS = {
        small: { min: 5, max: 69 },
        big: { min: 10, max: 99 },
    }

    // Изменение поля таймера: новое значение отправляет только хост.
    function onTimerChange(which: 'small' | 'big', event: Event) {
        const value = Number((event.target as HTMLInputElement)?.value)
        if (!value || state.value.userId !== state.value.hostId) return
        const { min, max } = TIMER_LIMITS[which]
        const timers = { small: state.value.smallTimer, big: state.value.bigTimer }
        timers[which] = Math.max(min, Math.min(value, max))
        service.setTimer(timers.small, timers.big)
    }

    // Промокарты и с какого числа игроков они входят в колоду — по возрастанию этого числа.
    const PROMO_CARDS = [
        { id: 'lovecraft', fromPlayers: 6 },
        { id: 'dynamite', fromPlayers: 8 },
        { id: 'necronomicon', fromPlayers: 10 },
    ] as const
    // Промокарта, на которой стоит курсор: для неё показывается предпросмотр.
    const previewedPromo = ref<(typeof PROMO_CARDS)[number] | null>(null)
    // Закрытое окно не помнит, на чём стоял курсор.
    watch(promoMenu, (open) => {
        if (!open) previewedPromo.value = null
    })

    function togglePromoCard(key: 'lovecraft' | 'necronomicon' | 'dynamite') {
        if (state.value.phase === 0 && state.value.hostId === state.value.userId) {
            state.value.promo[key] = !state.value.promo[key]
            service.setPromo(state.value.promo.lovecraft, state.value.promo.necronomicon, state.value.promo.dynamite)
        }
    }

    function closePopups(current?: 'timer' | 'promo') {
        if (current !== 'timer') showTimerPopup.value = false
        if (current !== 'promo') promoMenu.value = false
    }
</script>

<style scoped>
    .game-screen {
        display: flex;
        flex-flow: column;
        justify-content: space-between;
    }

    .timer-popup {
        background-color: #161816;
        position: fixed;
        bottom: 48px;
        right: 0;
        padding: 10px 12px;
        z-index: 290;
    }

    .timer-inputs {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .timer-icon {
        width: 24px;
        height: 24px;
    }

    .promo-popup {
        background-color: #161816;
        position: fixed;
        bottom: 48px;
        right: 0;
        padding: 10px;
        z-index: 290;
    }

    .promo-list {
        display: flex;
        gap: 8px;
    }

    /* Предпросмотр наведённой промокарты: над рядом кнопок, по центру окна. */
    .promo-preview {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        margin-bottom: 8px;
    }

    .promo-preview-note {
        font-size: 14px;
    }

    .card-btn {
        padding: 6px 10px;
        border-radius: 6px;
    }

    .card-btn.active {
        background-color: var(--primary-color);
        color: var(--primary-color-text);
    }

    .card-btn:focus {
        outline: none;
    }

    /* Узкий экран: экран занимает остаток окна и растёт, если содержимое не помещается, — не обрезает его. Над экраном стоят
       10 px поля страницы платформы и 32 px верхнего поля корня, под ним — 32 px нижнего поля корня. Для телефона поле
       под экраном уже — там действует отдельное правило ниже. */
    @media screen and (max-width: 900px) {
        .game-screen {
            min-height: calc(100vh - 74px);
        }

        /* Окна таймеров и промокарт — над меню: на узком экране меню стоит в общем потоке, и окно у нижнего края окна
           закрывало бы его кнопки. */
        .timer-popup,
        .promo-popup {
            bottom: 72px;
        }
    }

    /* Телефон: поле корня под экраном узкое, восемь пикселей вместо тридцати двух; над экраном — те же 10 px поля страницы
       платформы и 32 px поля корня. */
    @media screen and (max-width: 600px) {
        .game-screen {
            min-height: calc(100vh - 50px);
        }
    }
</style>
