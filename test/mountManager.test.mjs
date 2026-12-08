import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import Module from 'node:module'

const require = createRequire(import.meta.url)

function createMount(id, overrides = {}) {
  return {
    id,
    name: id,
    server: 'nas.local',
    shareName: id,
    username: 'user',
    mountPath: `/Volumes/${id}`,
    autoMount: false,
    autoRetry: false,
    retryInterval: 30,
    createdAt: 1,
    updatedAt: 1,
    encryptedPassword: 'encrypted',
    ...overrides
  }
}

function loadMountManagerWithMocks(options) {
  const modulePath = require.resolve('../out-test/core/mountManager.js')
  const originalLoad = Module._load
  const notifications = []
  const logs = []
  const calls = {
    mountedReads: 0,
    activeChecks: 0,
    mounts: 0,
    unmounts: 0,
    reachabilityChecks: 0,
    probes: 0
  }
  const mounts = options.mounts ?? []
  const probeControl = { ok: true, error: undefined, shares: undefined }

  delete require.cache[modulePath]
  Module._load = (request, parent, isMain) => {
    if (request === 'electron') {
      return {
        Notification: class {
          constructor(notification) {
            this.notification = notification
          }

          show() {
            notifications.push(this.notification)
          }
        }
      }
    }
    if (request === './configStore') {
      return {
        getMounts: () => mounts,
        getMountById: (id) => mounts.find(mount => mount.id === id),
        getDecryptedPassword: () => options.decryptedPassword ?? 'secret',
        getSettings: () => ({ showNotifications: true })
      }
    }
    if (request === './smb') {
      return {
        mountSMB: async (...args) => {
          calls.mounts += 1
          if (typeof options.mountSMB === 'function') {
            return options.mountSMB(...args)
          }
          return options.mountResult ?? { success: true }
        },
        unmountSMB: async () => {
          calls.unmounts += 1
          return options.unmountResult ?? { success: true }
        },
        isMountActive: async (...args) => {
          calls.activeChecks += 1
          if (typeof options.isMountActive === 'function') {
            return options.isMountActive(...args)
          }
          return options.active ?? false
        },
        getMountedSMBShares: async () => {
          calls.mountedReads += 1
          return options.mountedShares ?? []
        },
        probeMountedSMBShares: async () => {
          calls.probes += 1
          if (probeControl.ok === false) {
            return { ok: false, error: probeControl.error }
          }
          return { ok: true, shares: probeControl.shares ?? options.mountedShares ?? [] }
        },
        checkServerReachable: async () => {
          calls.reachabilityChecks += 1
          return options.reachable ?? false
        },
        flushDNS: async () => undefined,
        isSystemAutomountPath: () => false,
        triggerSystemAutomount: async () => false
      }
    }
    if (request === './diagnosticLogger') {
      return { diagnosticLog: async (level, event, metadata) => logs.push({ level, event, metadata }) }
    }
    if (request === './mountDiagnostics') {
      return {
        classifyMountError: error => error.includes('connection refused')
          ? { category: 'network', retryable: true }
          : { category: 'unknown', retryable: false },
        probeSMBServer: async () => ({ attempted: true, reachable: false, durationMs: 1 })
      }
    }
    return originalLoad(request, parent, isMain)
  }

  try {
    return {
      mountManager: require(modulePath).mountManager,
      calls,
      notifications,
      logs,
      probeControl
    }
  } finally {
    Module._load = originalLoad
  }
}

function toMountedShare(mount) {
  return {
    server: mount.server,
    shareName: mount.shareName,
    username: mount.username,
    mountPath: mount.mountPath,
    target: `${mount.server}/${mount.shareName}`
  }
}

function createDeferred() {
  let resolve
  const promise = new Promise(done => {
    resolve = done
  })
  return { promise, resolve }
}

async function waitForStatus(mountManager, configId, expectedStatus) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const status = mountManager.getStatus(configId)
    if (status?.status === expectedStatus) {
      return status
    }
    await new Promise(resolve => setTimeout(resolve, 1))
  }
  throw new Error(`Status for ${configId} never became ${expectedStatus}`)
}

test('refreshes every saved mount from one system mount-table read', async () => {
  const photos = createMount('photos')
  const backup = createMount('backup')
  const { mountManager, calls } = loadMountManagerWithMocks({
    mounts: [photos, backup],
    mountedShares: [{
      server: photos.server,
      shareName: photos.shareName,
      username: photos.username,
      mountPath: photos.mountPath,
      target: `${photos.server}/${photos.shareName}`
    }]
  })

  const statuses = await mountManager.refreshAllStatuses()

  assert.equal(calls.probes, 1)
  assert.equal(calls.mountedReads, 0)
  assert.equal(calls.activeChecks, 0)
  assert.deepEqual(statuses.map(status => [status.configId, status.status]), [
    ['photos', 'mounted'],
    ['backup', 'disconnected']
  ])
})

