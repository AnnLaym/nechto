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
    // Цвет имени — цвет места, где игрок сидит сейчас, тот же, что у его плашки за столом: после пересадки имя
    // в журнале берёт цвет нового места. Кто встал из-за стола, остаётся без цвета.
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
