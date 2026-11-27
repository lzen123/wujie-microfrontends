import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const repositoryRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../../..')

export function buildClaudeArgs(message, sessionId) {
    const args = ['--print', message, '--output-format', 'stream-json', '--verbose', '--include-partial-messages']
    if (sessionId) args.push('--resume', sessionId)
    return args
}

export async function* runClaudeTurn(
    message,
    sessionId,
    {
        command = process.env.DATAFLOW_CLAUDE_CLI || 'claude',
        spawnProcess = spawn,
        cwd = repositoryRoot,
        signal,
    } = {}
) {
    const child = spawnProcess(command, buildClaudeArgs(message, sessionId), {
        cwd,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
    })
    let stderr = ''
    let spawnError = null
    let sawResult = false
    let resultError = ''
    let currentMessageId = null
    const streamedMessageIds = new Set()
    const closePromise = new Promise((resolveClose) => {
        child.once('close', (code, signal) => resolveClose({ code, signal }))
    })

    child.once('error', (error) => {
        spawnError = error
    })
    const abortProcess = () => child.kill()
    if (signal?.aborted) abortProcess()
    else signal?.addEventListener('abort', abortProcess, { once: true })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
        stderr = `${stderr}${chunk}`.slice(-4000)
    })

    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })
    try {
        for await (const line of lines) {
            if (!line.trim()) continue
            let chunk
            try {
                chunk = JSON.parse(line)
            } catch {
                continue
            }

            if (chunk.session_id) {
                yield { type: 'session', session_id: chunk.session_id }
            }

            if (chunk.type === 'result') {
                sawResult = true
                if (chunk.is_error && !String(chunk.result || '').trim()) {
                    resultError = `Claude CLI 返回错误（${chunk.stop_reason || '未知原因'}）`
                }
            }

            if (chunk.type === 'stream_event') {
                const event = chunk.event || {}
                if (event.type === 'message_start') {
                    currentMessageId = event.message?.id || null
                } else if (event.delta?.type === 'text_delta' && event.delta.text) {
                    if (currentMessageId) streamedMessageIds.add(currentMessageId)
                    yield { type: 'text_chunk', content: event.delta.text }
                }
            } else if (chunk.type === 'assistant') {
                const message = chunk.message || {}
                if (!streamedMessageIds.has(message.id)) {
                    for (const item of message.content || []) {
                        if (item.type === 'text' && item.text) {
                            yield { type: 'text_chunk', content: item.text }
                        }
                    }
                }
            }
        }
    } finally {
        lines.close()
        signal?.removeEventListener('abort', abortProcess)
    }

    const { code, signal: closeSignal } = await closePromise
    if (spawnError) {
        throw new Error(`无法启动 Claude CLI：${spawnError.message}`)
    }
    if (code !== 0) {
        const detail = stderr.trim() || `exit=${code ?? closeSignal ?? 'unknown'}`
        throw new Error(`Claude CLI 运行失败：${detail}`)
    }
    if (resultError) throw new Error(resultError)
    if (!sawResult) throw new Error('Claude CLI 未返回完整结果')
}
