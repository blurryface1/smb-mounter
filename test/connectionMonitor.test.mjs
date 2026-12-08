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
    ...overrides
  }
}

function loadConnectionMonitorWithMocks({ mounts, statuses, probeResult }) {
  const modulePath = require.resolve('../out-test/core/connectionMonitor.js')
  const originalLoad = Module._load
  const mountCalls = []
  const retryCalls = []
  const probeCalls = { count: 0 }
  const refreshCalls = {
    single: 0,
    all: 0
  }
  const mountManager = {
    refreshStatus: async (mount) => {
      refreshCalls.single += 1
      return statuses.get(mount.id)
    },
    refreshAllStatuses: async () => {
      refreshCalls.all += 1
      return Array.from(statuses.values())
    },
    mount: async (id, options) => {
      mountCalls.push({ id, options })
      return { success: true }
    },
    retryMount: async (id, options) => {
      retryCalls.push({ id, options })
      return { success: true }
    }
  }

  if (probeResult) {
    mountManager.probeAndRefreshAllStatuses = async () => {
      probeCalls.count += 1
      return probeResult
    }
  }

  delete require.cache[modulePath]
  Module._load = (request, parent, isMain) => {
    if (request === './configStore') {
      return {
        getMounts: () => mounts,
        getSettings: () => ({ checkInterval: 30 })
      }
    }
    if (request === './mountManager') return { mountManager }
    if (request === './diagnosticLogger') return { diagnosticLog: async () => undefined }
    return originalLoad(request, parent, isMain)
  }

  try {
    return {
      connectionMonitor: require(modulePath).connectionMonitor,
      mountCalls,
      retryCalls,
      probeCalls,
      refreshCalls
    }
  } finally {
    Module._load = originalLoad
  }
}

test('starts by mounting disconnected shares with autoMount enabled', async () => {
  const autoMount = createMount('auto', { autoMount: true })
  const manual = createMount('manual')
  const statuses = new Map([
    ['auto', { configId: 'auto', status: 'disconnected', lastChecked: 1, retryCount: 0 }],
    ['manual', { configId: 'manual', status: 'disconnected', lastChecked: 1, retryCount: 0 }]
  ])
  const { connectionMonitor, mountCalls } = loadConnectionMonitorWithMocks({
    mounts: [autoMount, manual],
    statuses
  })

  try {
    await connectionMonitor.start()
  } finally {
    connectionMonitor.stop()
  }

  assert.deepEqual(mountCalls, [{
    id: 'auto',
    options: {
      source: 'autoMount',
      openSystemAutomountInFinder: false
    }
  }])
})

test('checks auto-mount candidates from one batched status refresh', async () => {
  const photos = createMount('photos', { autoMount: true })
  const backup = createMount('backup', { autoMount: true })
  const statuses = new Map([
    ['photos', { configId: 'photos', status: 'mounted', lastChecked: 1, retryCount: 0 }],
    ['backup', { configId: 'backup', status: 'mounted', lastChecked: 1, retryCount: 0 }]
  ])
  const { connectionMonitor, refreshCalls } = loadConnectionMonitorWithMocks({
    mounts: [photos, backup],
    statuses
  })

  await connectionMonitor.checkAndRemount()

  assert.deepEqual(refreshCalls, { single: 0, all: 1 })
})

test('keeps startup auto-mount and connection auto-retry semantics independent', async () => {
  const autoMount = createMount('auto-mount', { autoMount: true })
  const autoRetry = createMount('auto-retry', { autoRetry: true })
  const manual = createMount('manual')
  const statuses = new Map([autoMount, autoRetry, manual].map(mount => [
    mount.id,
    { configId: mount.id, status: 'disconnected', lastChecked: 1, retryCount: 0 }
  ]))
  const { connectionMonitor, mountCalls, retryCalls } = loadConnectionMonitorWithMocks({
    mounts: [autoMount, autoRetry, manual],
    statuses
  })

  try {
    await connectionMonitor.start()
  } finally {
    connectionMonitor.stop()
  }

  assert.deepEqual(mountCalls, [{
    id: autoMount.id,
    options: { source: 'autoMount', openSystemAutomountInFinder: false }
  }])
  assert.deepEqual(retryCalls, [{
    id: autoRetry.id,
    options: { source: 'autoRetry', openSystemAutomountInFinder: false }
  }])
})

