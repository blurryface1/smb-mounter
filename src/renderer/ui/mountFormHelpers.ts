export type MountValidationErrorKey =
  | 'nameRequired'
  | 'serverRequired'
  | 'serverInvalid'
  | 'shareNameRequired'
  | 'shareNameInvalid'
  | 'usernameRequired'
  | 'passwordRequired'
  | 'mountPathRequired'
  | 'mountPathInvalid'
  | 'selectServerRequired'

export interface MountFormDraft {
  name: string
  server: string
  shareName: string
  username: string
  password: string
  mountPath: string
  autoMount: boolean
  autoRetry: boolean
  retryInterval: number
}

export function validateMountFormDraft(
  draft: MountFormDraft,
  isEditing: boolean
): MountValidationErrorKey | null {
  if (!draft.name.trim()) return 'nameRequired'

  const server = draft.server.trim()
  if (!server) return 'serverRequired'
  if (server.includes('/') || server.includes('\\') || /\s/.test(server)) return 'serverInvalid'

  const shareName = draft.shareName.trim()
  if (!shareName) return 'shareNameRequired'
  if (shareName.includes('/') || shareName.includes('\\')) return 'shareNameInvalid'

  if (!draft.username.trim()) return 'usernameRequired'
  if (!isEditing && !draft.password) return 'passwordRequired'

  const mountPath = draft.mountPath.trim()
  if (!mountPath) return 'mountPathRequired'
  if (!mountPath.startsWith('/') || mountPath === '/') return 'mountPathInvalid'

  return null
}

export function validateShareListDraft(
  selectedServer: string,
  username: string,
  password: string
): MountValidationErrorKey | null {
  if (!selectedServer.trim()) return 'selectServerRequired'
  if (!username.trim()) return 'usernameRequired'
  if (!password) return 'passwordRequired'
  return null
}

export function validateDefaultMountPathDraft(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed.startsWith('/') || trimmed === '/') {
    return null
  }
  const normalized = trimmed.replace(/\/+$/, '')
  return normalized.length > 0 ? normalized : null
}

export function validateCheckIntervalDraft(value: string): number | null {
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) {
    return null
  }
  const parsed = Number.parseInt(trimmed, 10)
  if (!Number.isFinite(parsed) || parsed < 5 || parsed > 300) {
    return null
  }
  return parsed
}
