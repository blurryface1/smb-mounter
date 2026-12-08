// src/core/detectMounts.ts
import { execFileSync } from 'child_process'
import { DetectedMount, DetectedMountsResult } from '../types'
import { MountedSMBShare, parseSMBMountLine, probeMountedSMBShares } from './smb'
import { dedupeDetectedMounts } from './mountIdentity'

export type { DetectedMount, DetectedMountsResult }

function toDetectedMounts(shares: MountedSMBShare[]): DetectedMount[] {
  return dedupeDetectedMounts(shares.map(share => ({
    username: share.username,
    server: share.server,
    shareName: share.shareName,
    mountPath: share.mountPath
  })))
}

export async function detectSystemSMBMountsAsync(): Promise<DetectedMountsResult> {
  const probe = await probeMountedSMBShares()
  if (!probe.ok) {
    return { ok: false, mounts: [], error: probe.error }
  }

  return { ok: true, mounts: toDetectedMounts(probe.shares) }
}

export function detectSystemSMBMounts(): DetectedMount[] {
  try {
    const output = execFileSync('mount', [], { encoding: 'utf-8', timeout: 5000 })
    const shares = output.trim().split('\n').filter(line => line.includes('(smbfs')).flatMap(line => {
      const parsed = parseSMBMountLine(line)
      return parsed ? [parsed] : []
    })

    return toDetectedMounts(shares)
  } catch {
    return []
  }
}
