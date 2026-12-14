import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pageCounter, publicView } from '../lib/web-analytics.ts'

test('统计标签只提取公开站点参数，支持 Umami Cloud、自托管及 Plausible', () => {
  const cloud = pageCounter(
    '<script defer src="https://cloud.umami.is/script.js" data-website-id="demo-1"></script>',
  )
  assert.equal(cloud.endpoint, 'https://gateway.umami.is/api/send')
  const self = pageCounter(
    "<script async\n src='https://analytics.example.com/script.js' data-website-id='demo-2' data-host-url='https://events.example.com/stats/' data-domains='site.example.com, play.example.com'></script>",
  )
  assert.deepEqual(self, {
    provider: 'Umami',
    site: 'demo-2',
    endpoint: 'https://events.example.com/stats/api/send',
    domains: ['site.example.com', 'play.example.com'],
  })
  assert.deepEqual(
    pageCounter(
      '<script defer src="https://plausible.io/js/script.js" data-domain="site.example.com"></script>',
    ),
    { provider: 'Plausible', site: 'site.example.com', endpoint: 'https://plausible.io/api/event' },
  )
  for (const code of [
    '<script>inline()</script>',
    '<script src="https://example.org/c.js" onload="bad()" data-website-id="site"></script>',
    '<script data-website-id="abc" src="http://example.org/demo.js"></script>',
    '<script src="https://127.0.0.1/demo.js" data-website-id="demo"></script>',
    '<script src="https://example.org/demo.js?token=private" data-domain="example.com"></script>',
    '<script src="https://example.org/demo.js" data-website-id="demo"></script><script src="x"></script>',
  ])
    assert.throws(() => pageCounter(code))
})

test('统计页面按栏目归类，忽略身份、授权页和原始哈希', () => {
  assert.equal(publicView('/account', '#admin'), undefined)
  assert.equal(publicView('/api/account', '#games'), undefined)
  assert.equal(publicView('/u/myplayer', '#movies-wish')?.url, '/player#movies')
  assert.equal(publicView('/u/myplayer/gamecard', '#private')?.url, '/player/gamecard')
  assert.equal(publicView('/', '#games-steam')?.url, '/#games')
  assert.equal(publicView('/', '#unrecognised-secret')?.url, '/')
})
