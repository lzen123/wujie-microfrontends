<template>
    <div class="item-list">
        <div
            v-for="operator in items"
            :key="operator.name"
            class="list-item operator-item"
            draggable="true"
            @dragstart="startDrag($event, operator)"
        >
            <span class="item-icon operator-icon" aria-hidden="true">ƒ</span>
            <span class="item-copy">
                <strong>{{ operator.name }}</strong>
                <small>{{ operator.description }}</small>
                <small class="operator-category">{{ operator.type.level_1 }}</small>
            </span>
            <span class="drag-hint" aria-hidden="true">⠿</span>
        </div>
        <p v-if="items.length === 0" class="empty-state">没有可用的算子</p>
    </div>
</template>

<script setup>
defineProps({
    items: { type: Array, default: () => [] }
})

function startDrag(event, operator) {
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData('application/vueflow', JSON.stringify(operator))
}
</script>
