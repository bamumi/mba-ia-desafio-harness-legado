import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// Evaluate Vite's client transform; minifier syntax is not part of the API contract.
const webRoot = fileURLToPath(new URL('../', import.meta.url))
const variable = 'VITE_API_URL'
const original = process.env[variable]
const scenarios = [
  ['unset uses the legacy default', undefined, 'http://localhost:4000'],
  ['explicit origin overrides the default', 'http://localhost:43210', 'http://localhost:43210'],
  ['empty origin uses the same-origin proxy', '', ''],
]

function setOrigin(value) {
  if (value === undefined) delete process.env[variable]
  else process.env[variable] = value
}

try {
  for (const [label, configured, expected] of scenarios) {
    setOrigin(configured)
    const vite = await createServer({
      root: webRoot,
      configFile: false,
      envDir: false,
      server: { middlewareMode: true, ws: false, watch: null },
    })
    try {
      const transformed = await vite.environments.client.transformRequest('/src/config/api.ts')
      assert.ok(transformed, 'Vite must transform the application API configuration')
      const { apiUrl } = await import('data:text/javascript;base64,' + Buffer.from(transformed.code).toString('base64'))
      for (const path of ['/auth/login', '/tickets/42/attachments', '/attachments/42/download']) {
        assert.equal(apiUrl(path), expected + '/api' + path, label)
      }
      console.log('PASS:', label)
    } finally {
      await vite.close()
    }
  }
} finally {
  setOrigin(original)
}
