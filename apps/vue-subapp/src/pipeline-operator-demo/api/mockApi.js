import { mockOperators, mockPipelines } from '../data/mockData.js'

const clone = (value) => JSON.parse(JSON.stringify(value))

export async function listPipelines() {
    return {
        code: 200,
        data: clone(mockPipelines.slice(0, 2))
    }
}

export async function listOperators() {
    return {
        code: 200,
        data: clone(mockOperators.slice(0, 2))
    }
}
