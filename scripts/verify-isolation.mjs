import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const [frontA, uploadsA, frontB, uploadsB] = process.argv.slice(2)
assert(frontA && uploadsA && frontB && uploadsB,
  'Uso: node scripts/verify-isolation.mjs <front-a> <anexos-a> <front-b> <anexos-b>')
function localOrigin(value) {
  const url = new URL(value)
  assert.equal(url.protocol, 'http:')
  assert(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  assert.equal(url.pathname, '/')
  assert(!url.username && !url.password && !url.search && !url.hash)
  return url.origin
}
const a = localOrigin(frontA)
const b = localOrigin(frontB)
assert.notEqual(a, b, 'Os frontends compartilham o endereço')
const folderA = await realpath(uploadsA)
const folderB = await realpath(uploadsB)
assert.notEqual(folderA, folderB, 'Os frontends compartilham a pasta de anexos')

async function request(origin, path, { method = 'GET', token, json, form, expected = 200 } = {}) {
  const response = await fetch(new URL(path, origin), {
    method,
    signal: AbortSignal.timeout(5000),
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(json ? { 'Content-Type': 'application/json' } : {}),
    },
    body: json ? JSON.stringify(json) : form,
  })
  assert.equal(response.status, expected, method + ' ' + path + ' em ' + origin)
  return response.json()
}
async function openCopy(origin) {
  const page = await fetch(origin, { signal: AbortSignal.timeout(5000) })
  assert(page.ok && page.headers.get('content-type')?.includes('text/html'))
  const login = await request(origin, '/api/auth/login', {
    method: 'POST',
    json: { email: 'cliente@balcao.dev', password: 'Cliente@123' },
  })
  assert(login.token && login.user?.id)
  return login
}
async function triage(origin, token, id) {
  const deadline = Date.now() + 15_000
  do {
    const ticket = await request(origin, '/api/tickets/' + id, { token })
    assert.notEqual(ticket.triageStatus, 'failed')
    if (ticket.triageStatus === 'done') {
      assert.equal(ticket.category, 'billing')
      assert.equal(ticket.priority, 'urgent')
      return
    }
    await delay(250)
  } while (Date.now() < deadline)
  throw Error('Triagem excedeu 15 segundos em ' + origin)
}
async function ticket(origin, token, label) {
  return request(origin, '/api/tickets', {
    method: 'POST', token, expected: 201,
    json: { title: 'Fatura em dobro, urgente ' + label, description: 'Paguei duas vezes a mesma fatura.' },
  })
}
const [loginA, loginB] = await Promise.all([openCopy(a), openCopy(b)])
assert.notEqual(loginA.user.id, loginB.user.id, 'As contas seed apontam para a mesma base')
const id = randomUUID()
const [ticketA, ticketB] = await Promise.all([ticket(a, loginA.token, id + '-a'), ticket(b, loginB.token, id + '-b')])
await Promise.all([triage(a, loginA.token, ticketA.id), triage(b, loginB.token, ticketB.id)])
for (const [origin, token, other] of [[a, loginA.token, ticketB], [b, loginB.token, ticketA]]) {
  const { items } = await request(origin, '/api/tickets', { token })
  assert(items.every((item) => item.id !== other.id), 'Chamado de outra cópia apareceu na listagem')
  await request(origin, '/api/tickets/' + other.id, { token, expected: 404 })
}
const form = new FormData()
form.append('file', new Blob([id], { type: 'text/plain' }), 'verificacao-local.txt')
const attachment = await request(a, '/api/tickets/' + ticketA.id + '/attachments', {
  method: 'POST', token: loginA.token, expected: 201, form,
})
assert.match(attachment.storedName, /^[a-z0-9-]+\.txt$/i)
assert.equal(await readFile(join(folderA, attachment.storedName), 'utf8'), id)
await assert.rejects(readFile(join(folderB, attachment.storedName)), { code: 'ENOENT' })
console.log('Duas cópias: HTML, login via frontend, dados, triagem e anexos isolados.')
