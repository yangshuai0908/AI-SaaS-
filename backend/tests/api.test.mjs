import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const TEST_PASSWORD = 'TestPassw0rd'
const upstreamRequests = []
let baseUrl = ''
let server
let upstream
let upstreamUrl = ''
let testDir = ''
let serverErrors = ''

async function freePort() {
  const probe = createServer()
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const port = probe.address().port
  await new Promise((resolve) => probe.close(resolve))
  return port
}

async function api(requestPath, options = {}) {
  const response = await fetch(baseUrl + requestPath, {
    method: options.method || 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.cookie ? { Cookie: options.cookie } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  const text = await response.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  const setCookie = response.headers.get('set-cookie') || ''
  const match = setCookie.match(/workflow_sid=([^;]+)/)
  return {
    status: response.status,
    json,
    text,
    cookie: match ? `workflow_sid=${match[1]}` : '',
  }
}

async function register() {
  const email = `qa-${Date.now()}-${Math.random().toString(36).slice(2)}@ci.test`
  const response = await api('/auth/register', {
    method: 'POST',
    body: { email, password: TEST_PASSWORD },
  })
  assert.equal(response.status, 200, response.text)
  assert.ok(response.cookie)
  const me = await api('/auth/me', { cookie: response.cookie })
  return { email, cookie: response.cookie, userId: me.json.data.id }
}

async function saveCredentials(cookie, { apiKey, model, botName }) {
  const response = await api('/settings/credentials', {
    method: 'POST',
    cookie,
    body: {
      deepseekApiKey: apiKey,
      deepseekBaseUrl: `${upstreamUrl}/v1`,
      deepseekModel: model,
      feishuWebhookUrl: `${upstreamUrl}/feishu`,
      feishuWebhookSecret: 'dummy-sign-secret',
      feishuBotName: botName,
    },
  })
  assert.equal(response.status, 200, response.text)
}

before(async () => {
  const dataRoot = path.join(process.cwd(), 'data')
  mkdirSync(dataRoot, { recursive: true })
  testDir = mkdtempSync(path.join(dataRoot, 'test-'))

  upstream = createServer((req, res) => {
    const url = req.url || ''
    upstreamRequests.push({ url, authorization: req.headers.authorization || '' })
    if (url.startsWith('/v1/chat/completions')) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: '测试正文' } }] })}\n\n`)
      res.write('data: [DONE]\n\n')
      res.end()
      return
    }
    if (url.startsWith('/feishu')) {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ code: 0, msg: 'success' }))
      return
    }
    res.writeHead(404)
    res.end()
  })
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve))
  upstreamUrl = `http://127.0.0.1:${upstream.address().port}`

  const port = await freePort()
  baseUrl = `http://127.0.0.1:${port}/api`
  server = spawn(process.execPath, ['dist/app.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: testDir,
      MASTER_KEY: 'ci-master-key',
      BOOTSTRAP_EMAIL: 'admin@ci.test',
      BOOTSTRAP_PASSWORD: 'CiBootstrap123',
      DEEPSEEK_API_KEY: '',
      DEEPSEEK_BASE_URL: '',
      DEEPSEEK_MODEL: '',
      FEISHU_WEBHOOK_URL: '',
      FEISHU_WEBHOOK_SECRET: '',
      FEISHU_BOT_NAME: '',
      NODE_ENV: 'test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stderr.on('data', (chunk) => {
    serverErrors += chunk.toString()
  })

  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`服务启动失败：${serverErrors}`)
    try {
      const response = await fetch(`${baseUrl}/health`)
      if (response.ok) return
    } catch {
      // 等待服务监听端口
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`服务启动超时：${serverErrors}`)
})

after(async () => {
  if (server && server.exitCode === null) {
    server.kill('SIGTERM')
    await new Promise((resolve) => server.once('exit', resolve))
  }
  if (upstream) await new Promise((resolve) => upstream.close(resolve))
  if (testDir) rmSync(testDir, { recursive: true, force: true })
})

test('健康检查公开，业务接口要求登录', async () => {
  const health = await api('/health')
  assert.equal(health.status, 200)
  assert.equal(health.json.code, 0)
  const session = await api('/auth/session')
  assert.equal(session.status, 200)
  assert.equal(session.json.data.user, null)
  const overview = await api('/dashboard/overview')
  assert.equal(overview.status, 401)
})

