export const mockOperators = [
    {
        name: 'DemoTextGenerator',
        description: '生成一段示例文本。',
        type: { level_1: 'Generate', level_2: 'generate' },
        parameter: {
            init: [{ name: 'prompt', default_value: 'Summarize the input', kind: 'POSITIONAL_OR_KEYWORD' }],
            run: [
                { name: 'input_text', default_value: 'input', kind: 'POSITIONAL_OR_KEYWORD' },
                { name: 'output_text', default_value: 'generated_text', kind: 'POSITIONAL_OR_KEYWORD' }
            ]
        }
    },
    {
        name: 'DemoTextRefiner',
        description: '根据指令整理并优化输入文本。',
        type: { level_1: 'Refine', level_2: 'refine' },
        parameter: {
            init: [{ name: 'instruction', default_value: 'Improve clarity', kind: 'POSITIONAL_OR_KEYWORD' }],
            run: [
                { name: 'input_text', default_value: 'generated_text', kind: 'POSITIONAL_OR_KEYWORD' },
                { name: 'output_text', default_value: 'refined_text', kind: 'POSITIONAL_OR_KEYWORD' }
            ]
        }
    }
]

const params = (definition) => ({
    init: definition.parameter.init.map((item) => ({ ...item, value: item.default_value })),
    run: definition.parameter.run.map((item) => ({ ...item, value: item.default_value }))
})

export const mockPipelines = [
    {
        id: 'demo-pipeline-1',
        name: 'Text generation pipeline',
        description: '生成文本并进行整理。',
        config: {
            input_dataset: { name: 'Sample dataset' },
            operators: mockOperators.map((operator) => ({
                name: operator.name,
                params: params(operator)
            })),
            run_connections: [
                {
                    source_index: 0,
                    source_parameter: 'output_text',
                    target_index: 1,
                    target_parameter: 'input_text'
                }
            ]
        }
    },
    {
        id: 'demo-pipeline-2',
        name: 'Text refinement pipeline',
        description: '从单个算子开始编辑流程。',
        config: {
            input_dataset: { name: 'Refinement input' },
            operators: [
                {
                    name: mockOperators[1].name,
                    params: params(mockOperators[1])
                }
            ]
        }
    }
]
