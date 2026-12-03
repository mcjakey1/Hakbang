import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  createDeepSeekProvider,
  createGeminiProvider,
  createNyoLabProvider,
  createProviderFromEnv,
  extractJsonObject,
} from '../src/providers.ts'

const now = new Date('2026-12-03T00:00:00.000Z')
const image = {
  name: 'brief.png',
  mimeType: 'image/png',
  kind: 'image' as const,
  content: 'data:image/png;base64,iVBORw0KGgo=',
}

const originalEnv = {
  HAKBANG_LLM_PROVIDER: process.env.HAKBANG_LLM_PROVIDER,
  DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY,
  DEEPSEEK_BASE_URL: process.env.DEEPSEEK_BASE_URL,
  DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL,
  NYOLAB_API_KEY: process.env.NYOLAB_API_KEY,
  NYOLAB_BASE_URL: process.env.NYOLAB_BASE_URL,
  NYOLAB_MODEL: process.env.NYOLAB_MODEL,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
}

afterEach(() => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

function completion(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('OpenAI-compatible providers', () => {
  it('sends DeepSeek chat + multimodal payload to the configured base URL', async () => {
    let capturedUrl = ''
    let capturedBody: Record<string, unknown> = {}
    let capturedAuth = ''
    const fakeFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input)
      capturedAuth = new Headers(init?.headers).get('Authorization') ?? ''
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>
      return completion('{"ok":true}')
    }

    const provider = createDeepSeekProvider(
      'deepseek-key',
      'deepseek-chat',
      'https://api.deepseek.com/v1',
      fakeFetch,
    )
    assert.equal(provider.configured, true)
    const result = await provider.generateRawJson({
      text: 'See the brief.',
      language: 'fil',
      now,
      signal: new AbortController().signal,
      attachments: [image],
    })

    assert.deepEqual(result, { ok: true })
    assert.equal(capturedUrl, 'https://api.deepseek.com/v1/chat/completions')
    assert.equal(capturedAuth, 'Bearer deepseek-key')
    assert.equal(capturedBody.model, 'deepseek-chat')
    const messages = capturedBody.messages as Array<{ role: string; content: unknown }>
    assert.equal(messages[0].role, 'system')
    const user = messages[1].content as Array<Record<string, unknown>>
    assert.equal(user[0].type, 'text')
    assert.ok(user.some((part) => part.type === 'image_url'))
  })

  it('fetches live models with the provider key', async () => {
    let capturedUrl = ''
    let capturedAuth = ''
    const fakeFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input)
      capturedAuth = new Headers(init?.headers).get('Authorization') ?? ''
      return new Response(
        JSON.stringify({
          data: [
            { id: 'deepseek-v4.1-flash', type: 'chat' },
            { id: 'text-embedding-3-small', type: 'embedding' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    const provider = createDeepSeekProvider(
      'deepseek-key',
      'deepseek-chat',
      'https://api.deepseek.com/v1',
      fakeFetch,
    )
    assert.ok(provider.listModels)
    const models = await provider.listModels(new AbortController().signal)

    assert.equal(capturedUrl, 'https://api.deepseek.com/v1/models')
    assert.equal(capturedAuth, 'Bearer deepseek-key')
    assert.deepEqual(models, [
      { id: 'deepseek-v4.1-flash', type: 'chat' },
      { id: 'text-embedding-3-small', type: 'embedding' },
    ])
  })

  it('supports NyoLab and requires both key and base URL', async () => {
    let capturedUrl = ''
    const fakeFetch: typeof fetch = async (input) => {
      capturedUrl = String(input)
      return completion('{"ok":true}')
    }
    const provider = createNyoLabProvider(
      'nyolab-key',
      'deepseek-v4.1-flash',
      'https://nyolab.example/v1/',
      fakeFetch,
    )
    assert.equal(provider.name, 'nyolab')
    assert.equal(provider.model, 'deepseek-v4.1-flash')
    assert.equal(provider.configured, true)
    await provider.generateRawJson({
      text: 'Brief',
      language: 'en',
      now,
      signal: new AbortController().signal,
    })
    assert.equal(capturedUrl, 'https://nyolab.example/v1/chat/completions')

    const missingBase = createNyoLabProvider('nyolab-key', 'deepseek-v4.1-flash', '')
    assert.equal(missingBase.configured, false)
  })

  it('auto-selects NyoLab before DeepSeek, and respects an explicit provider', () => {
    process.env.NYOLAB_API_KEY = 'nyolab-key'
    process.env.NYOLAB_BASE_URL = 'https://nyolab.example/v1'
    process.env.DEEPSEEK_API_KEY = 'deepseek-key'
    process.env.HAKBANG_LLM_PROVIDER = ''

    assert.equal(createProviderFromEnv().name, 'nyolab')

    process.env.HAKBANG_LLM_PROVIDER = 'deepseek'
    assert.equal(createProviderFromEnv().name, 'deepseek')
  })
})

describe('Gemini provider', () => {
  it('sends inline image data as a multimodal part', async () => {
    let capturedBody: Record<string, unknown> = {}
    const fakeFetch: typeof fetch = async (_input, init) => {
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    const provider = createGeminiProvider('gemini-key', 'gemini-2.5-flash', fakeFetch)
    const result = await provider.generateRawJson({
      text: 'See the brief.',
      language: 'tl',
      now,
      signal: new AbortController().signal,
      attachments: [image],
    })

    assert.deepEqual(result, { ok: true })
    const contents = capturedBody.contents as Array<{ parts: Array<Record<string, unknown>> }>
    assert.ok(contents[0].parts.some((part) => 'inlineData' in part))
  })
})

describe('provider response parsing', () => {
  it('extracts JSON even when the model adds prose around it', () => {
    assert.deepEqual(extractJsonObject('Here is the plan:\n{"ok":true}\nDone.'), { ok: true })
  })
})