test('attempts SMB mount without requiring an ICMP reachability check', async () => {
  const photos = createMount('photos')
  const { mountManager, calls } = loadMountManagerWithMocks({
    mounts: [photos],
    reachable: false,
    mountResult: { success: true }
  })

  const result = await mountManager.mount(photos.id)

  assert.equal(result.success, true)
  assert.equal(result.diagnostics.stage, 'mount_smbfs')
  assert.equal(calls.reachabilityChecks, 0)
  assert.equal(calls.mounts, 1)
})

test('publishes command exit details and one failed network probe in diagnostics', async () => {
  const photos = createMount('photos')
  const { mountManager, logs } = loadMountManagerWithMocks({
    mounts: [photos],
    mountResult: {
      success: false,
      error: 'connection refused',
      exitCode: 61,
      signal: null
    }
  })

  const result = await mountManager.mount(photos.id)

  assert.equal(result.errorCategory, 'network')
  assert.equal(result.retryable, true)
  assert.equal(result.diagnostics.exitCode, 61)
  assert.equal(result.diagnostics.signal, null)
  assert.deepEqual(result.diagnostics.networkProbe, {
    attempted: true,
    reachable: false,
    durationMs: 1
  })
  const start = logs.find(log => log.event === 'mount.start')
  const completed = logs.find(log => log.event === 'mount.result')
  assert.equal(completed.metadata.attemptId, start.metadata.attemptId)
  assert.equal(completed.metadata.source, 'manual')
  assert.equal(completed.metadata.exitCode, 61)
  assert.equal(completed.metadata.signal, null)
  assert.equal(completed.metadata.stage, 'mount_smbfs')
  assert.equal(typeof completed.metadata.durationMs, 'number')
  assert.deepEqual(completed.metadata.networkProbe, result.diagnostics.networkProbe)
})

test('keeps credential failures correlated with the mount attempt', async () => {
  const photos = createMount('photos')
  const { mountManager, logs } = loadMountManagerWithMocks({ mounts: [photos], decryptedPassword: '' })

  const result = await mountManager.mount(photos.id, { source: 'autoRetry' })

  const start = logs.find(log => log.event === 'mount.start')
  const completed = logs.find(log => log.event === 'mount.result')
  assert.equal(result.errorCategory, 'authentication')
  assert.equal(completed.metadata.attemptId, start.metadata.attemptId)
  assert.equal(completed.metadata.source, 'autoRetry')
  assert.equal(completed.metadata.stage, 'credentials')
})

test('shows a notification after an SMB share is unmounted', async () => {
  const photos = createMount('photos', { name: 'Photos' })
  const { mountManager, notifications } = loadMountManagerWithMocks({
    mounts: [photos],
    unmountResult: { success: true }
  })

  const result = await mountManager.unmount(photos.id)

  assert.deepEqual(result, { success: true })
  assert.deepEqual(notifications, [{
    title: 'SMB Mounter',
    body: 'Photos unmounted successfully'
  }])
})

test('publishes live status changes to tray listeners', async () => {
  const photos = createMount('photos')
  const { mountManager } = loadMountManagerWithMocks({
    mounts: [photos],
    mountedShares: []
  })
  const events = []
  const unsubscribe = mountManager.onStatusesChanged(statuses => {
    events.push(statuses.map(status => [status.configId, status.status]))
  })

  await mountManager.refreshAllStatuses()
  unsubscribe()
  await mountManager.refreshAllStatuses()

  assert.deepEqual(events, [[['photos', 'disconnected']]])
})

test('keeps existing statuses when the live mount probe fails', async () => {
  const photos = createMount('photos')
  const { mountManager, probeControl } = loadMountManagerWithMocks({
    mounts: [photos],
    mountedShares: [toMountedShare(photos)]
  })

  await mountManager.refreshAllStatuses()
  assert.equal(mountManager.getStatus('photos').status, 'mounted')

  probeControl.ok = false
  probeControl.error = 'mount table unavailable'
  const result = await mountManager.probeAndRefreshAllStatuses()

  assert.equal(result.ok, false)
  assert.equal(result.error, 'mount table unavailable')
  assert.deepEqual(result.statuses.map(status => [status.configId, status.status]), [['photos', 'mounted']])
  assert.equal(mountManager.getStatus('photos').status, 'mounted')
})

test('keeps pending and error statuses until a live mount is detected', async () => {
  const photos = createMount('photos')
  const gate = createDeferred()
  const { mountManager } = loadMountManagerWithMocks({
    mounts: [photos],
    isMountActive: () => gate.promise
  })

  const pendingMount = mountManager.mount(photos.id)
  const pendingStatus = await waitForStatus(mountManager, photos.id, 'pending')
  assert.equal(pendingStatus.status, 'pending')

  const whilePending = await mountManager.refreshAllStatuses()
  assert.equal(whilePending[0].status, 'pending')

  gate.resolve(false)
  await pendingMount
  assert.equal(mountManager.getStatus(photos.id).status, 'mounted')
})

