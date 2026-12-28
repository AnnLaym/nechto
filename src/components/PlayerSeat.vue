<template>
    <div
        class="seat"
        :class="{
            'selected': service.selectedTarget.value === slot && state.phase === 2,
            'neighbour': state.cards && state.phase === 2 && state.action === null
                ? state.cards![service.selectedCard.value!]?.target === 'sosed' && state.normSosed.includes(slot)
                : false,
            'any': state.cards && state.phase === 2 && state.action === null && state.currentPanika?.id !== 'tsepnayaReaksia'
                ? state.cards![service.selectedCard.value!]?.target === 'any'
                && state.normPlayer.includes(slot) : false,
            'self-or-neighbour': state.cards && state.phase === 2 && state.action === null && state.currentPanika?.id !== 'tsepnayaReaksia'
                ? state.cards![service.selectedCard.value!]?.target === 'selfOrSosed'
                && (state.normSosed.includes(slot) || slot === state.userSlot)
                : false,
            'third-player': state.currentPanika?.id !== 'tsepnayaReaksia' && state.action === null &&
                state.currentPanika?.id === 'razDva' && state.currentPlayer === state.userSlot && state.phase === 2
                ? state.normThirdPlayers.includes(slot) : false,
        }"
        :data-slot-color="colorSlot"
        :style="{ '--slot-color': `var(--slot-color-${colorSlot})` }"
        @click="slotClick(slot)">
        <div v-if="state.currentPlayer === slot" class="turn-marker" />
        <div class="label-holder">
            <div v-if="state.playerSlots[slot] === null && !state.teamsLocked" class="join-seat" @click="service.playersJoin(slot)">
                {{ getButtonLabel('sitDown') }}
            </div>
            <div v-else>
                <div
                    class="player-label"
                    :class="{ 'can-hide': state.hostId === state.userId || slot === state.userSlot }"
                    :data-host="state.playerSlots[slot] === state.hostId"
                    @click="slotClick(slot)">
                    <span class="text">
                        <span v-if="state.playerSlots[slot] !== null">
                            <span v-if="state.onlinePlayers.includes(state.playerSlots[slot]!)">
                                {{ playerNameAt(slot) }}
                            </span>
                            <span v-else>
                                <s class="offline">{{ playerNameAt(slot) }}</s>
                            </span>
                        </span>
                    </span>
                    <div class="seat-controls">
                        <span v-if="state.hostId === state.userId && state.playerSlots[slot] !== null" @click="service.removePlayer(state.playerSlots[slot])">
                            <i class="material-icons host-button settings-button" :title="getButtonLabel('removePlayer')">delete_forever</i>
                        </span>
                        <span
                            v-if="state.hostId === state.userId && slot !== state.userSlot && state.playerSlots[slot] !== null"
                            @click="confirmGiveHost(state.playerSlots[slot]!)">
                            <i class="material-icons host-button settings-button" :title="getButtonLabel('giveHost')">military_tech</i>
                        </span>
                        <span v-if="state.playerSlots[slot] === state.hostId">
                            <i class="material-icons host-button settings-button" :title="getButtonLabel('gameHost')">star</i>
                        </span>
                        <span v-if="slot === state.userSlot" @click="handleClickChangeName()">
                            <i class="material-icons settings-button" :title="getButtonLabel('changeName')">edit</i>
                        </span>
                    </div>
                </div>
            </div>
        </div>
        <PlayerAvatar :slot="slot" />
        <div v-if="state.dveriClient[slot]?.next" :class="position" class="door next" />
        <div v-if="state.dveriClient[slot]?.prev" :class="position" class="door prev" />
    </div>
</template>

