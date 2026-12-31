import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { collectInputs, estimateCosts, estimateTokens, formatReport } from '../src/index.mjs'

test('estimateTokens distinguishes CJK density from ASCII words', () => {
  assert.equal(estimateTokens(''), 0)
  const en = estimateTokens('Hello world this is a simple prompt')
  const zh = estimateTokens('你好世界这是一段用于测试中文计费估算的提示词内容')
  assert.ok(en >= 6 && en <= 14)
  assert.ok(zh >= 12 && zh <= 24)
})

test('estimateCosts sorts cheapest first and supports CNY and cache hit ratios', () => {
  const usd = estimateCosts(100_000, { outputTokens: 2000, currency: 'usd' })
  assert.ok(usd.length >= 5)
  assert.ok(usd[0].totalCost <= usd.at(-1).totalCost)

  const cached = estimateCosts(100_000, { outputTokens: 0, cacheHitRatio: 0.8, modelFilter: ['deepseek-chat'] })
  const uncached = estimateCosts(100_000, { outputTokens: 0, cacheHitRatio: 0, modelFilter: ['deepseek-chat'] })
  assert.ok(cached[0].inputCost < uncached[0].inputCost)

  const cny = estimateCosts(100_000, { outputTokens: 1000, currency: 'cny', modelFilter: ['deepseek-chat'] })
  assert.equal(cny[0].currency, 'CNY')
  assert.ok(cny[0].totalCost > uncached[0].totalCost)
})

test('collectInputs skips binary files and formats markdown/json reports', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'llm-cost-watch-'))
  try {
    await writeFile(join(dir, 'prompt.md'), '你好，请帮我分析这份 TypeScript 架构设计。', 'utf8')
    await writeFile(join(dir, 'raw.bin'), Buffer.from([0, 1, 2, 3, 4]))
    const files = await collectInputs([dir])
    assert.equal(files.length, 1)
    assert.equal(files[0].path, 'prompt.md')

    const estimates = estimateCosts(files[0].tokens, { outputTokens: 500 })
    const md = formatReport({ fileCount: 1, inputTokens: files[0].tokens, outputTokens: 500, bytes: files[0].bytes }, estimates, 'markdown')
    assert.match(md, /\| Model \| Provider \|/)
    const parsed = JSON.parse(formatReport({ fileCount: 1, inputTokens: files[0].tokens, outputTokens: 500, bytes: files[0].bytes }, estimates, 'json'))
    assert.equal(parsed.summary.fileCount, 1)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
