import type { MountErrorCategory } from '../../types'

export type MountDisplayStatus = 'mounted' | 'disconnected' | 'error' | 'pending'

export interface MountSummaryInput {
  id: string
  server: string
  shareName: string
  mountPath: string
  autoMount: boolean
  autoRetry: boolean
}

export interface MountStatusInput {
  configId: string
  status: MountDisplayStatus
}

export interface MountSummary {
  total: number
  mounted: number
  errors: number
  autoRetry: number
}

export type PrimaryMountAction = 'openInFinder' | 'mount' | 'retry'

export function getMountSummary(
  mounts: MountSummaryInput[],
  statuses: MountStatusInput[]
): MountSummary {
  const statusById = new Map(statuses.map(status => [status.configId, status.status]))

  return mounts.reduce<MountSummary>((summary, mount) => {
    const status = statusById.get(mount.id) || 'disconnected'

    return {
      total: summary.total + 1,
      mounted: summary.mounted + (status === 'mounted' ? 1 : 0),
      errors: summary.errors + (status === 'error' ? 1 : 0),
      autoRetry: summary.autoRetry + (mount.autoRetry ? 1 : 0)
    }
  }, {
    total: 0,
    mounted: 0,
    errors: 0,
    autoRetry: 0
  })
}

export function getPrimaryMountAction(status: MountDisplayStatus): PrimaryMountAction {
  if (status === 'mounted') {
    return 'openInFinder'
  }

  if (status === 'error') {
    return 'retry'
  }

  return 'mount'
}

interface MountDetailLabels {
  autoMount: string
  autoRetry: string
  sharePrefix: string
  localMountPrefix: string
}

const defaultMountDetailLabels: MountDetailLabels = {
  autoMount: "Auto-mount",
  autoRetry: "Auto-retry",
  sharePrefix: "Share",
  localMountPrefix: "Local",
}

/**
 * Truncates long path by omitting middle segments, keeping first and last parts
 * Preserves root path, normalizes trailing slashes before truncation
 */
export function truncatePath(path: string): string {
  const normalized = path.replace(/\/+$/, "") || "/"
  if (normalized === "/") return "/"

  const segments = normalized.split("/").filter(Boolean)
  if (segments.length <= 4) return normalized

  const first = segments.slice(0, 2).join("/")
  const last = segments.slice(-2).join("/")
  return `/${first}/.../${last}`
}

/**
 * Formats long error messages into short summaries for list display
 * - Takes first sentence (up to first .,!?)\
 * - Takes first line if newlines exist\
 * - Truncates to max 120 characters with ellipsis if needed\
 */
export function formatErrorSummary(errorMessage: string): string {
  if (!errorMessage) return ""
  const firstLine = redactMountErrorDetails(errorMessage).split("\n")[0].trim()
  const firstSentence = firstLine.match(/^[^.!?]+[.!?]?/)?.[0] || firstLine
  if (firstSentence.length <= 120) return firstSentence.trim()
  return `${firstSentence.slice(0, 117).trim()}...`
}

export interface MountErrorGuidanceLabels {
  category: Record<MountErrorCategory, string>
  recommendation: Record<MountErrorCategory, string>
}

export interface MountErrorGuidance {
  category: MountErrorCategory
  categoryLabel: string
  recommendation: string
}

/**
 * Returns the user-facing category and next step for a mount failure.
 */
export function getMountErrorGuidance(
  category: MountErrorCategory | undefined,
  labels: MountErrorGuidanceLabels
): MountErrorGuidance {
  const resolvedCategory = category ?? 'unknown'
  return {
    category: resolvedCategory,
    categoryLabel: labels.category[resolvedCategory],
    recommendation: labels.recommendation[resolvedCategory]
  }
}

/**
 * Removes credential-like values before an error is shown in the renderer.
 */
