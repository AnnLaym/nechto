<template>
    <div
        class="game-card"
        :class="{ picked: selected && !zoomed, zoomed: zoomed && !inLog, 'table-card': tableCard, 'in-log': inLog, preview }"
        @mousedown="pressCard()">
        <!-- В журнале карта — это название в строке. Долгое нажатие показывает карту целиком отдельным элементом поверх
             экрана, а название остаётся в строке журнала на своём месте. -->
        <span v-if="inLog" class="log-title">
            <div class="log-name">{{ getCardName(card.id).toUpperCase() }}</div>
        </span>
        <div
            v-if="!inLog"
            class="art"
            :style="{
                'background-image': `url(${cardPicture(card, state.infectionPictures)})`,
            }">
            <div class="name">{{ getCardName(card.id).toUpperCase() }}</div>
            <div v-if="selected || zoomed || preview" class="description-backdrop">
                <div v-if="selected || zoomed || preview" class="description">
                    {{ getCardDescription(card.id) }}
                </div>
            </div>
        </div>
        <div v-if="inLog && zoomed" class="game-card in-log zoomed">
            <div
                class="art"
                :style="{
                    'background-image': `url(${cardPicture(card, state.infectionPictures)})`,
                }">
                <div class="name">{{ getCardName(card.id).toUpperCase() }}</div>
                <div class="description-backdrop">
                    <div class="description">
                        {{ getCardDescription(card.id) }}
                    </div>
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
        tableCard?: boolean
        inLog?: boolean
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
    .art {
        /* Картинка заполняет карту целиком; не совпадая по пропорциям, обрезается с двух сторон поровну, а не с одного края. */
        background-size: cover;
        background-position: center;
        flex: 1;
        user-select: none;
        display: flex;
        flex-flow: column;
        justify-content: space-between;
        padding-bottom: 5px;
    }

    .zoomed {
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%) scale(3);
        z-index: 230;
    }

    .zoomed .description-backdrop {
        border-radius: 0px;
        bottom: 5px;
        padding-top: 10px;
    }

    /* Описание приближённой карты и предпросмотра — плотным шрифтом, чтобы длинный текст помещался. */
    .zoomed .description,
    .preview .description {
        font-family: 'Heading Pro Light';
        font-size: 10px;
    }

    /* Предпросмотр: карта вдвое крупнее обычной. */
    .game-card.preview {
        zoom: 2;
        margin: 0px;
    }

    .game-card.picked {
        zoom: 1.5;
        margin-top: -50;
    }

    .description-backdrop {
        background-color: black;
        opacity: 0.7;
        bottom: 20px;
    }

    .log-name {
        font-family: 'Montserrat';
        font-size: 16px;
        padding: 0px;
        margin: 0px;
    }

    /* Название карты в записи журнала: без фона и тени карты, как остальные слова записи. */
    .game-card.in-log:not(.zoomed) {
        background: none;
        box-shadow: none;
        padding: 0px;
        width: auto;
        margin: 0px;
        height: auto;
        cursor: pointer;
    }

    .game-card.in-log.zoomed {
        z-index: 100;
        font-family: 'Heading Pro Light';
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
        font-family: 'Bebas Neue Cyrillic';
        filter: drop-shadow(2px 4px 6px black);
    }

    .description {
        font-size: 14px;
        font-family: 'Heading Pro';
        text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.5);
        max-width: 100%;
    }

    .game-card {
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

    .table-card:not(.zoomed) {
        width: 88px;
        height: 115px;
        padding: 3px;
        margin: 4px;
        z-index: 101;
    }

    .table-card .name {
        font-size: 18px;
    }

    /* Телефон: карта руки меньше и без полей по бокам — на экране 360 пикселей четырём картам и так тесно, с полями
       они не помещались в ряд. */
    @media screen and (max-width: 600px) {
        .game-card {
            height: 129px;
            width: 84px;
            margin: 0;
        }

        .name {
            font-size: 17px;
        }
    }

    /* Телефон: карты на столе меньше — на узком столе четыре помещаются в ряд и не вылезают за него. */
    @media screen and (max-width: 431px) {
        .table-card:not(.zoomed) {
            width: 50px;
            height: 65px;
            padding: 2px;
            margin: 2px;
        }

        .table-card .name {
            font-size: 11px;
        }
    }

    /* Самый узкий телефон (до 400 px): стол тесный, по бокам от него — места игроков. Карты на столе ещё меньше, чтобы
       четыре помещались в ряд и стол не рос под них вторым рядом. */
    @media screen and (max-width: 400px) {
        .table-card:not(.zoomed) {
            width: 44px;
            height: 57px;
            padding: 1px;
            margin: 1px;
        }
    }
</style>
