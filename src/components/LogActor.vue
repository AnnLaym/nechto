<template>
    <span v-if="user" class="actor" :style="{ color: SLOT_COLORS[slot] }">{{ playerName(user) }}</span>
</template>

<script lang="ts" setup>
    import { computed } from 'vue'
    import { playerName, useNechtoState, User } from '../service'

    // Цвет места за столом: тот же, что у плашки игрока.
    const SLOT_COLORS = ['#B24A7C', '#A32A2A', '#653E29', '#C38144', '#BDB35B', '#6BB95E', '#29572B', '#227A80', '#898989', '#318FC5', '#2C3E7C', '#543B89']

    const props = defineProps<{
        user?: User
    }>()
    const state = useNechtoState()
    const slot = computed(() => state.value.playerSlots.indexOf(props.user ?? ''))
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
