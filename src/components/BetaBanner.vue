<template>
    <div class="banner">
        <div class="banner-line">{{ getButtonLabel('bannerLine1') }}</div>
        <div class="banner-line">{{ getButtonLabel('bannerLine2') }}</div>
    </div>
</template>
<script lang="ts" setup>
    import { getButtonLabel } from '../log'
</script>

<style scoped>
    .banner-line {
        display: flex;
        position: relative;
        top: 10px;
        left: 10px;
        color: gray;
    }
</style>
