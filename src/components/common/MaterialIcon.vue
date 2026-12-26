<template>
    <i class="material-icons icon" :class="{ button }">{{ icon }}</i>
</template>

<script setup lang="ts">
    defineProps<{
        icon: string
        button?: boolean
    }>()
</script>

<style scoped>
    .icon {
        user-select: none;
    }

    .button {
        cursor: pointer;
    }

    .button:hover {
        background-color: var(--primary-color);
        color: var(--primary-color-text);
    }
</style>
