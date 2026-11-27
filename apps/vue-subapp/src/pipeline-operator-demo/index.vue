<template>
    <main class="pipeline-demo" :class="{ 'chat-open': showChat }">
        <header class="demo-toolbar">
            <nav class="demo-tabs" aria-label="Pipeline 与算子库">
                <button
                    type="button"
                    :aria-pressed="activePanel === 'pipelines'"
                    :class="{ active: activePanel === 'pipelines' }"
                    @click="togglePanel('pipelines')"
                >
                    <span aria-hidden="true">▤</span> Pipeline
                </button>
                <button
                    type="button"
                    :aria-pressed="activePanel === 'operators'"
                    :class="{ active: activePanel === 'operators' }"
                    @click="togglePanel('operators')"
                >
                    <span aria-hidden="true">⠿</span> 算子库
                </button>
            </nav>
            <div class="canvas-actions">
                <button
                    type="button"
                    class="chat-toggle"
                    :class="{ active: showChat }"
                    :aria-expanded="showChat"
                    @click="showChat = !showChat"
                >
                    <span aria-hidden="true">✦</span> AI 助手
                </button>
                <button type="button" aria-label="放大" @click="flow.zoomIn()">＋</button>
                <button type="button" aria-label="缩小" @click="flow.zoomOut()">−</button>
                <button type="button" :disabled="!selectedNodeId && !selectedEdgeId" @click="deleteSelection">
                    删除选中
                </button>
                <button type="button" @click="flow.fitView({ padding: 0.2 })">适应画布</button>
            </div>
        </header>

        <aside v-if="activePanel" class="demo-panel" :class="{ 'operator-panel': activePanel === 'operators' }">
            <div class="panel-heading">
                <h1>{{ activePanel === 'pipelines' ? 'Pipeline' : '算子库' }}</h1>
                <button type="button" aria-label="关闭面板" @click="activePanel = null">×</button>
            </div>
            <PipelineList
                v-if="activePanel === 'pipelines'"
                :items="pipelines"
                :selected-id="selectedPipelineId"
                @select="selectPipeline"
            />
            <OperatorLibrary v-else :items="operators" />
        </aside>

        <p v-if="errorMessage" class="demo-error" role="alert">{{ errorMessage }}</p>
        <div class="flow-canvas" :class="{ 'with-chat': showChat }" @dragover.prevent @drop.prevent="dropOperator">
            <VueFlow
                :id="flowId"
                v-model:nodes="nodes"
                v-model:edges="edges"
                :delete-key-code="['Backspace', 'Delete']"
                :edges-updatable="true"
                @connect="connectNodes"
                @node-click="selectedNodeId = $event.node.id; selectedEdgeId = ''"
                @edge-click="selectedEdgeId = $event.edge.id; selectedNodeId = ''"
                @pane-click="selectedNodeId = ''; selectedEdgeId = ''"
            >
                <Background variant="dots" :gap="20" :size="1" />
                <template #node-operator="nodeProps">
                    <FlowNode
                        v-bind="nodeProps"
                        @delete="deleteNode"
                        @update-param="updateParameter"
                    />
                </template>
                <template #node-source="nodeProps">
                    <SourceNode v-bind="nodeProps" />
                </template>
            </VueFlow>
        </div>
        <aside v-show="showChat" class="demo-chat-panel" aria-label="DataFlow 助手">
            <ChatPanel />
        </aside>
    </main>
</template>

<script setup>
import { nextTick, onMounted, ref } from 'vue'
import { Background } from '@vue-flow/background'
import { VueFlow, useVueFlow } from '@vue-flow/core'
import ChatPanel from './components/chatPanel/index.vue'
import FlowNode from './components/FlowNode.vue'
import OperatorLibrary from './components/OperatorLibrary.vue'
import PipelineList from './components/PipelineList.vue'
import SourceNode from './components/SourceNode.vue'
import { listOperators, listPipelines } from './api/mockApi'
import './styles.css'

defineOptions({ name: 'PipelineOperatorDemo' })

