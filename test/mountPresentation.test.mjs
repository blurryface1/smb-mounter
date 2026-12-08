import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getMountSummary,
  getPrimaryMountAction,
  getMountDetailParts,
  truncatePath,
  getMountDefaultName,
  getMountErrorGuidance,
  redactMountErrorDetails,
  formatErrorSummary,
  getServerGroups,
  filterMountsByView
} from '../out-test/renderer/ui/mountPresentation.js'

const baseMount = {
  id: 'share-1',
  name: 'UNRAID',
  server: 'FNNAS.local',
  shareName: 'UNRAID',
  username: 'alice',
  mountPath: '/Users/Shared/SMB/UNRAID',
  autoMount: false,
  autoRetry: false,
  retryInterval: 30
}

test('getMountSummary counts mounted, error, and auto retry shares', () => {
  const mounts = [
    { ...baseMount, id: 'share-1', autoRetry: true },
    { ...baseMount, id: 'share-2', autoRetry: false },
    { ...baseMount, id: 'share-3', autoRetry: true }
  ]
  const statuses = [
    { configId: 'share-1', status: 'mounted', lastChecked: 1, retryCount: 0 },
    { configId: 'share-2', status: 'error', lastChecked: 1, retryCount: 1, errorMessage: 'Cannot reach server' },
    { configId: 'share-3', status: 'disconnected', lastChecked: 1, retryCount: 0 }
  ]

  assert.deepEqual(getMountSummary(mounts, statuses), {
    total: 3,
    mounted: 1,
    errors: 1,
    autoRetry: 2
  })
})

test('uses an undecided category without claiming an authentication or permission failure', () => {
  const guidance = getMountErrorGuidance(undefined, {
    category: {
      network: 'Network',
      authentication: 'Authentication',
      'share-not-found': 'Share not found',
      'mount-directory': 'Mount directory',
      timeout: 'Timeout',
      unknown: 'Not yet identified'
    },
    recommendation: {
      network: 'Check the network.',
      authentication: 'Check credentials.',
      'share-not-found': 'Check the share.',
      'mount-directory': 'Check the mount directory.',
      timeout: 'Try again.',
      unknown: 'The cause is not yet confirmed. Check network and local access permissions.'
    }
  })

  assert.equal(guidance.category, 'unknown')
  assert.equal(guidance.categoryLabel, 'Not yet identified')
  assert.match(guidance.recommendation, /not yet confirmed/i)
  assert.doesNotMatch(guidance.recommendation, /password|denied/i)
})

test('redacts credential values in diagnostic error details', () => {
  const details = redactMountErrorDetails(
    'mount_smbfs smb://alice:super-secret@nas.local/share password=another-secret -U alice%third-secret'
  )

  assert.doesNotMatch(details, /super-secret|another-secret|third-secret/)
  assert.match(details, /\[REDACTED\]/)
  assert.doesNotMatch(formatErrorSummary(details), /super-secret|another-secret|third-secret/)
})

test('getPrimaryMountAction opens Finder for mounted shares', () => {
  assert.equal(getPrimaryMountAction('mounted'), 'openInFinder')
})

test('getPrimaryMountAction retries error shares', () => {
  assert.equal(getPrimaryMountAction('error'), 'retry')
})

test('getPrimaryMountAction mounts disconnected and pending shares', () => {
  assert.equal(getPrimaryMountAction('disconnected'), 'mount')
  assert.equal(getPrimaryMountAction('pending'), 'mount')
})

test('getMountDetailParts includes share target and automation labels with i18n prefixes', () => {
  assert.deepEqual(
    getMountDetailParts({
      ...baseMount,
      autoMount: true,
      autoRetry: true
    }, {
      autoMount: 'Auto-mount',
      autoRetry: 'Auto-retry',
      sharePrefix: '共享',
      localMountPrefix: '本机'
    }),
    [
      '共享 FNNAS.local/UNRAID',
      '本机 /Users/Shared/SMB/UNRAID',
      'Auto-mount',
      'Auto-retry'
    ]
  )
  // Long paths are truncated automatically
  assert.deepEqual(
    getMountDetailParts({
      ...baseMount,
      mountPath: '/Users/Shared/SMB/Projects/2026/Archive/Alpha'
    }, {
      autoMount: 'Auto-mount',
      autoRetry: 'Auto-retry',
      sharePrefix: '共享',
      localMountPrefix: '本机'
    }),
    [
      '共享 FNNAS.local/UNRAID',
      '本机 /Users/Shared/.../Archive/Alpha'
    ]
  )
  // No labels provided: use default english labels
  assert.deepEqual(
    getMountDetailParts({
      ...baseMount,
      autoMount: true
    }),
    [
      'Share FNNAS.local/UNRAID',
      'Local /Users/Shared/SMB/UNRAID',
      'Auto-mount'
    ]
  )
})

