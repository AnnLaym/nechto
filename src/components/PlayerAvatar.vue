<template>
    <div class="avatar-holder">
        <div class="avatar-frame">
            <div v-if="state.karantin[slot]" class="quarantine">
                <div class="quarantine-count">
                    {{ state.karantin[slot] }}
                </div>
            </div>
            <div v-if="timerOn" class="timer" :style="{ 'background-position': `${timerWidth}px ${FRAME_WIDTH}px` }">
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
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { computed, onUnmounted, ref, watch } from 'vue'
    import { avatarUrl, commonStates, isAwaited, isSharedShow, Slot, useNechtoState } from '../service'

    const state = useNechtoState()
    const UPDATE_INTERVAL = 50
    const FRAME_WIDTH = 124
    const TOTAL_FRAMES = 7

    const props = defineProps<{
        slot: Slot
    }>()

    // Рамка таймера горит там, где идёт время шага.
    // Пока партия идёт и не на паузе — на местах тех, кого партия ждёт: на «Цепной реакции» и показе всем
    // («Виски», «Уупс») это несколько игроков, на остальных шагах — один.
    // Когда таймер хода выключен или стоит пауза, время на просмотр всё равно нужно: «Страх» и «Время признаний»
    // идут на месте того, кто смотрит, показ всем — у остальных живых, кто ещё не нажал «ок».
    const timerOn = computed(() => {
        const value = state.value
        if (value.timed && !value.paused) return isAwaited(value, props.slot)
        const viewing = value.action === 'strah' || (value.currentPanika?.id === 'vremyaPriznaniy' && value.showAllHand !== null)
        return (viewing && value.waitMoveSlot === props.slot) || (isSharedShow(value) && isAwaited(value, props.slot))
    })

    const timePassed = ref(0)

    // Смещение спрайта идёт от целого круга (868 × 124) до последней красной искры (124), а смещение 0 — снова
    // целый круг. Поэтому рамка, у которой время вышло, остаётся на последней искре, пока не придёт следующий шаг.
    const timerWidth = computed(() => {
        const full = state.value.fullTimer
        if (!full) return 0
        const frames = Math.max(1, Math.round((FRAME_WIDTH * TOTAL_FRAMES * (state.value.time - timePassed.value)) / full))
        return frames * FRAME_WIDTH
    })
    let interval: number

    // Отсчёт начинается с новым общим состоянием — и сразу на месте, появившемся посреди шага: страницу открыли
    // или перезагрузили, мест за столом стало больше или меньше. Личное состояние время шага не несёт: на нём рамка
    // назад не отходит.
    watch(
        commonStates,
        () => {
            window.clearInterval(interval)
            timePassed.value = 0
            if (state.value.time) {
                interval = window.setInterval(() => {
                    timePassed.value += UPDATE_INTERVAL
                }, UPDATE_INTERVAL)
            }
        },
        { immediate: true },
    )

    onUnmounted(() => {
        window.clearInterval(interval)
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
