<template>
    <div class="source-node" :class="{ selected }">
        <strong>{{ data.label }}</strong>
        <small>Pipeline 输入</small>
        <Handle id="node::source::node" type="source" :position="Position.Right" class="node-handle" />
    </div>
</template>

<script setup>
import { Handle, Position } from '@vue-flow/core'

defineProps({
    data: { type: Object, required: true },
    selected: { type: Boolean, default: false }
})
</script>
