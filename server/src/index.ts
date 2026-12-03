import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPlanServer } from './app.ts'
import { createProviderFromEnv } from './providers.ts'

const here = dirname(fileURLToPath(import.meta.url))
const rootEnv = resolve(here, '../../.env')
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv)
}

const port = Number(process.env.PORT || 8787)
const host = process.env.HOST || '127.0.0.1'
const provider = createProviderFromEnv()
const server = createPlanServer({ provider })

server.listen(port, host, () => {
  console.log(
    `[hakbang-server] listening on http://${host}:${port} (provider=${provider.name}, configured=${provider.configured})`,
  )
})
