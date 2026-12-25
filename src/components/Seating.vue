<template>
    <div class="seating">
        <div class="row-top" :class="{ full: activeSlots.top.length > 3 }">
            <PlayerSeat v-for="slot in activeSlots.top" :key="slot" :slot="slot" position="top" />
        </div>
        <div class="middle-row">
            <div v-for="slot in activeSlots.left" :key="slot" class="side-column">
                <PlayerSeat :slot="slot" position="left" />
            </div>
            <Table class="table-space" />
            <div v-for="slot in activeSlots.right" :key="slot" class="side-column">
                <PlayerSeat :slot="slot" position="right" />
            </div>
        </div>
        <div class="row-bottom" :class="{ full: activeSlots.bottom.length > 3 }">
            <PlayerSeat v-for="slot in activeSlots.bottom" :key="slot" :slot="slot" position="bottom" />
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { computed } from 'vue'
    import { useNechtoState } from '../service'
    import PlayerSeat from './PlayerSeat.vue'
    import Table from './Table.vue'

    const state = useNechtoState()

    const activeSlots = computed(() => {
        let slots
        const allPlayerSlots = [
            ...new Set(
                [
                    ...(state.value.survivors || []),
                    ...(state.value.umerChelovekom || []),
                    ...(state.value.zarajennie || []),
                    ...(state.value.umerZarajennim || []),
                    ...(state.value.nechto != null ? [state.value.nechto] : []),
                ].map(Number),
            ),
        ].sort((a, b) => a - b)

        if (state.value.teamsLocked) {
            if (allPlayerSlots.length) {
                slots = allPlayerSlots
            } else {
                slots = state.value.playerSlots.map((_, i) => i).filter((i) => state.value.playerSlots[i] !== null)
            }
        } else {
            slots = state.value.playerSlots.map((_, i) => i)
        }
        if (slots.length === 4) {
            return {
                top: slots.splice(0, 2),
                right: slots.splice(0, 1),
                bottom: [],
                left: slots.splice(0, 1),
            }
        } else if (slots.length === 5) {
            return {
                top: slots.splice(0, 2),
                right: slots.splice(0, 1),
                bottom: slots.splice(0, 1),
                left: slots.splice(0, 1),
            }
        } else if (slots.length === 6) {
            return {
                top: slots.splice(0, 2),
                right: slots.splice(0, 1),
                bottom: slots.splice(0, 2).reverse(),
                left: slots.splice(0, 1),
            }
        } else if (slots.length === 7) {
            return {
                top: slots.splice(0, 3),
                right: slots.splice(0, 1),
                bottom: slots.splice(0, 2).reverse(),
                left: slots.splice(0, 1),
            }
        } else if (slots.length === 8) {
            return {
                top: slots.splice(0, 3),
                right: slots.splice(0, 1),
                bottom: slots.splice(0, 3).reverse(),
                left: slots.splice(0, 1),
            }
        } else if (slots.length === 9) {
            return {
                top: slots.splice(0, 4),
                right: slots.splice(0, 1),
                bottom: slots.splice(0, 3).reverse(),
                left: slots.splice(0, 1),
            }
        } else if (slots.length === 10) {
            return {
                top: slots.splice(0, 4),
                right: slots.splice(0, 1),
                bottom: slots.splice(0, 4).reverse(),
                left: slots.splice(0, 1),
            }
        } else if (slots.length === 11) {
            return {
                top: slots.splice(0, 5),
                right: slots.splice(0, 1),
                bottom: slots.splice(0, 4).reverse(),
                left: slots.splice(0, 1),
            }
        } else {
            return {
                top: slots.splice(0, 5),
                right: slots.splice(0, 1),
                bottom: slots.splice(0, 5).reverse(),
                left: slots.splice(0, 1),
            }
        }
    })
</script>

<style scoped>
    .side-column {
        display: flex;
        flex-flow: column;
        justify-content: center;
    }

    .row-top,
    .row-bottom {
        display: flex;
        justify-content: space-around;
        width: 70%;
        margin: auto;
    }

    .middle-row {
        display: flex;
    }

    .full {
        width: 85%;
        justify-content: space-between;
    }

    .row-top.full > div:first-child,
    .row-top.full > div:last-child {
        position: relative;
        top: 50px;
    }

    .row-bottom.full > div:first-child,
    .row-bottom.full > div:last-child {
        position: relative;
        bottom: 50px;
    }

    .table-space {
        margin: 20px 40px;
    }

    .seating {
        z-index: 100;
        user-select: none;
    }

    @media screen and (max-width: 1200px) {
        .table-space {
            margin: 10px 20px;
        }
    }

    @media screen and (max-width: 600px) {
        .table-space {
            margin: 4px 8px;
        }
    }
</style>
