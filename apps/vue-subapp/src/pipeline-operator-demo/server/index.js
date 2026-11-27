import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { createChatServer } from './chatServer.js'

const serverDirectory = dirname(fileURLToPath(import.meta.url))
const historyFile = resolve(serverDirectory, 'data', 'chat-history.json')
const host = process.env.DEMO_CHAT_HOST || '127.0.0.1'
const port = Number(process.env.DEMO_CHAT_PORT || 3101)
const chatServer = createChatServer({ historyFile })

chatServer.httpServer.listen(port, host, () => {
    console.log(`[pipeline-operator-demo] chat WebSocket listening on http://${host}:${port}/api/v1/agent/ws`)
})

function shutdown() {
    chatServer.close().catch((error) => {
        console.error('[pipeline-operator-demo] failed to stop chat server:', error)
        process.exitCode = 1
    })
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
