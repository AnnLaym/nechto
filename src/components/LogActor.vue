<template>
    <span v-if="user" class="actor" :style="slot >= 0 ? { color: `var(--slot-color-${slot})` } : undefined">{{ playerName(user) }}</span>
</template>

<script lang="ts" setup>
    import { computed } from 'vue'
    import { playerName, playerColorSlot, User } from '../service'

    const props = defineProps<{
        user?: User
    }>()
    // Цвет имени — цвет игрока, как у его плашки за столом (playerColorSlot): после пересадки и после того, как игрок
    // встал из-за стола, имя остаётся своего цвета. Пока партия не началась, имя берёт цвет места, где сидит сейчас.
    const slot = computed(() => playerColorSlot(props.user ?? ''))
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
