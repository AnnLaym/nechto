<template>
    <InfectionNotice />
    <div class="ruka">
        <template v-for="(card, index) in state.cards" :key="index">
            <div v-if="!state.umerSlots?.includes(state.userSlot!)" @click="cardClick(index)">
                <Card
                    :card="card"
                    :selected="service.selectedCard.value === index || service.extraSelection.value.includes(index) || service.receivedCard.value === index" />
            </div>
        </template>
    </div>
</template>

<script lang="ts" setup>
    import { useNechtoService, useNechtoState } from '../service'
    import Card from './Card.vue'
    import InfectionNotice from './InfectionNotice.vue'

    const service = useNechtoService()
    const state = useNechtoState()

    function cardClick(index: number) {
        // Клик по подсвеченной полученной карте только гасит подсветку — в любой момент и без команды серверу.
        // Выбрать эту карту можно следующим кликом, как любую другую.
        if (service.receivedCard.value === index) {
            service.dismissReceivedCard()
            return
        }
        if (
            ((state.value.phase === 2 ||
                (state.value.phase === 3 && state.value.userSlot === state.value.currentPlayer && !state.value.isObmenReady) ||
                (state.value.phase === 3 && state.value.userSlot === state.value.target && state.value.isObmenReady)) &&
                (state.value.userSlot === state.value.currentPlayer || state.value.userSlot === state.value.target || state.value.userSlot === state.value.vremyaPriznaniySlot)) ||
            (state.value.phase === 2 && !state.value.readyPlayers[state.value.userSlot!] && state.value.currentPanika && state.value.currentPanika.id == 'tsepnayaReaksia')
        ) {
            const panic = state.value.currentPanika?.id
            if (panic === 'zabivchivost') {
                // «Забывчивость»: выбираются три карты руки.
                service.toggleForPanic(index, false)
            } else if (panic === 'vremyaPriznaniy' && state.value.userSlot === state.value.vremyaPriznaniySlot) {
                // «Время признаний»: тот, чей круг, показывает до четырёх карт.
                service.toggleForPanic(index, true)
            } else if (panic !== 'vremyaPriznaniy') {
                service.toggleCard(index)
            }
        }
    }
</script>

<style scoped>
    .ruka {
        display: flex;
        padding: 19px;
        align-items: center;
        justify-content: center;
        height: 100px;
        gap: 0;
        position: fixed;
        bottom: 0;
        width: 100%;
        left: 0;
        margin-bottom: 40px;
        z-index: 120;
        pointer-events: none;
    }

    @media screen and (max-width: 600px) {
        .ruka {
        }
    }

    @media screen and (max-width: 900px) {
        .ruka {
            position: relative;
            margin-bottom: 0;
            height: auto;
        }
    }
</style>
