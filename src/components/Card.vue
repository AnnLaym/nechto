<template>
    <div class="card" :class="{ selectedCard: selected && !zoomed, zoomed, stolCard, vLoge, preview }" @mousedown="pressCard()">
        <span v-if="vLoge && !zoomed" class="logImya">
            <div class="nameLog">{{ getCardName(card.id).toUpperCase() }}</div>
        </span>
        <div
            v-if="!vLoge || (vLoge && zoomed)"
            class="kartinka"
            :style="{
                'background-image': `url(${cardPicture(card, state.infectionPictures)})`,
            }">
            <div class="name">{{ getCardName(card.id).toUpperCase() }}</div>
            <div v-if="selected || zoomed || preview" class="podkladka">
                <div v-if="selected || zoomed || preview" class="opisanie">
                    {{ getCardDescription(card.id) }}
                </div>
            </div>
        </div>
    </div>
</template>

<script lang="ts" setup>
    import { onMounted, onUnmounted, ref } from 'vue'
    import { getCardDescription, getCardName } from '../log'
    import { Card, cardPicture, useNechtoState } from '../service'

    // Предпросмотр: карта показывается статично, с описанием — без выбора и без приближения по нажатию.
    const props = defineProps<{
        card: Card
        selected?: boolean
        stolCard?: boolean
        vLoge?: boolean
        preview?: boolean
    }>()

    const state = useNechtoState()

    const zoomed = ref(false)
    let cardTimer: number

    // Отпускание кнопки мыши в любом месте экрана возвращает приближённую карту на место.
    function releaseCard() {
        zoomed.value = false
        window.clearTimeout(cardTimer)
    }
    onMounted(() => {
        window.addEventListener('mouseup', releaseCard)
    })
    // Слушатель снимается вместе с картой: иначе каждая убранная с экрана карта оставляла его в окне навсегда.
    onUnmounted(() => {
        window.removeEventListener('mouseup', releaseCard)
    })

    function pressCard() {
        if (props.preview) return
        cardTimer = window.setTimeout(() => {
            zoomed.value = true
        }, 250)
    }
</script>

<style scoped>
    @font-face {
        font-family: 'matToni';
        /* Название вашего кастомного шрифта */
        src: url('/src/fonts/AsphalticScratchRus.otf') format('opentype');
    }

    @font-face {
        font-family: 'matToni3';
        /* Название вашего кастомного шрифта */
        src: url('/src/fonts/BebasNeue-Bold.otf') format('opentype');
    }

    @font-face {
        font-family: 'matToni5';
        /* Название вашего кастомного шрифта */
        src: url('/src/fonts/BebasNeueCyrillic.ttf');
    }

    @font-face {
        font-family: 'matToni2';
        src: url('/src/fonts/HeadingPro-Regular.woff2') format('woff2'), url('/src/fonts/HeadingPro-Regular.woff') format('woff');
    }

    @font-face {
        font-family: 'matToni10';
        src: url('/src/fonts/HeadingPro-Light.ttf');
    }

    @font-face {
        font-family: 'matToni1234';
        /* Название вашего кастомного шрифта */
        src: url('/src/fonts/Montserrat-Regular.ttf');
    }

    .kartinka {
        /* Картинка заполняет карту целиком; не совпадая по пропорциям, обрезается с двух сторон поровну, а не с одного края. */
        background-size: cover;
        background-position: center;
        flex: 1;
        user-select: none;
    }

    .zoomed {
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%) scale(3);
        z-index: 230;
    }

    .zoomed .podkladka {
        border-radius: 0px;
        bottom: 5px;
        padding-top: 10px;
    }

    /* Описание приближённой карты и предпросмотра — плотным шрифтом, чтобы длинный текст помещался. */
    .zoomed .opisanie,
    .preview .opisanie {
        font-family: matToni10 !important;
        font-size: 10px;
    }

    /* Предпросмотр: карта вдвое крупнее обычной. */
    .card.preview {
        zoom: 2;
        margin: 0px;
    }

    .card.selectedCard {
        zoom: 1.5;
        margin-top: -50;
    }

    .podkladka {
        background-color: black;
        opacity: 0.7;
        bottom: 20px;
    }

    .nameLog {
        font-family: matToni1234 !important;
        font-size: 16px;
        padding: 0px;
        margin: 0px;
    }

    /* Название карты в записи журнала: без фона и тени карты, как остальные слова записи. */
    .card.vLoge:not(.zoomed) {
        background: none;
        box-shadow: none;
        padding: 0px;
        width: auto;
        margin: 0px;
        height: auto;
        cursor: pointer;
    }

    .card.vLoge.zoomed {
        z-index: 100;
        font-family: matToni10 !important;
        font-size: 10px;
        color: white;
    }

    .name {
        font-size: 25px;
        background: repeating-linear-gradient(to top, #8fbd82, white, white);
        -webkit-background-clip: text;
        transition: background 0.5s ease;
        background-clip: text;
        color: transparent;
        font-family: matToni5;
        filter: drop-shadow(2px 4px 6px black);
    }

    .opisanie {
        font-size: 14px;
        font-family: matToni2;
        text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.5);
        max-width: 100%;
    }

    .card {
        background-color: black;
        padding: 4px;
        display: flex;
        justify-content: center;
        height: 180px;
        width: 130px;
        pointer-events: auto;
        margin: 5px;
        z-index: 4;
    }

    .stolCard:not(.zoomed) {
        width: 88px;
        height: 115px;
        padding: 3px;
        margin: 4px;
        z-index: 101;
    }

    .stolCard .name {
        font-size: 18px;
    }

    @media screen and (max-width: 600px) {
        .card {
            height: 129px;
            width: 84px;
            margin: 1px;
        }

        .name {
            font-size: 17px;
        }
    }

    .kartinka {
        display: flex;
        flex-flow: column;
        justify-content: space-between;
        padding-bottom: 5px;
    }
</style>
