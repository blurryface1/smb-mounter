import assert from 'node:assert/strict'
import test from 'node:test'
import {
  validateMountFormDraft,
  validateShareListDraft,
  validateDefaultMountPathDraft,
  validateCheckIntervalDraft
} from '../out-test/renderer/ui/mountFormHelpers.js'

const validDraft = {
  name: 'UNRAID',
  server: 'FNNAS.local',
  shareName: 'UNRAID',
  username: 'admin',
  password: 'secret',
  mountPath: '/Users/Shared/SMB/UNRAID',
  autoMount: false,
  autoRetry: false,
  retryInterval: 30
}

test('validateMountFormDraft accepts valid new and editing drafts', () => {
  assert.equal(validateMountFormDraft(validDraft, false), null)
  assert.equal(validateMountFormDraft({ ...validDraft, password: '' }, true), null)
})

test('validateMountFormDraft rejects invalid fields with i18n keys', () => {
  assert.equal(validateMountFormDraft({ ...validDraft, name: '   ' }, false), 'nameRequired')
  assert.equal(validateMountFormDraft({ ...validDraft, server: '' }, false), 'serverRequired')
  assert.equal(validateMountFormDraft({ ...validDraft, server: 'nas/local' }, false), 'serverInvalid')
  assert.equal(validateMountFormDraft({ ...validDraft, server: 'nas local' }, false), 'serverInvalid')
  assert.equal(validateMountFormDraft({ ...validDraft, shareName: '' }, false), 'shareNameRequired')
  assert.equal(validateMountFormDraft({ ...validDraft, shareName: 'a/b' }, false), 'shareNameInvalid')
  assert.equal(validateMountFormDraft({ ...validDraft, username: ' ' }, false), 'usernameRequired')
  assert.equal(validateMountFormDraft({ ...validDraft, password: '' }, false), 'passwordRequired')
  assert.equal(validateMountFormDraft({ ...validDraft, mountPath: '' }, false), 'mountPathRequired')
  assert.equal(validateMountFormDraft({ ...validDraft, mountPath: 'relative/path' }, false), 'mountPathInvalid')
  assert.equal(validateMountFormDraft({ ...validDraft, mountPath: '/' }, false), 'mountPathInvalid')
})

test('validateShareListDraft validates server, username, and password', () => {
  assert.equal(validateShareListDraft('', 'admin', 'secret'), 'selectServerRequired')
  assert.equal(validateShareListDraft('nas.local', '', 'secret'), 'usernameRequired')
  assert.equal(validateShareListDraft('nas.local', 'admin', ''), 'passwordRequired')
  assert.equal(validateShareListDraft('nas.local', 'admin', 'secret'), null)
})

test('validateDefaultMountPathDraft accepts absolute non-root paths and trims trailing slashes', () => {
  assert.equal(validateDefaultMountPathDraft('/Users/Shared/SMB/'), '/Users/Shared/SMB')
  assert.equal(validateDefaultMountPathDraft('  /Volumes/Data  '), '/Volumes/Data')
  assert.equal(validateDefaultMountPathDraft('/'), null)
  assert.equal(validateDefaultMountPathDraft('Users/Shared/SMB'), null)
  assert.equal(validateDefaultMountPathDraft('   '), null)
})

test('validateCheckIntervalDraft enforces integer range 5..300', () => {
  assert.equal(validateCheckIntervalDraft('5'), 5)
  assert.equal(validateCheckIntervalDraft('300'), 300)
  assert.equal(validateCheckIntervalDraft(' 45 '), 45)
  assert.equal(validateCheckIntervalDraft('4'), null)
  assert.equal(validateCheckIntervalDraft('301'), null)
  assert.equal(validateCheckIntervalDraft('12.5'), null)
  assert.equal(validateCheckIntervalDraft('abc'), null)
  assert.equal(validateCheckIntervalDraft(''), null)
})
