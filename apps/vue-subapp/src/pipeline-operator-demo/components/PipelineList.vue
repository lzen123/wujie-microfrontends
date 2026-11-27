<template>
    <div class="item-list">
        <button
            v-for="pipeline in items"
            :key="pipeline.id"
            class="list-item"
            :class="{ selected: selectedId === pipeline.id }"
            type="button"
            @click="$emit('select', pipeline)"
        >
            <span class="item-icon pipeline-icon" aria-hidden="true">P</span>
            <span class="item-copy">
                <strong>{{ pipeline.name }}</strong>
                <small>{{ pipeline.description }}</small>
            </span>
        </button>
        <p v-if="items.length === 0" class="empty-state">没有可用的 Pipeline</p>
    </div>
</template>

<script setup>
defineProps({
    items: { type: Array, default: () => [] },
    selectedId: { type: String, default: '' }
})

defineEmits(['select'])
</script>
