import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  classifyMountError,
  probeSMBServer,
  redactSensitiveText
} = require('../out-test/core/mountDiagnostics.js')

test('classifies only contextual mount_smbfs not-found errors as missing shares', () => {
  assert.deepEqual(
    classifyMountError('mount_smbfs: mount error: No such file or directory'),
    { category: 'share-not-found', retryable: false }
  )
  assert.deepEqual(
    classifyMountError('open local file failed: No such file or directory'),
    { category: 'unknown', retryable: false }
  )
  assert.deepEqual(
    classifyMountError('Failed to create mount directory: EACCES'),
    { category: 'mount-directory', retryable: false }
  )
})

test('keeps unknown error -1 unknown instead of inferring an authentication failure', () => {
  assert.deepEqual(classifyMountError('mount_smbfs: Unknown error: -1'), {
    category: 'unknown',
    retryable: false
  })
})

test('distinguishes explicit network, authentication, and timeout failures', () => {
  const cases = [
    ['mount_smbfs: server connection failed: Connection refused', 'network', true],
    ['mount_smbfs: Authentication error', 'authentication', false],
    ['Command timed out after 15000 ms', 'timeout', true]
  ]
  for (const [error, category, retryable] of cases) {
    assert.deepEqual(classifyMountError(error), { category, retryable })
  }
})

test('classifies explicit local directory failures without treating generic permission errors as credentials', () => {
  assert.deepEqual(classifyMountError('mkdir /Volumes/files: Permission denied'), {
    category: 'mount-directory',
    retryable: false
  })
  assert.deepEqual(classifyMountError('mount_smbfs: Permission denied'), {
    category: 'unknown',
    retryable: false
  })
})

test('redacts plaintext, encoded, and URL credentials from command output', () => {
  const password = 'p@ ss'
  const output = 'mounted //user:p%40%20ss@nas.local/share with p@ ss'
  const redacted = redactSensitiveText(output, password)

  assert.equal(redacted.includes(password), false)
  assert.equal(redacted.includes(encodeURIComponent(password)), false)
  assert.equal(redacted.includes('//user:'), false)
})

test('records a successful bounded SMB port probe without making it a mount prerequisite', async () => {
  const socket = new EventEmitter()
  socket.destroy = () => undefined
  let target
  const result = await probeSMBServer('nas.local', {
    timeoutMs: 20,
    connect: options => {
      target = options
      queueMicrotask(() => socket.emit('connect'))
      return socket
    }
  })

  assert.deepEqual(target, { host: 'nas.local', port: 445 })
  assert.equal(result.attempted, true)
  assert.equal(result.reachable, true)
})

test('records bounded SMB probe timeout and connection errors', async () => {
  const timeoutSocket = new EventEmitter()
  timeoutSocket.destroy = () => undefined
  const timeoutResult = await probeSMBServer('nas.local', {
    timeoutMs: 1,
    connect: () => timeoutSocket
  })
  const errorSocket = new EventEmitter()
  errorSocket.destroy = () => undefined
  const errorResult = await probeSMBServer('nas.local', {
    timeoutMs: 20,
    connect: () => {
      queueMicrotask(() => errorSocket.emit('error', new Error('connection refused')))
      return errorSocket
    }
  })

  assert.equal(timeoutResult.reachable, false)
  assert.match(timeoutResult.error, /timed out after 1 ms/)
  assert.equal(errorResult.reachable, false)
  assert.equal(errorResult.error, 'connection refused')
})
