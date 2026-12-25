<template>
    <div
        class="chel"
        :class="{
            'selected': service.selectedTarget.value === slot && state.phase === 2,
            'sosed': state.cards && state.phase === 2 && state.action === null
                ? state.cards![service.selectedCard.value!]?.target === 'sosed' && state.normSosed.includes(slot)
                : false,
            'any': state.cards && state.phase === 2 && state.action === null && state.currentPanika?.id !== 'tsepnayaReaksia'
                ? state.cards![service.selectedCard.value!]?.target === 'any'
                && state.normPlayer.includes(slot) : false,
            'selfOrSosed': state.cards && state.phase === 2 && state.action === null && state.currentPanika?.id !== 'tsepnayaReaksia'
                ? state.cards![service.selectedCard.value!]?.target === 'selfOrSosed'
                && (state.normSosed.includes(slot) || slot === state.userSlot)
                : false,
            'thirdplayer': state.currentPanika?.id !== 'tsepnayaReaksia' && state.action === null &&
                state.currentPanika?.id === 'razDva' && state.currentPlayer === state.userSlot && state.phase === 2
                ? state.normThirdPlayers.includes(slot) : false,
        }"
        :data-slot-color="colorSlot"
        :style="{ '--slot-color': `var(--slot-color-${colorSlot})` }"
        @click="slotClick(slot)">
        <div v-if="state.currentPlayer === slot" class="backgroundJ" />
        <div class="roditel">
            <div v-if="state.playerSlots[slot] === null && !state.teamsLocked" class="mini-roditel" @click="service.playersJoin(slot)">
                {{ getButtonLabel('sitDown') }}
            </div>
            <div v-else>
                <div
                    class="suka"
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
                    <div class="host-cntrols">
                        <span v-if="state.hostId === state.userId && state.playerSlots[slot] !== null" @click="service.removePlayer(state.playerSlots[slot])">
                            <i class="material-icons host-button settings-button" :title="getButtonLabel('removePlayer')">delete_forever</i>
                        </span>
                        <span
                            v-if="state.hostId === state.userId && slot !== state.userSlot && state.playerSlots[slot] !== null"
                            @click="service.giveHost(state.playerSlots[slot]!)">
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
        <div v-if="state.dveriClient[slot]?.next" :class="position" class="dver svoya" />
        <div v-if="state.dveriClient[slot]?.prev" :class="position" class="dver chujaya" />
    </div>
</template>

<script lang="ts" setup>
    import { computed } from 'vue'
    import { getButtonLabel } from '../log'
    import { playerName, playerNameAt, Slot, useNechtoService, useNechtoState } from '../service'
    import PlayerAvatar from './PlayerAvatar.vue'

    const service = useNechtoService()
    const state = useNechtoState()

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

    // Цвет места — по месту, где сидящий начал партию: после пересадки цвет уезжает вместе с игроком.
    const colorSlot = computed(() => state.value.startSlotColor[state.value.playerSlots[props.slot] ?? ''] ?? props.slot)
</script>

<style scoped>
    .offline {
        text-decoration-color: #333;
        text-decoration-thickness: 2px;
    }

    .dver {
        position: absolute;
        height: 61px;
        width: 50px;
        background-image: url(./img/door.png);
        background-size: contain;
        background-repeat: no-repeat;
        z-index: 2;
    }

    .dver.top,
    .dver.bottom {
        top: 40px;
    }

    .dver.top.svoya,
    .dver.bottom.chujaya,
    .dver.left {
        right: -30px;
    }

    .dver.top.chujaya,
    .dver.bottom.svoya,
    .dver.right {
        left: -20px;
    }

    .dver.right.chujaya,
    .dver.left.svoya {
        top: 20px;
    }

    .dver.right.svoya,
    .dver.left.chujaya {
        bottom: -20px;
    }

    .chel:first-child .dver.top.chujaya,
    .chel:last-child .dver.top.svoya {
        bottom: -20px;
        top: initial;
    }

    .chel:first-child .dver.bottom.svoya,
    .chel:last-child .dver.bottom.chujaya {
        top: 20px;
        bottom: initial;
    }

    .sosed,
    .any,
    .thirdplayer,
    .selfOrSosed {
        box-shadow: 1px 1px 9px 0px white;
    }

    .mini-roditel {
        text-decoration: underline;
        cursor: pointer;
    }

    .suka {
        top: 4px;
        position: relative;
        display: inline-block;
        white-space: nowrap;
        font-family: 'Montserrat Bold';
        pointer-events: none;
    }

    .suka .text {
        max-width: 100px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        vertical-align: middle;
        display: inline-block;
        transition: opacity 0.3s ease;
        opacity: 1;
    }

    .host-cntrols {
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

    .suka.can-hide:hover .text,
    .suka[data-host='true']:hover .text {
        opacity: 0;
    }

    .suka:hover .host-cntrols {
        opacity: 1;
    }

    .host-cntrols span,
    .host-cntrols i {
        background: none;
        outline: none;
    }

    .chel {
        border-radius: 36px;
        position: relative;
        overflow: visible;
        width: 136px;
        height: 157px;
        background: linear-gradient(180deg, var(--slot-color) 0%, transparent 100%);
    }

    .backgroundJ {
        width: 90%;
        position: absolute;
        height: 90%;
        pointer-events: none;
    }

    @media screen and (max-width: 1200) {
        .chel {
            width: 130px;
            height: 148px;
            max-width: 100px;
        }

        .suka {
            font-size: 16px;
        }
    }

    @media screen and (max-width: 1115px) {
        .chel {
            width: 100px;
            height: 122px;
        }

        .suka {
            font-size: 16px;
            max-width: 100px;
        }

        .roditel {
            margin-top: 4px;
        }
    }

    @media screen and (max-width: 900px) {
        .chel {
            width: 66px;
            height: 69px;
            border-radius: 19px;
        }

        .suka {
            font-size: 10px;
            max-width: 66px;
        }
    }

    @media screen and (max-width: 800px) {
        .chel {
            width: 50px;
            height: 69px;
            border-radius: 15px;
        }

        .suka {
            font-size: 10px;
            max-width: 50px;
        }
    }

    .chel.selected {
        box-shadow: 1px 1px 6px 4px var(--slot-color);
    }

    /* Ореол выбранного места с цветом 2 не свой, а цвет 1: так нарисовано изначально. */
    .chel[data-slot-color='2'].selected {
        box-shadow: 1px 1px 6px 4px var(--slot-color-1);
    }
</style>
