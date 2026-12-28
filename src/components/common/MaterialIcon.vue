<template>
    <i class="material-icons icon" :class="{ button, active }">{{ icon }}</i>
</template>

<script setup lang="ts">
    defineProps<{
        icon: string
        button?: boolean
        // Включённое состояние кнопки.
        active?: boolean
    }>()
</script>

<style scoped>
    .icon {
        user-select: none;
    }

    .button {
        cursor: pointer;
    }

    /* Включённая кнопка выглядит как наведённая и остаётся такой, пока состояние включено. */
    .button:hover,
    .button.active {
        background-color: var(--primary-color);
        color: var(--primary-color-text);
    }
</style>