test('truncatePath shortens long paths by omitting middle segments', () => {
  // Short paths stay unchanged
  assert.equal(truncatePath('/Users/Shared/SMB/UNRAID'), '/Users/Shared/SMB/UNRAID')
  // Long paths truncate middle, keep first two and last two segments
  assert.equal(
    truncatePath('/Users/Shared/SMB/Projects/2026/Project-Archive/Old/Versions/Alpha'),
    '/Users/Shared/.../Versions/Alpha'
  )
  // Path with many segments truncates to keep first two and last two
  assert.equal(
    truncatePath('/a/b/c/d/e/f/g/h/i/j/k/l/m/n/o/p'),
    '/a/b/.../o/p'
  )
  // Path with trailing slash is normalized before truncation
  assert.equal(truncatePath('/Users/Shared/SMB/UNRAID/'), '/Users/Shared/SMB/UNRAID')
  // Root path stays unchanged
  assert.equal(truncatePath('/'), '/')
})

test('getMountDefaultName generates default share name based on existing mounts', () => {
  const existingMounts = [
    { ...baseMount, id: 'share-1', server: 'FNNAS.local', shareName: 'UNRAID' },
    { ...baseMount, id: 'share-2', server: 'BackupNAS.local', shareName: 'UNRAID' }
  ]
  // No existing share with same name: use shareName directly
  assert.equal(getMountDefaultName('FNNAS.local', 'Photos', existingMounts), 'Photos')
  // Existing share with same server and name: use existing name
  assert.equal(getMountDefaultName('FNNAS.local', 'UNRAID', existingMounts), 'UNRAID')
  // Existing share with same name but different server: use "server · shareName"
  assert.equal(getMountDefaultName('HomeNAS.local', 'UNRAID', existingMounts), 'HomeNAS · UNRAID')
  // Multiple existing shares with same name: use "server · shareName"
  assert.equal(getMountDefaultName('OfficeNAS.local', 'UNRAID', existingMounts), 'OfficeNAS · UNRAID')
})

test('getServerGroups aggregates mounts by normalized host with live counts', () => {
  const mounts = [
    { ...baseMount, id: 's1', server: 'FNNAS.local', shareName: 'UNRAID' },
    { ...baseMount, id: 's2', server: 'fnnas.local.', shareName: 'files' },
    { ...baseMount, id: 's3', server: 'BackupNAS.local', shareName: 'archive' }
  ]
  const statuses = [
    { configId: 's1', status: 'mounted' },
    { configId: 's2', status: 'error' },
    { configId: 's3', status: 'disconnected' }
  ]

  assert.deepEqual(getServerGroups(mounts, statuses), [
    { serverKey: 'fnnas.local', label: 'FNNAS.local', total: 2, mounted: 1, errors: 1 },
    { serverKey: 'backupnas.local', label: 'BackupNAS.local', total: 1, mounted: 0, errors: 0 }
  ])
})

test('filterMountsByView filters shares by all, mounted, attention, and server views', () => {
  const mounts = [
    { ...baseMount, id: 's1', server: 'FNNAS.local' },
    { ...baseMount, id: 's2', server: 'fnnas.local.' },
    { ...baseMount, id: 's3', server: 'BackupNAS.local' }
  ]
  const statuses = new Map([
    ['s1', { status: 'mounted' }],
    ['s2', { status: 'error' }],
    ['s3', { status: 'disconnected' }]
  ])

  assert.deepEqual(filterMountsByView(mounts, statuses, { kind: 'all' }).map(m => m.id), ['s1', 's2', 's3'])
  assert.deepEqual(filterMountsByView(mounts, statuses, { kind: 'mounted' }).map(m => m.id), ['s1'])
  assert.deepEqual(filterMountsByView(mounts, statuses, { kind: 'attention' }).map(m => m.id), ['s2', 's3'])
  assert.deepEqual(
    filterMountsByView(mounts, statuses, { kind: 'server', serverKey: 'fnnas.local', label: 'FNNAS.local' }).map(m => m.id),
    ['s1', 's2']
  )
})
