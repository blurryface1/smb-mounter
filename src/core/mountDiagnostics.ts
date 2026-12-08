import { createConnection, Socket } from 'net'
import { MountErrorCategory, NetworkProbe } from '../types'

const SMB_PORT = 445
const NETWORK_PROBE_TIMEOUT_MS = 2000

export interface MountErrorDetails {
  category: MountErrorCategory
  retryable: boolean
}

interface NetworkProbeOptions {
  timeoutMs?: number
  connect?: typeof createConnection
}

export function redactSensitiveText(message: string, password = ''): string {
  const redactedUrl = message.replace(/\/\/[^@/\s]+@/g, '//***@')
  const encodedPassword = password ? encodeURIComponent(password) : ''
  return [password, encodedPassword].filter(Boolean).reduce(
    (redacted, secret) => redacted.split(secret).join('***'),
    redactedUrl
  )
}

export function classifyMountError(error: string): MountErrorDetails {
  const normalized = error.toLowerCase()
  if (/timed out|timeout/.test(normalized)) return { category: 'timeout', retryable: true }
  if (isMountDirectoryError(normalized)) {
    return { category: 'mount-directory', retryable: false }
  }
  if (/mount_smbfs:\s*mount error.*(?:no such file|not found)/.test(normalized)) {
    return { category: 'share-not-found', retryable: false }
  }
  if (/authentication|logon failure|login failed|access denied|invalid password/.test(normalized)) {
    return { category: 'authentication', retryable: false }
  }
  if (/connection refused|no route to host|network is unreachable|host is down|could not resolve|name or service not known/.test(normalized)) {
    return { category: 'network', retryable: true }
  }
  return { category: 'unknown', retryable: false }
}

function isMountDirectoryError(error: string): boolean {
  return /failed to create mount directory/.test(error)
    || /(?:mkdir|mount directory|mount point).*?(?:permission denied|eacces)/.test(error)
    || /(?:permission denied|eacces).*?(?:mkdir|mount directory|mount point)/.test(error)
}

export function probeSMBServer(server: string, options: NetworkProbeOptions = {}): Promise<NetworkProbe> {
  const startedAt = Date.now()
  const timeoutMs = options.timeoutMs ?? NETWORK_PROBE_TIMEOUT_MS
  const connect = options.connect ?? createConnection

  return new Promise(resolve => {
    let settled = false
    let socket: Socket | undefined
    const finish = (reachable: boolean, error?: string): void => {
      if (settled) return
      settled = true
      clearTimeout(timeoutId)
      socket?.destroy()
      resolve({ attempted: true, reachable, durationMs: Date.now() - startedAt, error })
    }
    const timeoutId = setTimeout(() => finish(false, `Probe timed out after ${timeoutMs} ms`), timeoutMs)

    try {
      socket = connect({ host: server, port: SMB_PORT })
      socket.once('connect', () => finish(true))
      socket.once('error', error => finish(false, redactSensitiveText(error.message)))
    } catch (error: any) {
      finish(false, error?.message ?? String(error))
    }
  })
}
