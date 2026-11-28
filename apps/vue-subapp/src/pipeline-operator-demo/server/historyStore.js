import { copyFileSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export class ChatHistoryStore {
    constructor(filePath) {
        this.filePath = filePath
        mkdirSync(dirname(filePath), { recursive: true })
        this.records = this.read()
    }

    read() {
        let contents
        try {
            contents = readFileSync(this.filePath, 'utf8')
        } catch (error) {
            if (error.code === 'ENOENT') return new Map()
            throw error
        }

        const parsed = JSON.parse(contents)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('聊天历史文件格式无效')
        }

        const records = new Map()
        for (const [userId, record] of Object.entries(parsed)) {
            if (
                !record ||
                typeof record !== 'object' ||
                !Array.isArray(record.messages) ||
                record.messages.some(
                    (message) =>
                        !message ||
                        !['user', 'assistant'].includes(message.role) ||
                        typeof message.content !== 'string'
                )
            ) {
                throw new Error(`聊天历史记录格式无效：${userId}`)
            }
            records.set(userId, {
                sessionId: typeof record.sessionId === 'string' ? record.sessionId : null,
                messages: record.messages.map(({ role, content }) => ({ role, content })),
            })
        }
        return records
    }

    get(userId) {
        const record = this.records.get(userId) || { sessionId: null, messages: [] }
        return {
            sessionId: record.sessionId,
            messages: record.messages.map(({ role, content }) => ({ role, content })),
        }
    }

    setSessionId(userId, sessionId) {
        const record = this.get(userId)
        record.sessionId = sessionId
        this.records.set(userId, record)
        this.save()
    }

    appendMessage(userId, message) {
        const record = this.get(userId)
        record.messages.push({ role: message.role, content: message.content })
        this.records.set(userId, record)
        this.save()
    }

    save() {
        const temporaryPath = `${this.filePath}.${process.pid}.tmp`
        try {
            writeFileSync(temporaryPath, JSON.stringify(Object.fromEntries(this.records), null, 2), 'utf8')
            copyFileSync(temporaryPath, this.filePath)
        } finally {
            try {
                unlinkSync(temporaryPath)
            } catch (error) {
                if (error.code !== 'ENOENT') throw error
            }
        }
    }
}