const flowId = 'pipeline-operator-demo-flow'
const flow = useVueFlow(flowId)
const pipelines = ref([])
const operators = ref([])
const nodes = ref([])
const edges = ref([])
const activePanel = ref('pipelines')
const selectedPipelineId = ref('')
const selectedNodeId = ref('')
const selectedEdgeId = ref('')
const errorMessage = ref('')
const showChat = ref(true)

onMounted(async () => {
    try {
        const [pipelineResponse, operatorResponse] = await Promise.all([
            listPipelines(),
            listOperators()
        ])
        pipelines.value = pipelineResponse.data
        operators.value = operatorResponse.data
    } catch (error) {
        errorMessage.value = `加载列表失败：${error.message}`
    }
})

function togglePanel(panel) {
    activePanel.value = activePanel.value === panel ? null : panel
}

function createId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function makeOperatorNode(operator, position, savedParams) {
    const saved = savedParams || {}
    const toValues = (items) =>
        items.map((item) => ({
            ...item,
            value: saved[item.name] !== undefined ? saved[item.name] : item.value ?? item.default_value ?? ''
        }))

    return {
        id: createId('operator'),
        type: 'operator',
        position,
        data: {
            name: operator.name,
            label: operator.name,
            status: operator.type.level_1,
            description: operator.description,
            operatorParams: {
                init: toValues(operator.parameter.init),
                run: toValues(operator.parameter.run)
            }
        }
    }
}

async function selectPipeline(pipeline) {
    const operatorByName = new Map(operators.value.map((operator) => [operator.name, operator]))
    const operatorNodes = []
    for (const [index, savedOperator] of pipeline.config.operators.entries()) {
        const definition = operatorByName.get(savedOperator.name)
        if (!definition) {
            errorMessage.value = `算子列表中不存在 ${savedOperator.name}，无法渲染该 Pipeline。`
            return
        }
        const savedParams = Object.fromEntries(
            [...(savedOperator.params?.init || []), ...(savedOperator.params?.run || [])]
                .map((param) => [param.name, param.value])
        )
        operatorNodes.push(
            makeOperatorNode(definition, { x: 340 + index * 340, y: 170 }, savedParams)
        )
    }

    const sourceId = createId('source')
    const sourceNode = {
        id: sourceId,
        type: 'source',
        position: { x: 40, y: 170 },
        data: { label: pipeline.config.input_dataset?.name || 'Pipeline 输入' }
    }
    const nodeEdges = operatorNodes.map((node, index) => {
        const previousId = index === 0 ? sourceId : operatorNodes[index - 1].id
        return {
            id: createId('edge'),
            source: previousId,
            target: node.id,
            sourceHandle: 'node::source::node',
            targetHandle: 'node::target::node',
            type: 'default'
        }
    })
    const runEdges = (pipeline.config.run_connections || []).map((connection) => {
        const sourceNode = operatorNodes[connection.source_index]
        const targetNode = operatorNodes[connection.target_index]
        if (!sourceNode || !targetNode) {
            errorMessage.value = 'Pipeline 参数连线引用了不存在的算子节点。'
            return null
        }
        const sourceParam = sourceNode.data.operatorParams.run.find(
            (param) => param.name === connection.source_parameter
        )
        const targetParam = targetNode.data.operatorParams.run.find(
            (param) => param.name === connection.target_parameter
        )
        if (!sourceParam || !targetParam) {
            errorMessage.value = 'Pipeline 参数连线引用了不存在的运行参数。'
            return null
        }
        return {
            id: createId('edge'),
            source: sourceNode.id,
            target: targetNode.id,
            sourceHandle: `${connection.source_parameter}::source::run_key`,
            targetHandle: `${connection.target_parameter}::target::run_key`,
            type: 'default',
            animated: true,
            data: { edgeType: 'run_key', label: 'Key' }
        }
    })
    if (runEdges.some((edge) => edge === null)) return

    nodes.value = [sourceNode, ...operatorNodes]
    await nextTick()
    flow.updateNodeInternals(nodes.value.map((node) => node.id))
    await nextTick()
    edges.value = [...nodeEdges, ...runEdges]
    selectedPipelineId.value = pipeline.id
    selectedNodeId.value = ''
    selectedEdgeId.value = ''
    errorMessage.value = ''
    await nextTick()
    await flow.fitView({ padding: 0.2 })
}

