<template>
    <div class="root-plashki">
        <div class="plashka">{{ getButtonLabel('bannerLine1') }}</div>
        <div class="plashka">{{ getButtonLabel('bannerLine2') }}</div>
    </div>
</template>
<script lang="ts" setup>
    import { getButtonLabel } from '../log'
</script>

<style scoped>
    .plashka {
        display: flex;
        position: relative;
        top: 10px;
        left: 10px;
        color: gray;
    }
</style>
