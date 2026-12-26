<template>
    <div class="avatar-holder">
        <div class="avatar-frame">
            <div v-if="state.karantin[slot]" class="quarantine">
                <div class="quarantine-count">
                    {{ state.karantin[slot] }}
                </div>
            </div>
            <div
                v-if="
                    state.timed && !state.paused
                        ? (state.currentPanika !== null && state.currentPanika.id === 'tsepnayaReaksia' && !state.readyPlayers[slot] && !state.umerSlots?.includes(slot)) ||
                          (state.currentPanika == null && state.waitMoveSlot === slot) ||
                          (state.currentPanika !== null && state.currentPanika.id !== 'tsepnayaReaksia' && state.waitMoveSlot === slot)
                        : (state.action === 'strah' && state.waitMoveSlot === slot) ||
                          (state.action === 'viski' && state.waitMoveSlot === slot) ||
                          (state.currentPanika?.id === 'uups' && state.showAllHand !== null && state.waitMoveSlot === slot) ||
                          (state.currentPanika?.id === 'vremyaPriznaniy' && state.showAllHand !== null && state.waitMoveSlot === slot)
                "
                class="timer"
                :style="{ 'background-position': `${timerWidth}px ${FRAME_WIDTH}px` }">
                <div class="timer-wrapper">
                    <i class="material-icons">person</i>
                </div>
            </div>
            <img :src="avatarUrl(state.playerSlots[slot]!)" class="image" />
            <img v-if="state.nechto === slot" :src="'/nechto/img/nechto.png'" class="status-mark" />
            <img v-if="state.zarajennie?.includes(slot)" :src="'/nechto/img/infected.png'" class="status-mark" />
            <!-- Умерший заражённым: Нечто знает, кем был выбывший, всю партию, — на его месте одна метка, «мёртвый заражённый». -->
            <img v-if="state.umerSlots?.includes(slot) && state.phase !== 0 && !state.umerZarajennim?.includes(slot)" :src="'/nechto/img/dead.png'" class="status-mark" />
            <!-- Значок человека: в партии — только на своём месте, по личной отметке; в лобби — итог партии. -->
            <img v-if="state.chelovek === slot || (state.phase === 0 && state.survivors?.includes(slot))" :src="'/nechto/img/survivor.png'" class="status-mark" />
            <img v-if="state.umerZarajennim?.includes(slot)" :src="'/nechto/img/deadInfected.png'" class="status-mark" />
            <img v-if="state.umerChelovekom?.includes(slot) && state.phase === 0" :src="'/nechto/img/dead.png'" class="status-mark" />
            <!-- Нажал «ок» на показ руки всем («Виски», «Уупс»): галочка держится, пока показ открыт. -->
            <svg v-if="state.showAllHand?.length !== undefined && state.readyPlayers[slot]" class="seen-mark" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="11" />
                <path d="M10 15.2 6.8 12 5.4 13.4 10 18 18 10 16.6 8.6Z" />
            </svg>
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { computed, ref, watch } from 'vue'
    import { avatarUrl, Slot, useNechtoState } from '../service'

    const state = useNechtoState()
    const UPDATE_INTERVAL = 50
    const FRAME_WIDTH = 124
    const TOTAL_FRAMES = 7

    defineProps<{
        slot: Slot
    }>()

    const timePassed = ref(0)

    const timerWidth = computed(() => {
        const time = state.value.time - timePassed.value
        const tile = Math.round((FRAME_WIDTH * TOTAL_FRAMES * time) / state.value.fullTimer) * FRAME_WIDTH
        return tile >= 0 ? tile : 0
    })
    let interval: number

    watch(state, () => {
        window.clearInterval(interval)
        timePassed.value = 0
        if (state.value.time) {
            interval = window.setInterval(() => {
                timePassed.value += UPDATE_INTERVAL
            }, UPDATE_INTERVAL)
        }
    })
</script>

<style scoped>
    .avatar-holder {
        display: flex;
        justify-content: center;
        align-items: center;
    }

    .image {
        height: 100%;
        object-fit: fill;
        width: 100%;
    }

    .status-mark {
        height: 100%;
        object-fit: fill;
        width: 100%;
        position: absolute;
        transition: opacity 0.5s ease;
    }

    .avatar-frame:hover .status-mark {
        opacity: 0;
        pointer-events: none;
    }

    /* Галочка «нажал ок»: круг цвета включённой кнопки с тёмной галочкой. Размер — доля рамки, поэтому на узком
       экране она уменьшается вместе с аватаром. Лежит поверх значков ролей и рамки таймера. */
    .seen-mark {
        position: absolute;
        right: 5%;
        bottom: 5%;
        width: 30%;
        height: 30%;
        z-index: 2;
        pointer-events: none;
        filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.8));
    }

    .seen-mark circle {
        fill: var(--primary-color);
        stroke: var(--primary-color-text);
        stroke-width: 1;
    }

    .seen-mark path {
        fill: var(--primary-color-text);
    }

    .quarantine {
        background-image: url(./img/quarantine.png);
        position: absolute;
        height: 100%;
        width: 100%;
        background-size: contain;
        z-index: 1;
        pointer-events: none;
    }

    .avatar-frame {
        width: 124px;
        height: 124px;
        border-radius: 27px;
        z-index: 0;
        position: relative;
        overflow: hidden;
        padding-left: 0px;
        padding-right: 0px;
        display: flex;
        justify-content: center;
        align-items: center;
        margin-top: 5px;
    }

    .quarantine-count {
        position: absolute;
        background-color: #6c6c6c;
        color: white;
        left: 68px;
        bottom: 4px;
        padding: 4px 10px;
        border-radius: 20px;
        font-size: 20;
        border: 2px solid white;
        cursor: pointer;
    }

    .timer {
        position: absolute;
        height: 100%;
        background-image: url(./img/timerAvatar.png);
        width: 100%;
    }

    .timer-wrapper {
        position: relative;
        display: inline-block;
        z-index: 1;
    }

    @media screen and (max-width: 1200) {
        .avatar-frame {
            height: 114px;
            width: 114px;
        }
    }

    @media screen and (max-width: 1115px) {
        .avatar-frame {
            width: 90px;
            height: 90px;
        }
    }

    @media screen and (max-width: 900px) {
        .avatar-frame {
            height: 56px;
            width: 60px;
            border-radius: 17px;
            margin-top: 2px;
        }
    }

    @media screen and (max-width: 800px) {
        .avatar-frame {
            height: 45px;
            width: 45px;
            border-radius: 10px;
        }
    }
</style>
