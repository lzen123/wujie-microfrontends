import { createServer } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { ChatHistoryStore } from './historyStore.js'
import { runClaudeTurn } from './claude.js'

const CHAT_PATH = '/api/v1/agent/ws'
const MAX_MESSAGE_LENGTH = 20_000

function send(socket, payload) {
    if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(payload))
    }
}

export function createChatServer({ historyFile, runTurn = runClaudeTurn } = {}) {
    if (!historyFile) throw new Error('historyFile is required')
    const store = new ChatHistoryStore(historyFile)
    const httpServer = createServer((request, response) => {
        if (request.method === 'GET' && request.url === '/health') {
            response.writeHead(200, { 'content-type': 'application/json' })
            response.end(JSON.stringify({ status: 'ok' }))
            return
        }
        response.writeHead(404)
        response.end('Not Found')
    })
    const webSocketServer = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 })
    const activeUsers = new Map()
    const connectedUsers = new Map()

    httpServer.on('upgrade', (request, socket, head) => {
        const url = new URL(request.url, 'http://127.0.0.1')
        const userId = url.searchParams.get('user_id') || ''
        if (url.pathname !== CHAT_PATH || !/^[a-zA-Z0-9_-]{1,64}$/.test(userId)) {
            socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
            socket.destroy()
            return
        }

        webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
            webSocket.userId = userId
            webSocketServer.emit('connection', webSocket)
        })
    })

    webSocketServer.on('connection', (socket) => {
        const userId = socket.userId
        const sockets = connectedUsers.get(userId) || new Set()
        sockets.add(socket)
        connectedUsers.set(userId, sockets)
        send(socket, { type: 'history', messages: store.get(userId).messages })

        socket.on('message', (rawMessage) => {
            void handleMessage(socket, userId, rawMessage)
        })
        socket.on('close', () => {
            sockets.delete(socket)
            if (sockets.size === 0) connectedUsers.delete(userId)
        })
        socket.on('error', (error) => {
            console.error('[pipeline-operator-demo] WebSocket error:', error)
        })
    })

    function broadcastHistory(userId) {
        const history = { type: 'history', messages: store.get(userId).messages }
        for (const socket of connectedUsers.get(userId) || []) {
            send(socket, history)
        }
    }

    async function handleMessage(socket, userId, rawMessage) {
        let payload
        try {
            payload = JSON.parse(rawMessage.toString())
        } catch {
            send(socket, { type: 'error', message: '无法解析聊天请求。' })
            return
        }
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
            send(socket, { type: 'error', message: '聊天请求格式无效。' })
            return
        }

        const message = typeof payload.message === 'string' ? payload.message.trim() : ''
        if (payload.type !== 'chat' || !message) {
            send(socket, { type: 'error', message: '聊天内容不能为空。' })
            return
        }
        if (message.length > MAX_MESSAGE_LENGTH) {
            send(socket, { type: 'error', message: `单条消息不能超过 ${MAX_MESSAGE_LENGTH} 个字符。` })
            return
        }
        if (activeUsers.has(userId)) {
            send(socket, { type: 'error', message: '当前回复尚未完成，请稍后再发送。' })
            return
        }

        const abortController = new AbortController()
        activeUsers.set(userId, abortController)
        const assistantParts = []
        try {
            store.appendMessage(userId, { role: 'user', content: message })
            for await (const event of runTurn(message, store.get(userId).sessionId, {
                signal: abortController.signal,
            })) {
                if (event.type === 'session' && typeof event.session_id === 'string') {
                    store.setSessionId(userId, event.session_id)
                } else if (event.type === 'text_chunk' && typeof event.content === 'string') {
                    assistantParts.push(event.content)
                    send(socket, { type: 'text_chunk', content: event.content })
                }
            }

            if (assistantParts.length > 0) {
                store.appendMessage(userId, { role: 'assistant', content: assistantParts.join('') })
                broadcastHistory(userId)
            }
            send(socket, { type: 'done' })
        } catch (error) {
            console.error('[pipeline-operator-demo] Claude turn failed:', error)
            send(socket, { type: 'error', message: error.message || 'Claude CLI 调用失败。' })
            send(socket, { type: 'done' })
        } finally {
            if (activeUsers.get(userId) === abortController) activeUsers.delete(userId)
        }
    }

    return {
        httpServer,
        webSocketServer,
        store,
        close() {
            for (const controller of activeUsers.values()) controller.abort()
            for (const socket of webSocketServer.clients) {
                socket.close(1001, 'Chat service shutting down')
            }
            webSocketServer.close()
            return new Promise((resolveClose, reject) => {
                httpServer.close((error) => (error ? reject(error) : resolveClose()))
            })
        },
    }
}