test('preserves retryable error diagnostics across status refreshes', async () => {
  const photos = createMount('photos')
  const { mountManager } = loadMountManagerWithMocks({
    mounts: [photos],
    mountedShares: [],
    mountResult: { success: false, error: 'connection refused', exitCode: 61, signal: null }
  })

  await mountManager.mount(photos.id)
  const failedStatus = mountManager.getStatus(photos.id)
  assert.equal(failedStatus.status, 'error')
  assert.equal(failedStatus.retryable, true)
  assert.equal(typeof failedStatus.diagnostics.attemptId, 'string')

  const statuses = await mountManager.refreshAllStatuses()

  assert.equal(statuses[0].status, 'error')
  assert.equal(statuses[0].retryable, true)
  assert.equal(statuses[0].errorCategory, 'network')
  assert.deepEqual(statuses[0].diagnostics, failedStatus.diagnostics)
  assert.equal(mountManager.getStatus(photos.id).status, 'error')
})

test('drops an error status and notifies tray listeners when a mount is removed', async () => {
  const photos = createMount('photos')
  const { mountManager } = loadMountManagerWithMocks({
    mounts: [photos],
    mountResult: { success: false, error: 'authentication failed' }
  })

  await mountManager.mount(photos.id)
  assert.equal(mountManager.getStatus(photos.id).status, 'error')

  const events = []
  const unsubscribe = mountManager.onStatusesChanged(statuses => {
    events.push(statuses.map(status => [status.configId, status.status]))
  })

  try {
    mountManager.removeStatus(photos.id)
  } finally {
    unsubscribe()
  }

  assert.equal(mountManager.getStatus(photos.id), undefined)
  assert.deepEqual(events, [[]])
})

test('does not write back a status after removeStatus invalidates an in-flight mount', async () => {
  const photos = createMount('photos')
  const gate = createDeferred()
  const { mountManager } = loadMountManagerWithMocks({
    mounts: [photos],
    isMountActive: () => gate.promise
  })

  const pendingMount = mountManager.mount(photos.id)
  await waitForStatus(mountManager, photos.id, 'pending')
  mountManager.removeStatus(photos.id)

  gate.resolve(false)
  const result = await pendingMount

  assert.equal(result.success, true)
  assert.equal(mountManager.getStatus(photos.id), undefined)
})

test('does not write back a status after resetStatus invalidates an in-flight mount', async () => {
  const photos = createMount('photos')
  const gate = createDeferred()
  const { mountManager } = loadMountManagerWithMocks({
    mounts: [photos],
    isMountActive: () => gate.promise
  })

  const pendingMount = mountManager.mount(photos.id)
  await waitForStatus(mountManager, photos.id, 'pending')
  mountManager.resetStatus(photos.id)

  gate.resolve(false)
  await pendingMount

  assert.notEqual(mountManager.getStatus(photos.id)?.status, 'mounted')
})

test('keeps the mounted status when unmount fails but the share is still live', async () => {
  const photos = createMount('photos')
  const { mountManager } = loadMountManagerWithMocks({
    mounts: [photos],
    mountedShares: [toMountedShare(photos)],
    unmountResult: { success: false, error: 'Resource busy' }
  })

  const result = await mountManager.unmount(photos.id)

  assert.equal(result.success, false)
  assert.equal(mountManager.getStatus(photos.id).status, 'mounted')
})

test('serializes concurrent mounts for the same share', async () => {
  const photos = createMount('photos')
  const events = []
  let active = 0
  let maxActive = 0
  const { mountManager, calls } = loadMountManagerWithMocks({
    mounts: [photos],
    mountSMB: async () => {
      active += 1
      maxActive = Math.max(maxActive, active)
      events.push('start')
      await new Promise(resolve => setTimeout(resolve, 5))
      events.push('end')
      active -= 1
      return { success: true }
    }
  })

  const results = await Promise.all([
    mountManager.mount(photos.id),
    mountManager.mount(photos.id)
  ])

  assert.deepEqual(results.map(result => result.success), [true, true])
  assert.equal(calls.mounts, 2)
  assert.equal(maxActive, 1)
  assert.deepEqual(events, ['start', 'end', 'start', 'end'])
})

test('does not overwrite an in-flight unmount with a stale mounted refresh snapshot', async () => {
  const photos = createMount('photos')
  const unmountGate = createDeferred()
  const probeGate = createDeferred()
  let firstProbe = true
  const { mountManager } = loadMountManagerWithMocks({
    mounts: [photos],
    probeMountedSMBShares: async () => {
      if (firstProbe) {
        firstProbe = false
        return probeGate.promise
      }
      return { ok: true, shares: [] }
    },
    unmountSMB: async () => unmountGate.promise
  })

  const refreshPromise = mountManager.probeAndRefreshAllStatuses()
  const unmountPromise = mountManager.unmount(photos.id)

  probeGate.resolve({ ok: true, shares: [toMountedShare(photos)] })
  await refreshPromise
  assert.notEqual(mountManager.getStatus(photos.id)?.status, 'mounted')

  unmountGate.resolve({ success: true })
  await unmountPromise
  assert.equal(mountManager.getStatus(photos.id)?.status, 'disconnected')
})
