<template>
    <div class="flow-node" :class="{ selected }">
        <Handle id="node::target::node" type="target" :position="Position.Left" class="node-handle" />
        <header class="flow-node-header">
            <span class="node-kind">{{ data.status }}</span>
            <strong :title="data.label">{{ data.label }}</strong>
            <button type="button" class="delete-node" title="删除算子" @click.stop="$emit('delete', id)">×</button>
        </header>
        <p class="node-description">{{ data.description }}</p>
        <section v-for="group in parameterGroups" :key="group.key" class="parameter-group">
            <h4>{{ group.title }}</h4>
            <label v-for="(param, index) in data.operatorParams[group.key]" :key="`${group.key}-${param.name}`">
                <span>{{ param.name }}</span>
                <Handle
                    v-if="group.key === 'run'"
                    :id="`${param.name}::target::run_key`"
                    type="target"
                    :position="Position.Left"
                    class="parameter-handle"
                />
                <input
                    :value="param.value ?? ''"
                    :aria-label="`${group.title}: ${param.name}`"
                    @mousedown.stop
                    @input="$emit('update-param', { id, group: group.key, index, value: $event.target.value })"
                />
                <Handle
                    v-if="group.key === 'run'"
                    :id="`${param.name}::source::run_key`"
                    type="source"
                    :position="Position.Right"
                    class="parameter-handle"
                />
            </label>
        </section>
        <Handle id="node::source::node" type="source" :position="Position.Right" class="node-handle" />
    </div>
</template>

<script setup>
import { Handle, Position } from '@vue-flow/core'

defineProps({
    id: { type: String, required: true },
    data: { type: Object, required: true },
    selected: { type: Boolean, default: false }
})

defineEmits(['delete', 'update-param'])

const parameterGroups = [
    { key: 'init', title: '初始化参数' },
    { key: 'run', title: '运行参数' }
]
</script>