test('skips every auto action when the batched status probe fails', async () => {
  const autoMount = createMount('auto-mount', { autoMount: true })
  const autoRetry = createMount('auto-retry', { autoRetry: true })
  const both = createMount('both', { autoMount: true, autoRetry: true })
  const statuses = new Map([autoMount, autoRetry, both].map(mount => [
    mount.id,
    { configId: mount.id, status: 'disconnected', lastChecked: 1, retryCount: 0 }
  ]))
  const { connectionMonitor, mountCalls, retryCalls, probeCalls } = loadConnectionMonitorWithMocks({
    mounts: [autoMount, autoRetry, both],
    statuses,
    probeResult: { ok: false, statuses: Array.from(statuses.values()), error: 'mount table unavailable' }
  })

  try {
    await connectionMonitor.start()
  } finally {
    connectionMonitor.stop()
  }

  await connectionMonitor.checkAllMounts()
  await connectionMonitor.checkAndRemount()

  assert.equal(probeCalls.count, 3)
  assert.deepEqual(mountCalls, [])
  assert.deepEqual(retryCalls, [])
})

test('only auto-retries errors that are explicitly retryable', async () => {
  const retryable = createMount('retryable', { autoRetry: true })
  const fatal = createMount('fatal', { autoRetry: true })
  const statuses = new Map([
    ['retryable', {
      configId: 'retryable',
      status: 'error',
      lastChecked: 1,
      retryCount: 1,
      retryable: true,
      errorCategory: 'network'
    }],
    ['fatal', {
      configId: 'fatal',
      status: 'error',
      lastChecked: 1,
      retryCount: 1,
      retryable: false,
      errorCategory: 'authentication'
    }]
  ])
  const { connectionMonitor, retryCalls } = loadConnectionMonitorWithMocks({
    mounts: [retryable, fatal],
    statuses
  })

  await connectionMonitor.checkAllMounts()

  assert.deepEqual(retryCalls, [{
    id: 'retryable',
    options: { source: 'autoRetry', openSystemAutomountInFinder: false }
  }])
})

test('runs a single startup batch refresh for isolated auto-mount and auto-retry flags', async () => {
  const onlyAutoMount = createMount('only-auto-mount', { autoMount: true })
  const onlyAutoRetry = createMount('only-auto-retry', { autoRetry: true })
  const both = createMount('both', { autoMount: true, autoRetry: true })
  const mounted = createMount('mounted', { autoMount: true, autoRetry: true })
  const statuses = new Map([
    ['only-auto-mount', { configId: 'only-auto-mount', status: 'disconnected', lastChecked: 1, retryCount: 0 }],
    ['only-auto-retry', { configId: 'only-auto-retry', status: 'disconnected', lastChecked: 1, retryCount: 0 }],
    ['both', { configId: 'both', status: 'disconnected', lastChecked: 1, retryCount: 0 }],
    ['mounted', { configId: 'mounted', status: 'mounted', lastChecked: 1, retryCount: 0 }]
  ])
  const { connectionMonitor, mountCalls, retryCalls, probeCalls } = loadConnectionMonitorWithMocks({
    mounts: [onlyAutoMount, onlyAutoRetry, both, mounted],
    statuses,
    probeResult: { ok: true, statuses: Array.from(statuses.values()) }
  })

  try {
    await connectionMonitor.start()
  } finally {
    connectionMonitor.stop()
  }

  assert.equal(probeCalls.count, 1)
  assert.deepEqual(mountCalls.map(call => call.id), ['only-auto-mount', 'both'])
  assert.deepEqual(retryCalls.map(call => call.id), ['only-auto-retry'])
})
