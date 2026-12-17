import os from 'os'

export type MCOS = 'windows' | 'osx' | 'linux'

export function getMcOs(): MCOS {
  if (process.platform === 'win32') return 'windows'
  if (process.platform === 'darwin') return 'osx'
  return 'linux'
}

export function getArch(): 'x86' | 'x64' | 'arm64' {
  if (process.arch === 'x64') return 'x64'
  if (process.arch === 'arm64') return 'arm64'
  return 'x86'
}

export function matchOsRule(ruleOs: any): boolean {
  if (!ruleOs) return true
  const name = getMcOs()
  if (ruleOs.name && ruleOs.name !== name) return false
  if (ruleOs.arch && ruleOs.arch !== getArch()) return false
  // version regex is rare; skip strict matching
  return true
}

export function isRuleAllowed(rules: any[] | undefined, features: Record<string, boolean> = {}): boolean {
  if (!rules || rules.length === 0) return true
  // Minecraft rule evaluation: last matching rule wins; default disallow if any rules exist? 
  // Vanilla behavior: start with disallow when rules present, then apply.
  let allowed = false
  for (const rule of rules) {
    let matches = true
    if (rule.os) matches = matches && matchOsRule(rule.os)
    if (rule.features) {
      for (const [k, v] of Object.entries(rule.features)) {
        if (!!features[k] !== !!v) { matches = false; break }
      }
    }
    if (matches) allowed = rule.action === 'allow'
  }
  return allowed
}

export function normalizePathForClasspath(p: string): string {
  return p.replace(/\//g, '\\')
}

export function currentNativesKey(): string {
  const osName = getMcOs()
  const arch = getArch()
  if (osName === 'windows') return arch === 'x64' ? 'natives-windows' : 'natives-windows-x86'
  if (osName === 'osx') return arch === 'arm64' ? 'natives-macos-arm64' : 'natives-macos'
  // linux
  return arch === 'arm64' ? 'natives-linux-arm64' : 'natives-linux'
}

export function resolveLibraryNatives(library: any): string | null {
  if (!library.natives) return null
  const osName = getMcOs()
  const arch = getArch()
  let key = library.natives[osName]
  if (!key) return null
  key = key.replace('${arch}', arch === 'x64' ? '64' : '32')
  return key
}

export function isLibraryAllowed(library: any): boolean {
  return isRuleAllowed(library.rules)
}

export function replaceArgTemplates(input: string, vars: Record<string, string>): string {
  return input.replace(/\$\{([^}]+)\}/g, (_, k) => vars[k] ?? `\${${k}}`)
}
