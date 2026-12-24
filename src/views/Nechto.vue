<template>
    <div v-if="state.inited" class="bigMain">
        <ScreenFrame />
        <BetaBanner />
        <Spectators />
        <Seating />
        <SidePanel />
        <Hand />
        <HostMenu :buttons="buttons" />
        <div v-if="showTimerPopup" class="timer-popup">
            <div class="timer-inputs">
                <i class="material-icons timer-icon">timer</i>
                <input :value="localSmallTimer" type="number" min="5" max="99" @input="onSmallTimerChange($event)" />
                <i class="material-icons timer-icon">hourglass_full</i>
                <input :value="localBigTimer" type="number" min="10" max="99" @input="onBigTimerChange($event)" />
            </div>
        </div>
        <div v-if="promoMenu" class="promo-popup">
            <div class="promo-list">
                <button class="card-btn" :class="{ active: promo.lovecraft }" :title="getActionLog('players', 6)" @click="togglePromoCard('lovecraft')">
                    {{ getCardName('lovecraft') }}
                </button>
                <button class="card-btn" :class="{ active: promo.necronomicon }" :title="getActionLog('players', 10)" @click="togglePromoCard('necronomicon')">
                    {{ getCardName('necronomicon') }}
                </button>
                <button class="card-btn" :class="{ active: promo.dynamite }" :title="getActionLog('players', 8)" @click="togglePromoCard('dynamite')">
                    {{ getCardName('dynamite') }}
                </button>
            </div>
        </div>
    </div>
</template>
<script setup lang="ts">
    import { computed, ref, watch } from 'vue'
    import BetaBanner from '../components/BetaBanner.vue'
    import Hand from '../components/Hand.vue'
    import ScreenFrame from '../components/ScreenFrame.vue'
    import Seating from '../components/Seating.vue'
    import SidePanel from '../components/SidePanel.vue'
    import Spectators from '../components/Spectators.vue'
    import HostMenu from '../components/common/HostMenu.vue'
    import { HostMenuButton } from '../components/common/host-menu'
    import { getActionLog, getCardName } from '../log'
    import { toggleSound, soundOff, cycleLanguage, useNechtoService, useNechtoState } from '../service'

    const state = useNechtoState()
    const service = useNechtoService()

    const showTimerPopup = ref(false)
    const localSmallTimer = ref(state.value.smallTimer)
    const localBigTimer = ref(state.value.bigTimer)
    watch(
        () => [state.value.smallTimer, state.value.bigTimer],
        ([s, b]) => {
            if (!showTimerPopup.value) return
            localSmallTimer.value = s
            localBigTimer.value = b
        },
    )

    const buttons = computed<HostMenuButton[]>(() => {
        return [
            {
                icon: 'store',
                onClick: () => {
                    closePopups()
                    service.setRoomMode()
                },
            },
            {
                icon: 'language',
                onClick: () => {
                    closePopups()
                    cycleLanguage()
                },
            },
            {
                icon: state.value.teamsLocked ? 'lock_outline' : 'lock_open',
                onClick: async () => {
                    closePopups()
                    service.toggleLock()
                },
            },
            {
                icon: 'play_arrow',
                onClick: () => {
                    closePopups()
                    service.startGame()
                },
            },
            {
                icon: 'stop_circle',
                onClick: () => {
                    closePopups()
                    service.abortGame()
                },
            },
            {
                icon: state.value.startWithNechto ? '/nechto/icons/nechto_home.svg' : '/nechto/icons/nechto_home_off.svg',
                onClick: () => {
                    closePopups()
                    service.startWithNechto()
                },
            },
            {
                icon: soundOff.value ? 'volume_off' : 'volume_up',
                onClick: () => {
                    closePopups()
                    toggleSound()
                },
            },
            {
                icon: 'shuffle',
                onClick: () => {
                    closePopups()
                    service.shufflePlayers()
                },
            },
            {
                icon: 'pause_circle_filled',
                onClick: () => {
                    closePopups()
                    service.pauseGame()
                },
            },
            {
                icon: 'timer',
                onClick: () => {
                    closePopups('timer')
                    showTimerPopup.value = !showTimerPopup.value
                },
            },
            {
                icon: 'library_add',
                onClick: () => {
                    closePopups('promo')
                    promoMenu.value = !promoMenu.value
                },
            },
        ]
    })

    function onSmallTimerChange(event: Event) {
        const val = Number((event.target as HTMLInputElement)?.value)
        if (!val) return
        if (state.value.userId === state.value.hostId) {
            const small = Math.max(5, Math.min(val, 69))
            service.setTimer(small, state.value.bigTimer)
        }
    }

    function onBigTimerChange(event: Event) {
        const val = Number((event.target as HTMLInputElement)?.value)
        if (!val) return
        if (state.value.userId === state.value.hostId) {
            const big = Math.max(10, Math.min(val, 99))
            service.setTimer(state.value.smallTimer, big)
        }
    }

    const promo = computed(() => state.value.promo)
    const promoMenu = ref(false)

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

<style>
    body.dark-theme {
        background-color: #161816 !important;
        color: var(--text-color);
        padding-top: 10px;
        place-items: start;
        background: url(../components/img/phone.png);
        background-size: contain;
        background-repeat: repeat;
    }

    .bigMain {
        display: flex;
        flex-flow: column;
        justify-content: space-between;
    }

    .timer-popup {
        background-color: #161816 !important;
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
        background-color: #161816 !important;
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

    @media screen and (max-width: 900px) {
        .bigMain {
            height: 100vh;
            overflow: hidden;
        }
    }
</style>
