import assert from 'node:assert/strict'
import { isRuleAllowed, getMcOs, getArch } from '../src/main/services/minecraftRules.ts'

function test(name, fn) {
  try { fn(); console.log('OK  -', name) } catch (e) { console.error('FAIL-', name); console.error(e); process.exitCode = 1 }
}

test('no rules means allowed', () => {
  assert.equal(isRuleAllowed(undefined), true)
  assert.equal(isRuleAllowed([]), true)
})

test('allow rule for current os', () => {
  const os = getMcOs()
  assert.equal(isRuleAllowed([{ action: 'allow', os: { name: os } }]), true)
})

test('disallow rule for different os', () => {
  const os = getMcOs()
  const other = os === 'windows' ? 'linux' : 'windows'
  assert.equal(isRuleAllowed([{ action: 'allow', os: { name: other } }]), false)
})

test('allow then disallow for current os', () => {
  const os = getMcOs()
  const rules = [
    { action: 'allow' },
    { action: 'disallow', os: { name: os } }
  ]
  assert.equal(isRuleAllowed(rules), false)
})

test('feature rule requires matching feature', () => {
  const rules = [{ action: 'allow', features: { has_custom_resolution: true } }]
  assert.equal(isRuleAllowed(rules, { has_custom_resolution: true }), true)
  assert.equal(isRuleAllowed(rules, { has_custom_resolution: false }), false)
})

test('arch is known', () => {
  assert.ok(['x64', 'arm64', 'x86'].includes(getArch()))
})

console.log('Done.')