test('注册、登录、修改密码和退出登录', async () => {
  const account = await register()

  const wrongLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: account.email, password: 'WrongPassword123' },
  })
  assert.equal(wrongLogin.status, 401)

  const changed = await api('/auth/password', {
    method: 'POST',
    cookie: account.cookie,
    body: { currentPassword: TEST_PASSWORD, newPassword: 'NewPassword123' },
  })
  assert.equal(changed.status, 200)
  const staleMe = await api('/auth/me', { cookie: account.cookie })
  assert.equal(staleMe.status, 401)

  const relogin = await api('/auth/login', {
    method: 'POST',
    body: { email: account.email, password: 'NewPassword123' },
  })
  assert.equal(relogin.status, 200)
  const logout = await api('/auth/logout', { method: 'POST', cookie: relogin.cookie })
  assert.equal(logout.status, 200)
  const loggedOutMe = await api('/auth/me', { cookie: relogin.cookie })
  assert.equal(loggedOutMe.status, 401)
})

test('密钥按账号加密存储且不回显', async () => {
  const userA = await register()
  const userB = await register()
  const secretA = 'sk-dummy-isolation-a'
  const secretB = 'sk-dummy-isolation-b'

  await saveCredentials(userA.cookie, { apiKey: secretA, model: 'model-a', botName: 'Bot A' })
  await saveCredentials(userB.cookie, { apiKey: secretB, model: 'model-b', botName: 'Bot B' })

  const statusA = await api('/settings/status', { cookie: userA.cookie })
  const statusB = await api('/settings/status', { cookie: userB.cookie })
  assert.equal(statusA.json.data.deepseek.model, 'model-a')
  assert.equal(statusB.json.data.deepseek.model, 'model-b')
  assert.equal(JSON.stringify(statusA.json).includes(secretA), false)
  assert.equal(JSON.stringify(statusB.json).includes(secretB), false)

  const db = new DatabaseSync(path.join(testDir, 'app.db'), { readOnly: true })
  try {
    const row = db.prepare('SELECT deepseek_api_key FROM credentials WHERE user_id = ?').get(userA.userId)
    assert.ok(row)
    assert.equal(row.deepseek_api_key.includes(secretA), false)
    assert.equal(row.deepseek_api_key.split('.').length, 3)
  } finally {
    db.close()
  }
})

test('生成、推送与执行记录按账号隔离', async () => {
  const userA = await register()
  const userB = await register()
  await saveCredentials(userA.cookie, { apiKey: 'sk-dummy-flow-a', model: 'model-a', botName: 'Bot A' })

  upstreamRequests.length = 0
  const generated = await api('/ai/generate', {
    method: 'POST',
    cookie: userA.cookie,
    body: {
      input: {
        docType: '通知',
        title: '测试通知',
        background: '测试背景',
        keyPoints: '测试要点',
        audience: '全体员工',
        tone: '正式',
        wordCount: 500,
      },
    },
  })
  assert.equal(generated.status, 200)
  assert.match(generated.text, /测试正文/)
  const executionId = generated.text.match(/"executionId":"([^"]+)"/)?.[1]
  assert.ok(executionId)

  const pushed = await api('/feishu/send', {
    method: 'POST',
    cookie: userA.cookie,
    body: { executionId, content: '测试正文' },
  })
  assert.equal(pushed.status, 200)
  assert.equal(pushed.json.data.success, true)

  const executionsA = await api('/executions', { cookie: userA.cookie })
  const executionsB = await api('/executions', { cookie: userB.cookie })
  assert.equal(executionsA.json.data.some((item) => item.id === executionId), true)
  assert.equal(executionsB.json.data.length, 0)
  const crossRead = await api(`/executions/${executionId}`, { cookie: userB.cookie })
  assert.equal(crossRead.status, 404)

  const chatRequest = upstreamRequests.find((item) => item.url.startsWith('/v1/chat/completions'))
  const feishuRequest = upstreamRequests.find((item) => item.url.startsWith('/feishu'))
  assert.equal(chatRequest?.authorization, 'Bearer sk-dummy-flow-a')
  assert.match(feishuRequest?.url ?? '', /timestamp=/)
  assert.match(feishuRequest?.url ?? '', /sign=/)
})
