import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { PassThrough } from 'node:stream'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import WebSocket from 'ws'
import { buildClaudeArgs, runClaudeTurn } from './claude.js'
import { createChatServer } from './chatServer.js'
import { ChatHistoryStore } from './historyStore.js'

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'pipeline-demo-chat-'))
after(() => rmSync(temporaryDirectory, { recursive: true, force: true }))

test('history is persisted per user and validated on reload', () => {
    const filePath = join(temporaryDirectory, 'history.json')
    const firstStore = new ChatHistoryStore(filePath)
    firstStore.setSessionId('browser-1', 'claude-session')
    firstStore.appendMessage('browser-1', { role: 'user', content: 'hello' })
    firstStore.appendMessage('browser-1', { role: 'assistant', content: 'hi' })
    assert.equal(existsSync(`${filePath}.${process.pid}.tmp`), false)

    const reloadedStore = new ChatHistoryStore(filePath)
    assert.deepEqual(reloadedStore.get('browser-1'), {
        sessionId: 'claude-session',
        messages: [
            { role: 'user', content: 'hello' },
            { role: 'assistant', content: 'hi' },
        ],
    })
    assert.deepEqual(reloadedStore.get('browser-2').messages, [])
})

test('Claude CLI arguments preserve normal tools and session configuration', () => {
    const args = buildClaudeArgs('hello', 'session-123')
    assert.deepEqual(args.slice(0, 2), ['--print', 'hello'])
    assert.deepEqual(args.slice(-2), ['--resume', 'session-123'])
    assert.equal(args.includes('--tools'), false)
    assert.equal(args.includes('--strict-mcp-config'), false)
    assert.equal(args.includes('--disallowedTools'), false)
})

test('Claude stream output is parsed once and tool status remains out of the chat protocol', async () => {
    let commandArgs
    const spawnProcess = (command, args) => {
        assert.equal(command, 'fake-claude')
        commandArgs = args
        const child = new EventEmitter()
        child.stdout = new PassThrough()
        child.stderr = new PassThrough()
        setImmediate(() => {
            const chunks = [
                { type: 'system', session_id: 'session-from-cli' },
                {
                    type: 'stream_event',
                    event: { type: 'message_start', message: { id: 'assistant-message' } },
                },
                {
                    type: 'stream_event',
                    event: { delta: { type: 'text_delta', text: 'Hello' } },
                },
                {
                    type: 'assistant',
                    message: {
                        id: 'assistant-message',
                        content: [
                            { type: 'text', text: 'Hello' },
                            { type: 'tool_use', name: 'Write' },
                        ],
                    },
                },
                { type: 'result', result: 'Hello' },
            ]
            for (const chunk of chunks) child.stdout.write(`${JSON.stringify(chunk)}\n`)
            child.stdout.end()
            child.stderr.end()
            child.emit('close', 0, null)
        })
        return child
    }

    const events = []
    for await (const event of runClaudeTurn('hello', null, { command: 'fake-claude', spawnProcess })) {
        events.push(event)
    }

    assert.deepEqual(commandArgs.slice(0, 2), ['--print', 'hello'])
    assert.deepEqual(events, [
        { type: 'session', session_id: 'session-from-cli' },
        { type: 'text_chunk', content: 'Hello' },
    ])
})

test('WebSocket restores history and streams a Claude response', async (context) => {
    const historyFile = join(temporaryDirectory, 'ws-history.json')
    const runTurn = async function* (message, sessionId) {
        assert.equal(message, 'how are you')
        assert.equal(sessionId, null)
        yield { type: 'session', session_id: 'ws-session' }
        yield { type: 'text_chunk', content: 'I am ' }
        yield { type: 'text_chunk', content: 'ready.' }
    }
    const service = createChatServer({ historyFile, runTurn })
    await new Promise((resolveListen) => service.httpServer.listen(0, '127.0.0.1', resolveListen))
    const address = service.httpServer.address()
    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/api/v1/agent/ws?user_id=browser-1`)
    context.after(async () => {
        if (socket.readyState === WebSocket.OPEN) {
            await new Promise((resolveClose) => {
                socket.once('close', resolveClose)
                socket.close()
            })
        }
        await service.close()
    })

    const received = []
    socket.on('message', (raw) => received.push(JSON.parse(raw.toString())))
    await new Promise((resolveOpen, reject) => {
        socket.once('open', resolveOpen)
        socket.once('error', reject)
    })
    await waitFor(() => received.some((message) => message.type === 'history'))
    assert.deepEqual(received[0], { type: 'history', messages: [] })

    const invalidRequest = waitFor(() => received.some((message) => message.type === 'error'))
    socket.send('null')
    await invalidRequest
    assert.ok(received.some((message) => message.type === 'error' && message.message.includes('格式无效')))

    const turnFinished = waitFor(() => received.some((message) => message.type === 'done'))
    socket.send(JSON.stringify({ type: 'chat', message: 'how are you' }))
    await turnFinished
    assert.deepEqual(
        received.filter((message) => message.type === 'text_chunk').map((message) => message.content),
        ['I am ', 'ready.']
    )
    assert.ok(received.some((message) => message.type === 'history' && message.messages.length === 2))
    assert.deepEqual(service.store.get('browser-1').messages, [
        { role: 'user', content: 'how are you' },
        { role: 'assistant', content: 'I am ready.' },
    ])
})

function waitFor(predicate, timeoutMs = 3000) {
    const startedAt = Date.now()
    return new Promise((resolveWait, reject) => {
        const check = () => {
            if (predicate()) {
                resolveWait()
            } else if (Date.now() - startedAt >= timeoutMs) {
                reject(new Error('Timed out waiting for chat event'))
            } else {
                setTimeout(check, 10)
            }
        }
        check()
    })
}