export function redactMountErrorDetails(errorMessage: string): string {
  return errorMessage
    .replace(/(\/\/[^/\s:@%]+(?:[:%]))([^@/\s]+)(@)/g, '$1[REDACTED]$3')
    .replace(/(-U\s+[^\s%]+%)([^\s]+)/gi, '$1[REDACTED]')
    .replace(/(["']?(?:password|passwd|passphrase|token|secret|credential)["']?\s*:\s*["'])([^"']*)(["'])/gi, '$1[REDACTED]$3')
    .replace(/(\b(?:password|passwd|passphrase|token|secret|credential)\b\s*(?:=|:)\s*)([^\s,;}\]]+)/gi, '$1[REDACTED]')
}

/**
 * Generates default share name based on existing mounts
 * - No conflicting names: use shareName directly
 * - Same shareName from different server: use "server · shareName"
 * - Editing existing same server+shareName: use shareName directly
 * - Automatically strips .local suffix from server name for cleaner display
 */
export function getMountDefaultName(
  server: string,
  shareName: string,
  existingMounts: MountSummaryInput[]
): string {
  const shareNameLower = shareName.toLowerCase()
  const serverLower = server.toLowerCase()

  // Check if this exact server+shareName already exists (editing scenario)
  const alreadyExists = existingMounts.some(
    mount => mount.shareName.toLowerCase() === shareNameLower && mount.server.toLowerCase() === serverLower
  )

  if (alreadyExists) {
    return shareName
  }

  // Check if any other server has the same shareName
  const hasConflictingName = existingMounts.some(
    mount => mount.shareName.toLowerCase() === shareNameLower && mount.server.toLowerCase() !== serverLower
  )

  if (!hasConflictingName) return shareName

  // Strip .local suffix for cleaner display
  const displayServer = server.replace(/\.local$/i, "")
  return `${displayServer} · ${shareName}`
}

export function getMountDetailParts(
  mount: MountSummaryInput,
  labels: Partial<MountDetailLabels> = defaultMountDetailLabels
): string[] {
  const mergedLabels = { ...defaultMountDetailLabels, ...labels }
  const parts = [
    `${mergedLabels.sharePrefix} ${mount.server}/${mount.shareName}`,
    `${mergedLabels.localMountPrefix} ${truncatePath(mount.mountPath)}`,
  ]

  if (mount.autoMount) {
    parts.push(mergedLabels.autoMount)
  }

  if (mount.autoRetry) {
    parts.push(mergedLabels.autoRetry)
  }

  return parts
}

export type ShareNavigationView =
  | { kind: 'all' }
  | { kind: 'mounted' }
  | { kind: 'attention' }
  | { kind: 'server'; serverKey: string; label: string }
  | { kind: 'settings' }

export interface ServerGroupSummary {
  serverKey: string
  label: string
  total: number
  mounted: number
  errors: number
}

export function normalizeServerGroupKey(server: string): string {
  return server.trim().toLowerCase().replace(/\.+$/, '')
}

export function getServerGroups(
  mounts: MountSummaryInput[],
  statuses: MountStatusInput[]
): ServerGroupSummary[] {
  const statusById = new Map(statuses.map(status => [status.configId, status.status]))
  const groups = new Map<string, ServerGroupSummary>()

  for (const mount of mounts) {
    const serverKey = normalizeServerGroupKey(mount.server)
    const status = statusById.get(mount.id) || 'disconnected'
    const existing = groups.get(serverKey)

    if (!existing) {
      groups.set(serverKey, {
        serverKey,
        label: mount.server.trim().replace(/\.+$/, ''),
        total: 1,
        mounted: status === 'mounted' ? 1 : 0,
        errors: status === 'error' ? 1 : 0
      })
    } else {
      existing.total += 1
      if (status === 'mounted') existing.mounted += 1
      if (status === 'error') existing.errors += 1
    }
  }

  return Array.from(groups.values())
}

export function filterMountsByView<T extends MountSummaryInput>(
  mounts: T[],
  statuses: Map<string, { status: MountDisplayStatus }>,
  view: ShareNavigationView
): T[] {
  if (view.kind === 'all' || view.kind === 'settings') {
    return mounts
  }

  if (view.kind === 'mounted') {
    return mounts.filter(mount => statuses.get(mount.id)?.status === 'mounted')
  }

  if (view.kind === 'attention') {
    return mounts.filter(mount => {
      const current = statuses.get(mount.id)?.status ?? 'disconnected'
      return current === 'error' || current === 'disconnected'
    })
  }

  return mounts.filter(mount => normalizeServerGroupKey(mount.server) === view.serverKey)
}
