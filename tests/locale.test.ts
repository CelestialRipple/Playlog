import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveLocale, preference, requestLocale } from '../lib/locale.ts'
import { translations, groupLabel } from '../lib/i18n.ts'
import { duration, shortDay } from '../lib/analysis.ts'
import { documentResponse } from '../cloud/web-analytics.ts'
import type { Env } from '../cloud/runtime.ts'

test('Browser languages, regional variants and explicit overrides', () => {
  assert.equal(resolveLocale('auto', 'en-GB,en;q=0.9,zh;q=0.8'), 'en')
  assert.equal(resolveLocale('auto', 'zh-Hant-TW,en-US'), 'zh')
  assert.equal(resolveLocale('auto', 'en-US;q=0.2,zh-Hans;q=0.9'), 'zh')
  assert.equal(resolveLocale('auto', 'zh;q=0,en-US'), 'en')
  assert.equal(resolveLocale('auto', 'fr,zh-CN'), 'zh')
  assert.equal(resolveLocale('auto', 'fr-FR'), 'en')
  assert.equal(resolveLocale('auto', ''), 'zh')
  assert.equal(preference('foo-playlog-lang=zh; playlog-lang=en; test=1'), 'en')
  assert.equal(preference('playlog-lang=unknown'), 'auto')
  assert.equal(
    requestLocale(
      new Request('https://plog.test/', {
        headers: { cookie: 'playlog-lang=zh', 'accept-language': 'en' },
      }),
    ),
    'zh',
  )
})
test('Presentation changes leave filter values, names and Chinese defaults intact', () => {
  const { zh, en } = translations
  assert.equal(zh('看过'), '看过')
  assert.equal(en('看过'), 'Watched')
  assert.equal(en('未知作品'), '未知作品')
  assert.equal(en('首', 1), 'track')
  assert.equal(en('首', 2), 'tracks')
  assert.equal(zh('首', 1), '首')
  assert.equal(en('constructor'), 'constructor')
  assert.equal(groupLabel('12月', en), 'Dec')
  assert.equal(groupLabel('12月', zh), '12月')
  assert.equal(duration(75, true), '1.3 hr')
  assert.equal(shortDay('2026-02-03', true), 'Feb 3')
})
test('The Worker selects clean localized static assets without passing cookies or query parameters', async () => {
  const env = {
    ASSETS: {
      fetch(req: Request) {
        assert.equal(req.headers.get('cookie'), null)
        return new Response(req.url)
      },
    },
  } as unknown as Env
  for (const asset of ['/', '/account', '/player', '/gamecard', '/player-card']) {
    for (const choice of ['zh', 'en'] as const) {
      const req = new Request('https://plog.test/?a=b', {
        headers: { cookie: 'playlog-lang=' + choice, 'accept-language': 'zh-CN' },
      })
      const response = await documentResponse(req, env, asset, { index: false, measure: false })
      assert.equal(response.headers.get('content-language'), translations[choice].locale)
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
      assert.match(response.headers.get('vary') || '', /Accept-Language/i)
      assert.match(response.headers.get('x-robots-tag') || '', /noindex/)
      const path = choice === 'en' ? '/lang-en-' + (asset === '/' ? 'home' : asset.slice(1)) : asset
      assert.equal(await response.text(), 'https://plog.test' + path)
    }
  }
})