<script lang="ts" setup>
    import { computed } from 'vue'
    import { getButtonLabel } from '../log'
    import { playerName, playerNameAt, Slot, slotColorAt, useNechtoService, useNechtoState, User } from '../service'
    import PlayerAvatar from './PlayerAvatar.vue'

    const service = useNechtoService()
    const state = useNechtoState()

    // Хоста легко передать не тому: значки мест появляются при наведении и стоят в ряд. Поэтому окно платформы
    // спрашивает хоста, и команда уходит только после согласия.
    function confirmGiveHost(target: User) {
        ;(window as any).popup.confirm(
            {
                content: getButtonLabel('giveHostConfirm')?.replace('{name}', asMarkupText(playerName(target))) ?? '',
                default_btns: { ok: getButtonLabel('giveHostOk'), cancel: getButtonLabel('cancel') },
            },
            (evt: any) => {
                if (evt.proceed) service.giveHost(target)
            },
        )
    }

    // Окно платформы принимает текст как разметку: символы разметки в нике заменяются, и ник остаётся текстом.
    function asMarkupText(text: string) {
        return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
    }

    function slotClick(index: number) {
        if (
            state.value.phase === 2 &&
            state.value.currentPlayer === state.value.userSlot &&
            (state.value.action == null ||
                state.value.currentPanika?.id === 'razDva' ||
                state.value.currentPanika?.id === 'ubiraysyaProch' ||
                state.value.currentPanika?.id === 'tolkoMejduNami' ||
                state.value.currentPanika?.id === 'davaiDrujit')
        ) {
            service.selectedTarget.value = service.selectedTarget.value !== index ? index : null
        }
    }

    function handleClickChangeName() {
        ;(window as any).popup.prompt(
            {
                content: getButtonLabel('newName'),
                value: playerName(state.value.userId),
            },
            (evt: any) => {
                if (evt.proceed && evt.input_value.trim()) {
                    service.changeName(evt.input_value.trim())
                    localStorage.userName = evt.input_value.trim()
                }
            },
        )
    }

    const props = defineProps<{
        slot: Slot
        position: 'left' | 'right' | 'top' | 'bottom'
    }>()

    // Цвет места — цвет сидящего на нём игрока: после пересадки стул остаётся его цвета. Пустое место в партии хранит
    // цвет игрока, который с него встал (slotColorAt).
    const colorSlot = computed(() => slotColorAt(props.slot))
</script>

<style scoped>
    .offline {
        text-decoration-color: #333;
        text-decoration-thickness: 2px;
    }

    .door {
        position: absolute;
        height: 61px;
        width: 50px;
        background-image: url(./img/door.png);
        background-size: contain;
        background-repeat: no-repeat;
        z-index: 2;
    }

    .door.top,
    .door.bottom {
        top: 40px;
    }

    .door.top.next,
    .door.bottom.prev,
    .door.left {
        right: -30px;
    }

    .door.top.prev,
    .door.bottom.next,
    .door.right {
        left: -20px;
    }

    .door.right.prev,
    .door.left.next {
        top: 20px;
    }

    .door.right.next,
    .door.left.prev {
        bottom: -20px;
    }

    .seat:first-child .door.top.prev,
    .seat:last-child .door.top.next {
        bottom: -20px;
        top: initial;
    }

    .seat:first-child .door.bottom.next,
    .seat:last-child .door.bottom.prev {
        top: 20px;
        bottom: initial;
    }

    .neighbour,
    .any,
    .third-player,
    .self-or-neighbour {
        box-shadow: 1px 1px 9px 0px white;
    }

    .join-seat {
        text-decoration: underline;
        cursor: pointer;
    }

    .player-label {
        top: 4px;
        position: relative;
        display: inline-block;
        white-space: nowrap;
        font-family: 'Montserrat Bold';
        pointer-events: none;
    }

    .player-label .text {
        max-width: 100px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        vertical-align: middle;
        display: inline-block;
        transition: opacity 0.3s ease;
        opacity: 1;
    }

    .seat-controls {
        position: absolute;
        top: 0;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        gap: 5px;
        opacity: 0;
        transition: opacity 0.3s ease;
        z-index: 10;
        pointer-events: auto;
    }

    .player-label.can-hide:hover .text,
    .player-label[data-host='true']:hover .text {
        opacity: 0;
    }

    .player-label:hover .seat-controls {
        opacity: 1;
    }

    .seat-controls span,
    .seat-controls i {
        background: none;
        outline: none;
    }

    .seat {
        border-radius: 36px;
        position: relative;
        overflow: visible;
        width: 136px;
        height: 157px;
        background: linear-gradient(180deg, var(--slot-color) 0%, transparent 100%);
    }

    .turn-marker {
        width: 90%;
        position: absolute;
        height: 90%;
        pointer-events: none;
    }

    @media screen and (max-width: 1200) {
        .seat {
            width: 130px;
            height: 148px;
            max-width: 100px;
        }

        .player-label {
            font-size: 16px;
        }
    }

    @media screen and (max-width: 1115px) {
        .seat {
            width: 100px;
            height: 122px;
        }

        .player-label {
            font-size: 16px;
            max-width: 100px;
        }

        .label-holder {
            margin-top: 4px;
        }
    }

    @media screen and (max-width: 900px) {
        .seat {
            width: 66px;
            height: 69px;
            border-radius: 19px;
        }

        .player-label {
            font-size: 10px;
            max-width: 66px;
        }
    }

    @media screen and (max-width: 800px) {
        .seat {
            width: 50px;
            height: 69px;
            border-radius: 15px;
        }

        .player-label {
            font-size: 10px;
            max-width: 50px;
        }
    }

    .seat.selected {
        box-shadow: 1px 1px 6px 4px var(--slot-color);
    }

    /* Ореол выбранного места с цветом 2 не свой, а цвет 1: так нарисовано изначально. */
    .seat[data-slot-color='2'].selected {
        box-shadow: 1px 1px 6px 4px var(--slot-color-1);
    }
</style>
