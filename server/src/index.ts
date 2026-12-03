import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { createPlanServer } from './app.ts'
import { createProviderFromEnv } from './providers.ts'

const here = dirname(fileURLToPath(import.meta.url))
const rootEnv = resolve(here, '../../.env')
const localEnv = resolve(here, '../../.env.local')
const shellEnvKeys = new Set(Object.keys(process.env))

function loadEnvFile(path: string): void {
  if (!existsSync(path)) return
  try {
    const values = parseEnv(readFileSync(path, 'utf8'))
    for (const [key, value] of Object.entries(values)) {
      // Shell-provided values win; .env.local still overrides .env.
      if (shellEnvKeys.has(key)) continue
      process.env[key] = value
    }
  } catch {
    // A malformed optional env file should not stop the server.
  }
}

// Load base config first, then let local secrets override it.
loadEnvFile(rootEnv)
loadEnvFile(localEnv)

const port = Number(process.env.PORT || 8787)
const host = process.env.HOST || '127.0.0.1'
const provider = createProviderFromEnv()
const server = createPlanServer({ provider })

server.listen(port, host, () => {
  console.log(
    `[hakbang-server] listening on http://${host}:${port} (provider=${provider.name}, configured=${provider.configured})`,
  )
})
