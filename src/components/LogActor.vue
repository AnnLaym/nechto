<template>
    <span v-if="user" class="actor" :style="slot >= 0 ? { color: `var(--slot-color-${slot})` } : undefined">{{ playerName(user) }}</span>
</template>

<script lang="ts" setup>
    import { computed } from 'vue'
    import { playerName, useNechtoState, User } from '../service'

    const props = defineProps<{
        user?: User
    }>()
    const state = useNechtoState()
    // Цвет имени — цвет игрока: место, где он начал партию, как у его плашки за столом. После пересадки имя в журнале
    // остаётся своего цвета. Пока партия не началась и цвета игрока нет, имя берёт цвет места, где сидит сейчас.
    const slot = computed(() => state.value.startSlotColor[props.user ?? ''] ?? state.value.playerSlots.indexOf(props.user ?? ''))
</script>

<style scoped>
    .actor {
        text-overflow: ellipsis;
        max-width: 90px;
        overflow: hidden;
        max-height: 19px;
        display: inline-block;
        align-items: flex-start;
        white-space: nowrap;
    }
</style>