function dropOperator(event) {
    const payload = event.dataTransfer?.getData('application/vueflow')
    if (!payload) return
    let operator
    try {
        operator = JSON.parse(payload)
    } catch (error) {
        errorMessage.value = `无法读取拖入的算子：${error.message}`
        return
    }
    if (!operators.value.some((item) => item.name === operator.name)) {
        errorMessage.value = '拖入的算子不在当前算子列表中。'
        return
    }
    const position = flow.screenToFlowCoordinate({ x: event.clientX, y: event.clientY })
    nodes.value = [...nodes.value, makeOperatorNode(operator, position)]
    selectedPipelineId.value = ''
    errorMessage.value = ''
}

function connectNodes(connection) {
    const parseHandle = (handle) => {
        const [name, direction, edgeType] = (handle || '').split('::')
        return { name, direction, edgeType }
    }
    const source = parseHandle(connection.sourceHandle)
    const target = parseHandle(connection.targetHandle)
    if (!source.edgeType || source.edgeType !== target.edgeType || source.direction === target.direction) {
        errorMessage.value = '无法连接不同类型的节点端口。'
        return
    }
    const newEdge = {
        ...connection,
        id: createId('edge'),
        type: 'default',
        animated: source.edgeType !== 'node',
        data: { edgeType: source.edgeType, label: source.edgeType === 'node' ? 'Node' : 'Key' }
    }
    edges.value = [
        ...edges.value,
        newEdge
    ]
    if (source.edgeType === 'run_key') syncConnectedValue(newEdge)
    errorMessage.value = ''
}

function updateParameter({ id, group, index, value }) {
    const updatedNodes = nodes.value.map((node) => {
        if (node.id !== id) return node
        const operatorParams = { ...node.data.operatorParams }
        operatorParams[group] = operatorParams[group].map((param, paramIndex) =>
            paramIndex === index ? { ...param, value } : param
        )
        return { ...node, data: { ...node.data, operatorParams } }
    })
    nodes.value = updatedNodes
    if (group === 'run') {
        const paramName = updatedNodes.find((node) => node.id === id)?.data.operatorParams.run[index]?.name
        if (paramName) {
            edges.value
                .filter((edge) => edge.source === id && edge.sourceHandle?.startsWith(`${paramName}::`))
                .forEach((edge) => syncConnectedValue(edge))
        }
    }
    selectedPipelineId.value = ''
}

function syncConnectedValue(edge) {
    const sourceName = edge.sourceHandle?.split('::')[0]
    const targetName = edge.targetHandle?.split('::')[0]
    const sourceValue = nodes.value
        .find((node) => node.id === edge.source)
        ?.data.operatorParams.run.find((param) => param.name === sourceName)?.value
    nodes.value = nodes.value.map((node) => {
        if (node.id !== edge.target) return node
        const run = node.data.operatorParams.run.map((param) =>
            param.name === targetName ? { ...param, value: sourceValue } : param
        )
        return {
            ...node,
            data: {
                ...node.data,
                operatorParams: { ...node.data.operatorParams, run }
            }
        }
    })
}

function deleteNode(id) {
    nodes.value = nodes.value.filter((node) => node.id !== id)
    edges.value = edges.value.filter((edge) => edge.source !== id && edge.target !== id)
    selectedNodeId.value = ''
    selectedPipelineId.value = ''
}

function deleteSelection() {
    if (selectedNodeId.value) {
        deleteNode(selectedNodeId.value)
    } else if (selectedEdgeId.value) {
        edges.value = edges.value.filter((edge) => edge.id !== selectedEdgeId.value)
        selectedEdgeId.value = ''
        selectedPipelineId.value = ''
    }
}
</script>
