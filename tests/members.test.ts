import { testCurrent } from './app-storage.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bundle } from '../cloud/bundle.ts'
import { captchaAnswer } from '../cloud/captcha.ts'
import type { Env } from '../cloud/runtime.ts'
import { digest, seal } from '../cloud/secure.ts'
import { keyFor } from '../cloud/runtime.ts'
import { pileKey } from '../cloud/pile-key.ts'
import { passwordProof } from '../lib/password-proof.ts'
import { registrationNoticeVersion, invitationFile } from '../lib/registration.ts'
import { initialProfile } from '../lib/gamecard.ts'

// Exercise the same bundle and schema as the Worker. Only D1 transport, network and sockets are fake.
test('Cloud accounts, one-time codes, per-user cache, grants and session revocation', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'playlog-members-'))
  const sql = new DatabaseSync(':memory:')
  t.after(() => {
    sql.close()
    rmSync(dir, { recursive: true, force: true })
  })
  sql.exec(readFileSync('cloud/migrations/0001_shelf.sql', 'utf8'))
  const schema = readFileSync('cloud/migrations/0002_members.sql', 'utf8')
  sql.exec(schema)
  sql.exec(schema)
  sql.exec(readFileSync('cloud/migrations/0004_achievements.sql', 'utf8'))
  sql.exec(readFileSync('cloud/migrations/0003_passwords.sql', 'utf8'))
  let onCatalogRead: (() => void) | undefined
  const DB = {
    prepare(q: string) {
      const stmt = sql.prepare(q)
      let args: (number | string)[] = []
      return {
        bind(...values: (number | string)[]) {
          args = values
          return this
        },
        async first() {
          return stmt.get(...args) ?? null
        },
        async all() {
          if (args.some((k) => String(k).startsWith('games-steam-'))) onCatalogRead?.()
          return { results: stmt.all(...args) }
        },
        async run() {
          return stmt.run(...args)
        },
      }
    },
  }
  const file = join(dir, 'worker.mjs')
  await bundle(
    {
      feeds: [
        {
          platform: 'steam',
          configured: true,
          history: [{ id: 'steam-1', name: 'Owner Only', platform: 'steam', kind: 'game' }],
        },
      ],
      douban: { movies: [] },
      music: {
        tracks: [
          {
            kind: 'song',
            id: 'song-' + '0'.repeat(32),
            name: 'Private recording',
            artist: 'Owner',
            album: '',
            date: '2024-01-01T00:00:00.000Z',
            duration: 12,
          },
        ],
      },
    },
    file,
  )
  writeFileSync(file, readFileSync(file, 'utf8').replaceAll('cloudflare:sockets', './socket.mjs'))
  writeFileSync(
    join(dir, 'socket.mjs'),
    `
 export const mailbox=[]
 export let fail=false
 export function rejectMail(v){fail=v}
 export function connect(_,options){
 if(fail===true)throw Error()
 if(options.secureTransport!=='on')throw Error()
 let push
 return {
 readable:new ReadableStream({start(c){push=s=>c.enqueue(new TextEncoder().encode(s+'\\r\\n'));push('220 ready')}}),
 writable:new WritableStream({write(bytes){
 const line=new TextDecoder().decode(bytes)
 if(fail==='login'&&line.startsWith('AUTH'))push('535 rejected mock-private-value')
 else if(fail==='from'&&line.startsWith('MAIL FROM'))push('553 rejected owner@example.org')
 else if(line.startsWith('EHLO'))push('250-smtp\\r\\n250 AUTH PLAIN')
 else if(line.startsWith('AUTH PLAIN '))push('235 ok')
 else if(line.startsWith('DATA'))push('354 send')
 else{if(line.startsWith('From:'))mailbox.push(Buffer.from(line.split('\\r\\n\\r\\n')[1],'base64').toString());push('250 accepted')}
 }}),async close(){}
 }
 }`,
  )
  const { default: worker, CurrentApp } = await import(file)
  const { mailbox, rejectMail } = await import(join(dir, 'socket.mjs'))
  const env = {
    DB,
    SESSION_KEY: 'a'.repeat(64),
    ASSETS: { fetch: (r: Request) => new Response(new URL(r.url).pathname) },
    CURRENT: testCurrent(CurrentApp),
    PLATFORMS: JSON.stringify({ steam: { id: '76561111111111111', secret: 'b'.repeat(32) } }),
  }
  let upstream = 0,
    historyCalls = 0
  const trophy = (id: string, hiddenFlag = false) => ({
    npCommunicationId: id,
    trophyTitleName: 'Trophy ' + id,
    hiddenFlag,
    trophyTitlePlatform: 'PSVITA',
    definedTrophies: { bronze: 8 },
    earnedTrophies: { bronze: 2 },
  })
  let rateLimited = true
  let forecasts = 0
  let duringWeather: (() => Promise<unknown>) | undefined
  t.mock.method(globalThis, 'fetch', async (input: URL, init: RequestInit) => {
    const url = new URL(input)
    if (url.hostname === 'api.open-meteo.com') {
      forecasts++
      assert.equal(url.searchParams.get('latitude'), '51.5')
      assert.equal(url.searchParams.get('longitude'), '-0.1')
      assert.equal(init.credentials, 'omit')
      assert.equal(init.headers, undefined)
      await duringWeather?.()
      return Response.json({
        latitude: 51.5, timezone: 'Europe/London',
        current: { weather_code: 63, is_day: 1 },
        daily: { sunrise: [null], sunset: [null] },
      })
    }
    if (
      url.href === 'https://image.api.playstation.com/print?w=128&h=128' &&
      init.credentials === 'omit' &&
      !init.headers
    )
      return new Response('art', { headers: { 'Content-Type': 'image/jpeg' } })
    if (url.pathname.endsWith('/oauth/token'))
      return Response.json({
        access_token: 'test-only',
        refresh_token: 'test-rotated',
        expires_in: 3600,
      })
    if (url.pathname.endsWith('/titles/trophyTitles'))
      return Response.json({ titles: [{ npTitleId: 'A', trophyTitles: [trophy('NPWR1')] }] })
    if (url.pathname.endsWith('/trophyTitles')) {
      if (url.searchParams.get('offset') === '2')
        return Response.json({
          totalItemCount: 4,
          trophyTitles: [trophy('NPWR3', true), trophy('NPWR4')],
        })
      return Response.json({
        totalItemCount: 4,
        nextOffset: 2,
        trophyTitles: [trophy('NPWR1'), trophy('NPWR2')],
      })
    }
    if (url.pathname.includes('/achievements/title/')) {
      if (rateLimited) return new Response('', { status: 429 })
      return Response.json({
        content: { achievements: [{ isUnlocked: true }], pagingInfo: { totalRecords: 8 } },
      })
    }
    if (String(input).includes('/GetOwnedGames/')) {
      if (new Headers(init.headers).get('x-webapi-key') === 'b'.repeat(32))
        throw Error('upstream offline')
      historyCalls++
      return Response.json({ response: { game_count: 0 } })
    }
    if (!String(input).includes('/GetPlayerSummaries/')) throw Error('offline')
    upstream++
    return Response.json({ response: { players: [{ personastate: 0 }] } })
  })
  const tasks: Promise<unknown>[] = []
  const origin = 'https://plog.example.org'
  const run = (path: string, cookie = '', data?: unknown, headers = {}) =>
    worker.fetch(
      new Request(origin + path, {
        method: data ? 'POST' : 'GET',
        headers: {
          origin,
          cookie,
          'Content-Type': 'application/json',
          'X-Playlog': '1',
          ...headers,
        },
        body: data ? JSON.stringify(data) : undefined,
      }),
      env,
      { waitUntil: (p: Promise<unknown>) => tasks.push(p) },
    ) as Promise<Response>
  const get = async (path: string, cookie = '') => (await run(path, cookie)).json()
  const post = async (data: unknown, cookie = '', expected = 200) => {
    const res = await run('/api/account', cookie, data)
    assert.equal(res.status, expected, await res.clone().text())
    return res
  }
  const challenge = async (mode: string, cookie = '') => {
    const picture = await (await post({ action: 'picture', mode }, cookie)).json()
    assert.deepEqual(Object.keys(picture).sort(), ['challenge', 'image'])
    assert.match(picture.image, /^data:image\/png;base64,iVBOR/)
    return {
      challenge: picture.challenge,
      answer: captchaAnswer(env as unknown as Env, picture.challenge).toLowerCase(),
    }
  }
  const send = async (params: { mode: string }, cookie = '', expected = 200) =>
    post({ ...params, action: 'send', ...(await challenge(params.mode, cookie)) }, cookie, expected)
  const session = (r: Response) => {
    const header = r.headers.get('set-cookie') || ''
    assert.match(header, /^__Host-playlog=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax/)
    return header.split(';')[0]
  }
  const code = () => mailbox.at(-1).match(/[A-F0-9]{8}/)[0]
  const reg = {
    mode: 'register',
    noticeVersion: registrationNoticeVersion,
    id: 'alice',
    email: 'person@example.org',
    invite: 'sample-phrase',
  }
  assert.deepEqual(await get('/api/account'), {
    open: false,
    invite: false,
    mailReady: false,
    method: 'password',
  })
  await send(reg, '', 403)
  await post({ action: 'policy', open: true }, '', 401)
  assert.equal(
    (
      await run(
        '/api/account',
        '',
        { action: 'bootstrap' },
        { origin: 'https://other.example.org' },
      )
    ).status,
    403,
  )
  sql
    .prepare("INSERT INTO tickets VALUES('bootstrap',?,?,0)")
    .run(digest('first-code'), Date.now() + 60000)
  const bootstrap = { action: 'bootstrap', code: 'first-code' }
  const root = session(await post(bootstrap))
  await post(bootstrap, '', 401)
  assert.equal((await run('/', root)).headers.get('location'), '/account#security')
  const setup = await get('/api/account', root)
  assert.equal(setup.user.setup, true)
  assert.equal(setup.admin, undefined)
  await post({ action: 'policy', open: true }, root, 403)
  const adminProof = await passwordProof('owner', 'test-only-root-password')
  await post({ action: 'change-password', proof: adminProof }, root)
  assert.equal((await run('/', root)).headers.get('location'), '/u/owner')
  assert.equal((await get('/api/account', root)).user.hasPassword, true)
  await post({ action: 'policy', method: 'email', open: true }, root, 400)
  const pwPolicy = {
    action: 'policy',
    method: 'password',
    open: true,
    invite: true,
    inviteKey: 'one-chance',
  }
  await post(pwPolicy, root)
  const inviteUrl = 'https://example.org/receive#invite'
  for (const link of [
    'javascript:void(0)',
    'http://example.org/',
    'https://' + ['user', 'pass'].join(':') + '@example.org',
    '//example.org',
  ])
    await post({ ...pwPolicy, inviteUrl: link }, root, 400)
  await post({ ...pwPolicy, inviteUrl }, root)
  assert.equal((await get('/api/account')).inviteUrl, inviteUrl)
  await post({ ...pwPolicy, invite: false }, root)
  assert.equal((await get('/api/account')).inviteUrl, undefined)
  assert.equal((await get('/api/account', root)).admin.inviteUrl, inviteUrl)
  await post({ ...pwPolicy, open: false }, root)
  assert.equal((await get('/api/account')).inviteUrl, undefined)
  await post({ ...pwPolicy, inviteUrl: '' }, root)
  assert.equal((await get('/api/account')).inviteUrl, undefined)
  const byPassword = async (mode: string, id: string, proof: string, expected = 200, invite = '') =>
    post(
      {
        action: 'password',
        mode,
        id,
        proof,
        invite,
        noticeVersion: mode === 'register' ? registrationNoticeVersion : undefined,
        ...(await challenge('password-' + mode)),
      },
      '',
      expected,
    )
  const proof = await passwordProof('maria', 'test-only-user-password')
  await byPassword('register', 'maria', proof, 403, 'not-authorized')
  const maria = session(await byPassword('register', 'maria', proof, 200, 'one-chance'))
  assert.equal((await get('/api/account', maria)).user.email, null)
  assert.equal((await (await post({ action: 'apply', feature: 'api' }, maria)).json()).queued, true)
  await post({ action: 'manage', id: 'maria', feature: 'api', enabled: false }, root)
  await byPassword('register', 'marie', proof, 403, 'one-chance')
  await byPassword('login', 'maria', adminProof, 401)
  const second = session(await byPassword('login', 'maria', proof))
  const replacement = await passwordProof('maria', 'only-for-the-unit-test')
  await post({ action: 'change-password', proof: replacement }, maria, 401)
  await post({ action: 'change-password', proof: replacement, oldProof: proof }, maria)
  assert.equal((await get('/api/account', second)).user, undefined)
  await byPassword('login', 'maria', proof, 401)
  await byPassword('login', 'maria', replacement)
  assert.ok(!JSON.stringify(sql.prepare('SELECT password_hash FROM members').all()).includes(proof))
  assert.ok(!JSON.stringify(await get('/api/account', root)).includes('password_hash'))
  await post({ ...pwPolicy, open: false }, root)
  await byPassword('register', 'otheruser', proof, 403)
  sql.exec("DELETE FROM tickets WHERE k LIKE 'limit:%'")
  const bind = { mode: 'bind', email: 'owner@example.org' }
  await post(
    {
      action: 'smtp',
      host: 'smtp.example.org',
      port: 465,
      from: bind.email,
      username: 'mail',
      password: 'mock-private-value',
    },
    root,
  )
  const testSMTP = {
    action: 'test-smtp',
    host: 'smtp.example.org',
    port: 465,
    username: 'mail',
    password: '',
    from: bind.email,
  }
  await post(testSMTP, '', 401)
  await post(testSMTP, root)
  rejectMail('login')
  const authError = await (await post(testSMTP, root, 503)).text()
  assert.match(authError, /535/)
  assert.doesNotMatch(authError, /mock-private-value/)
  rejectMail('from')
  const senderError = await (await post(testSMTP, root, 503)).text()
  assert.match(senderError, /发件地址.+553/)
  assert.doesNotMatch(senderError, /owner@example/)
  rejectMail(false)
  const attempt = { ...bind, action: 'send' }
  await post(attempt, root, 400)
  await post({ ...attempt, ...(await challenge('login')) }, root, 400)
  const wrong = await challenge('bind', root)
  await post({ ...attempt, ...wrong, answer: '00000' }, root, 400)
  await post({ ...attempt, ...wrong }, root, 400)
  const old = Date.now()
  const clock = t.mock.method(Date, 'now', () => old - 181000)
  const expired = await challenge('bind', root)
  clock.mock.restore()
  await post({ ...attempt, ...expired }, root, 400)
  assert.equal(mailbox.length, 0)
  const valid = await challenge('bind', root)
  const pair = await Promise.all(
    [1, 2].map(() => run('/api/account', root, { ...attempt, ...valid })),
  )
  assert.deepEqual(pair.map((r) => r.status).sort(), [200, 400])
  assert.equal(mailbox.length, 1)
  await post({ ...bind, action: 'verify', code: code() }, root)
  const policy = {
    action: 'policy',
    method: 'email',
    open: true,
    invite: true,
    inviteKey: reg.invite + '\r\nsecond-code\nsecond-code',
  }
  await post(policy, root)
  await byPassword('register', 'bravo', proof, 403, reg.invite)
  await byPassword('login', 'maria', replacement)
  await send(Object.assign({}, reg, { invite: 'wrong' }), '', 403)
  await send(reg)
  const verify = { ...reg, action: 'verify', code: code() }
  await post({ ...policy, open: false }, root)
  await post(verify, '', 403)
  await post(policy, root)
  const user = session(await post(verify))
  await post(verify, '', 403)
  const guest = await get('/api/account', root)
  assert.equal(guest.admin.keyCount, 2)
  assert.equal(guest.admin.usedCount, 1)
  await send(Object.assign({}, reg, { id: 'bob', email: 'bob@example.org' }), '', 403)
  await post({ ...policy, reusable: true }, root)
  const other = { ...reg, id: 'bob', email: 'bob@example.org' }
  await send(other)
  const check = { ...other, action: 'verify', code: code() }
  await post(check)
  await post(check, '', 401)
  await post({ ...policy, open: false }, root)
  await post({ action: 'visibility', published: false }, root)
  for (const route of [
    '/api/opening',
    '/api/activity',
    '/api/pile',
    '/api/u/owner/pile?game=psn-archive',
    '/api/status',
    '/api/u/owner/gamecard',
    '/u/owner',
    '/pile.json',
    '/music/1.webp',
    '/embed/owner',
  ]) {
    assert.equal((await run(route, user)).status, 404, route)
  }
  assert.equal((await run('/')).headers.get('location'), '/account')
  // The editor stays available even when the default library is private.
  assert.equal((await run('/api/designer')).status, 404)
  assert.equal((await get('/api/designer', root)).uid, 'owner')
  assert.equal((await get('/api/designer', user)).uid, 'alice')
  for (const cookie of ['', root, user]) {
    const page = await run('/gamecard', cookie)
    assert.equal(page.status, 200)
    assert.equal(await page.text(), '/gamecard')
  }
  assert.equal((await run('/api/opening', root)).status, 200)
  await post({ action: 'visibility', published: true }, root)
  await post(policy, user, 403)
  assert.equal((await run('/', user)).headers.get('location'), '/u/alice')
  assert.equal(await (await run('/u/owner', user)).text(), '/player')
  assert.equal(await (await run('/u/alice/gamecard', root)).text(), '/player-card')
  assert.equal((await run('/u/missing')).status, 404)
  const account = await get('/api/account', user)
  assert.equal(account.user.role, 'user')
  assert.equal(account.admin, undefined)
  const analytics = {
    action: 'analytics',
    enabled: true,
    code: '<script defer src="https://cloud.umami.is/script.js" data-website-id="example-counter"></script>',
  }
  await post(analytics, '', 401)
  await post(analytics, user, 403)
  await post({ ...analytics, code: '<script>notAllowed()</script>' }, root, 400)
  assert.equal((await get('/api/account', root)).admin.analytics.enabled, false)
  await post(analytics, root)
  assert.equal((await get('/api/account', root)).admin.analytics.code, analytics.code)
  assert.doesNotMatch(JSON.stringify(await get('/api/account', user)), /example-counter/)
  assert.doesNotMatch(JSON.stringify(sql.prepare('SELECT * FROM site').all()), /example-counter/)
  const assets = env.ASSETS.fetch
  env.ASSETS.fetch = () =>
    new Response('<html><head></head><body></body></html>', {
      headers: {
        'content-type': 'text/html',
        'content-security-policy': "script-src 'self'; connect-src 'self'; img-src 'self'",
      },
    })
  for (const path of ['/', '/u/alice', '/gamecard', '/u/alice/gamecard']) {
    const html = await run(path)
    assert.equal(
      html.headers.get('x-robots-tag'),
      path.startsWith('/u/') ? 'noindex, nofollow' : null,
    )
    assert.equal(
      html.headers.get('content-security-policy'),
      "script-src 'self'; connect-src 'self' https://gateway.umami.is; img-src 'self'",
    )
    const body = await html.text()
    assert.match(body, /playlog-counter/)
    assert.doesNotMatch(body, /script.js|<script/)
  }
  const loginPage = await run('/account', root)
  assert.equal(loginPage.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.doesNotMatch(await loginPage.text(), /playlog-counter/)
  assert.match(loginPage.headers.get('permissions-policy')!, /geolocation=\(self\)/)
  const station = { action: 'weather', area: { lat10: 515, lon10: -1 } }
  const weatherUrl = '/api/u/alice/weather'
  await post(station, '', 401)
  await post({ ...station, uid: 'owner' }, user, 403)
  await post({ action: 'weather', area: { lat10: 515.5, lon10: -1 } }, user, 400)
  await post(station, user)
  assert.deepEqual(await get('/api/weather'), {})
  assert.equal((await get('/api/account', user)).weatherEnabled, true)
  assert.equal((await get('/api/account', root)).weatherEnabled, false)
  const storedArea = sql.prepare("SELECT v FROM site WHERE k='weather:alice'").get()!.v
  assert.doesNotMatch(String(storedArea), /lat10|lon10|":515/)
  const rainy = { weather: 'rain', lightHour: 12 }
  assert.deepEqual(await get(weatherUrl), rainy)
  assert.deepEqual(await get(weatherUrl, root), rainy)
  assert.equal(forecasts, 1)
  assert.equal((await run(weatherUrl + '?lat=42')).status, 404)
  await post({ action: 'visibility', published: false }, user)
  assert.equal((await run(weatherUrl)).status, 404)
  assert.equal((await run(weatherUrl, root)).status, 404)
  assert.deepEqual(await get(weatherUrl, user), rainy)
  await post(station, user)
  duringWeather = () => post({ action: 'weather', area: null }, user)
  assert.deepEqual(await get(weatherUrl, user), {})
  duringWeather = undefined
  assert.equal(forecasts, 2)
  assert.equal((await get('/api/account', user)).weatherEnabled, false)
  assert.deepEqual(await get(weatherUrl, user), {})
  for (const path of ['/u/alice', '/u/alice/gamecard', '/gamecard'])
    assert.doesNotMatch(await (await run(path, user)).text(), /playlog-counter/)
  await post({ action: 'visibility', published: true }, user)
  await post({ ...analytics, enabled: false }, root)
  assert.doesNotMatch(await (await run('/')).text(), /playlog-counter/)
  await post({ ...analytics, enabled: false, code: '' }, root)
  assert.equal((await get('/api/account', root)).admin.analytics.code, '')
  env.ASSETS.fetch = assets
  const local = { uid: 'alice', published: true, action: 'prepare', source: 'music' }
  const upload = (body: unknown, session = user) => run('/api/import', session, body)
  assert.equal((await upload(local, '')).status, 401)
  assert.equal((await upload(local, root)).status, 409)
  assert.equal(
    (await run('/api/import', user, local, { origin: 'https://other.invalid' })).status,
    403,
  )
  assert.equal((await upload({ ...local, source: 'steam' })).status, 400)
  const song = {
    name: 'Music',
    artist: 'Singer',
    album: 'Debut',
    date: '2025-10-01T03:00:00Z',
    duration: 135,
    plays: 11,
    cover: 'https://other.invalid/cover',
    location: 'ignored',
    privateValue: 'z'.repeat(18000),
  }
  const musicSave = {
    ...local,
    ...(await (await upload(local)).json()),
    action: 'save',
    entries: [song, song],
  }
  assert.equal((await upload({ ...musicSave, published: false })).status, 409)
  assert.equal(
    (await upload({ ...musicSave, entries: [{ ...song, name: 'file:///Users/sample' }] })).status,
    400,
  )
  assert.equal((await upload(musicSave)).status, 200)
  assert.equal((await upload(musicSave)).status, 409)
  const intro = await get('/api/u/alice/opening')
  assert.equal(intro.music.tracks.length, 1)
  assert.equal(intro.music.tracks[0].name, 'Music')
  assert.doesNotMatch(
    JSON.stringify(intro),
    /plays|cover|location|privateValue|Owner Only|Private recording/,
  )
  assert.equal((await get('/api/opening')).music.tracks[0].name, 'Private recording')
  assert.equal(
    account.connections.some((c: { configured: boolean }) => c.configured),
    false,
  )
  assert.equal((await get('/api/u/alice/gamecard')).profile.name, 'alice')
  await post({ action: 'card', id: 'owner', card: { ...initialProfile, name: 'My card' } }, user)
  assert.equal((await get('/api/u/alice/gamecard')).profile.name, 'My card')
  const guestLibrary = await get('/api/designer')
  assert.equal(guestLibrary.uid, 'owner')
  assert.equal(guestLibrary.signedIn, false)
  assert.equal(guestLibrary.games[0].title, 'Owner Only')
  const mine = await get('/api/designer', user)
  assert.equal(mine.signedIn, true)
  assert.equal(mine.name, 'My card')
  assert.deepEqual(mine.games, [])
  assert.deepEqual(Object.keys(mine).sort(), [
    'bio',
    'games',
    'ids',
    'name',
    'picks',
    'signedIn',
    'uid',
  ])
  assert.equal((await run('/api/designer?player=owner', user)).status, 404)
  assert.equal((await run('/api/designer/cover?player=owner&game=steam-1', user)).status, 404)
  assert.equal((await run('/api/designer/cover?player=owner&game=steam-1')).status, 404)
  assert.equal((await get('/api/gamecard')).profile.name, initialProfile.name)
  await post(
    { action: 'card', card: { ...initialProfile, bio: '欢迎来我的小岛，一起玩吧！' } },
    root,
  )
  assert.equal((await get('/api/gamecard')).profile.bio, initialProfile.bio)
  await post({ action: 'card', card: { ...initialProfile, bio: '我的自定义介绍' } }, root)
  assert.equal((await get('/api/gamecard')).profile.bio, '我的自定义介绍')
  const archived = {
    platform: 'psn' as const,
    kind: 'game' as const,
    id: 'psn-archive',
    cover: 'https://image.api.playstation.com/print',
    name: 'Archive Test',
    progress: { unlocked: 3, total: 4 },
  }
  const insertArchive = sql.prepare('INSERT INTO shelf(k,value,updated) VALUES(?,?,?)')
  insertArchive.run('archive-v1-psn', JSON.stringify([archived]), Date.now())
  assert.deepEqual(await get('/api/pile'), [])
  insertArchive.run('pile-v1', '2', Date.now())
  const key = pileKey(archived)
  insertArchive.run('pile-v1-0', JSON.stringify({ keys: [key], image: 'AQ==' }), Date.now())
  insertArchive.run(
    'pile-v1-1',
    JSON.stringify({ keys: [key, 'removed'], image: 'Ag==' }),
    Date.now(),
  )
  const strips = [{ games: [['psn-archive']], src: 'data:image/webp;base64,AQ==' }]
  assert.deepEqual(await get('/api/pile'), strips)
  assert.deepEqual(await get('/api/u/owner/pile', user), strips)
  assert.deepEqual(await get('/api/u/alice/pile', root), [])
  assert.deepEqual(await get('/api/u/alice/pile?game=psn-archive', user), [null])
  const cover = await run('/api/pile?game=psn-archive')
  assert.equal(cover.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await cover.json(), ['data:image/jpeg;base64,YXJ0'])
  assert.equal((await run('/api/pile?url=https://example.org/')).status, 400)
  assert.equal((await run('/api/pile?game=a&game=a')).status, 400)
  assert.equal(
    (await run('/api/pile?game=a&game=b&game=c&game=d&game=e&game=f&game=g')).status,
    400,
  )
  insertArchive.run(
    'archive-preview-v1',
    JSON.stringify({ feeds: [{ platform: 'psn', history: [archived] }], douban: { movies: [] } }),
    Date.now(),
  )
  insertArchive.run(
    'archive-v1-steam',
    JSON.stringify([{ ...archived, name: 'Superseded' }]),
    Date.now(),
  )
  const snapshot = JSON.stringify(await get('/api/activity'))
  assert.match(snapshot, /Archive Test/)
  assert.doesNotMatch(snapshot, /Superseded/)
  assert.match(JSON.stringify(await get('/api/opening')), /Archive Test/)
  assert.equal((await get('/api/achievements?detail=psn-archive')).progress.unlocked, 3)
  assert.doesNotMatch(JSON.stringify(await get('/api/u/alice/activity')), /Archive Test/)
  sql.exec("INSERT INTO links VALUES('owner','psn','',0)")
  assert.deepEqual(await get('/api/pile'), [])
  assert.deepEqual(await get('/api/pile?game=psn-archive'), [null])
  assert.doesNotMatch(JSON.stringify(await get('/api/activity')), /Archive Test/)
  assert.doesNotMatch(JSON.stringify(await get('/api/opening')), /Archive Test/)
  sql.exec(
    "DELETE FROM links WHERE uid='owner' AND provider='psn';DELETE FROM shelf WHERE k LIKE 'archive-%'",
  )
  const ownerData = await get('/api/activity')
  assert.match(JSON.stringify(ownerData), /Owner Only/)
  assert.doesNotMatch(JSON.stringify(await get('/api/u/alice/activity')), /Owner Only|example.org/)
  const s = '/api/u/alice/status',
    widget = '/embed/alice'
  assert.equal((await run(s)).status, 403)
  assert.equal((await run(widget)).status, 403)
  const grant = (feature: string, enabled = true) => ({
    action: 'manage',
    id: 'alice',
    feature,
    enabled,
  })
  await post(grant('api'), user, 403)
  rejectMail(true)
  await post({ action: 'apply', feature: 'api' }, user, 503)
  assert.equal((await get('/api/account', user)).user.api, 'off')
  rejectMail(false)
  await post({ action: 'apply', feature: 'api' }, user)
  assert.match(mailbox.at(-1), /alice.+状态 API/)
  await post({ action: 'apply', feature: 'api' }, user, 400)
  assert.equal((await get('/api/account', root)).admin.counts.pending, 1)
  await post(grant('api'), root)
  assert.equal((await run(s)).status, 200)
  assert.equal((await run(widget)).status, 403)
  await post(grant('embed'), root)
  assert.equal((await run(widget)).status, 200)
  const englishWidget = await run(widget, '', undefined, { 'Accept-Language': 'en' })
  assert.match(await englishWidget.text(), /<html lang="en-US">/)
  const avatar = '/api/u/alice/avatar'
  const picture = async (width: number) =>
    'data:image/jpeg;base64,' +
    (
      await sharp({ create: { width, height: 160, channels: 3, background: '#ffad7c' } })
        .jpeg()
        .toBuffer()
    ).toString('base64')
  const photo = { action: 'avatar', image: await picture(160) }
  assert.equal((await run(avatar)).headers.get('location'), '/sprout.svg')
  await post(photo, '', 401)
  await post({ ...photo, uid: 'owner' }, user, 403)
  await post({ ...photo, image: 'data:image/svg+xml;base64,WA==' }, user, 400)
  await post({ ...photo, image: await picture(800) }, user, 400)
  await post(photo, user)
  const publicPhoto = await run(avatar)
  assert.equal(publicPhoto.headers.get('content-type'), 'image/jpeg')
  assert.match(publicPhoto.headers.get('cache-control') || '', /no-store/)
  assert.equal(
    Buffer.from(await publicPhoto.arrayBuffer()).toString('base64'),
    photo.image.split(',')[1],
  )
  assert.equal((await get('/api/account', user)).avatar, photo.image)
  assert.equal((await get('/api/account', root)).avatar, undefined)
  const ownerAvatar = '/api/u/owner/avatar'
  sql
    .prepare("INSERT INTO site(k,v) VALUES('avatar:owner',?)")
    .run('avif:' + Buffer.from('sample').toString('base64'))
  assert.equal((await run(ownerAvatar)).headers.get('content-type'), 'image/avif')
  await post(photo, root)
  assert.equal((await run(ownerAvatar)).headers.get('content-type'), 'image/jpeg')
  await post({ action: 'avatar', image: null }, root)
  assert.equal((await run(ownerAvatar)).headers.get('location'), '/sprout.svg')
  assert.equal((await get('/api/account')).avatar, undefined)
  await post({ action: 'visibility', published: false }, user)
  for (const route of [
    avatar,
    '/api/u/alice/opening',
    '/api/u/alice/activity',
    '/api/u/alice/gamecard',
    '/api/u/alice/cover?id=steam-1',
    '/api/u/alice/achievements?ids=steam-1',
    '/u/alice',
    '/u/alice/gamecard',
    s,
    widget,
  ]) {
    assert.equal((await run(route, root)).status, 404, route)
  }
  assert.equal((await run('/api/u/alice/activity', user)).status, 200)
  assert.equal((await get('/api/u/alice/opening', user)).music.tracks[0].name, 'Music')
  assert.equal((await run('/u/alice', user)).status, 200)
  assert.equal((await run(avatar)).status, 404)
  assert.equal((await run(avatar, user)).status, 200)
  assert.equal((await get('/api/designer', user)).uid, 'alice')
  await post({ action: 'visibility', published: true }, user)
  await post({ ...photo, image: null }, user)
  assert.equal((await run(avatar)).headers.get('location'), '/sprout.svg')
  await post(grant('api', false), root)
  assert.equal((await run(s)).status, 403)
  assert.equal((await run(widget)).status, 200)
  const { token } = await (await post({ action: 'shortcut' }, user)).json()
  const event = { at: new Date().toISOString(), device: 'Mac', app: 'Notes' }
  const auth = { authorization: 'Bearer ' + token }
  assert.equal((await run('/v1/events/owner', '', event, auth)).status, 401)
  assert.equal((await run('/v1/events/alice', '', event, auth)).status, 204)
  assert.equal((await get('/api/u/alice/activity')).app.app, 'Notes')
  assert.equal((await get('/api/activity')).app, undefined)
  const device = async (device: string, operation: string) =>
    (await post({ action: 'shortcut', device, operation }, user)).json()
  const report = (key: string, device: string) =>
    run('/v1/events/alice', '', { ...event, device }, { authorization: 'Bearer ' + key })
  assert.deepEqual((await get('/api/account', user)).devices, { Mac: 'shared', iPhone: 'shared' })
  await post({ action: 'shortcut', operation: 'generate', device: 'steam' }, user, 400)
  const phone = (await device('iPhone', 'generate')).token
  assert.deepEqual((await get('/api/account', user)).devices, { Mac: 'shared', iPhone: 'personal' })
  assert.equal((await report(token, 'iPhone')).status, 403)
  assert.equal((await report(token, 'Mac')).status, 204)
  assert.equal((await report(phone, 'Mac')).status, 403)
  assert.equal((await report(phone, 'iPhone')).status, 204)
  assert.equal((await device('iPhone', 'check')).at, event.at)
  assert.equal((await device('Mac', 'check')).at, event.at)
  assert.deepEqual((await get('/api/u/alice/activity')).appTimes, { Mac: event.at, iPhone: event.at })
  assert.equal((await get('/api/activity')).appTimes, undefined)
  const mac = (await device('Mac', 'generate')).token
  assert.equal((await report(token, 'Mac')).status, 401)
  assert.equal((await report(mac, 'iPhone')).status, 403)
  assert.equal((await report(mac, 'Mac')).status, 204)
  const newPhone = (await device('iPhone', 'generate')).token
  assert.equal((await report(phone, 'iPhone')).status, 401)
  assert.equal((await report(newPhone, 'iPhone')).status, 204)
  await device('Mac', 'disconnect')
  assert.equal((await device('Mac', 'check')).at, null)
  assert.equal((await device('iPhone', 'check')).at, event.at)
  assert.equal((await report(mac, 'Mac')).status, 401)
  assert.equal((await report(token, 'Mac')).status, 401)
  await device('iPhone', 'disconnect')
  assert.equal((await get('/api/u/alice/activity')).appTimes, undefined)
  assert.equal((await report(newPhone, 'iPhone')).status, 401)
  assert.equal((await get('/api/u/alice/activity')).app, undefined)
  assert.deepEqual((await get('/api/account', user)).devices, { Mac: 'off', iPhone: 'off' })
  const secret = 'c'.repeat(32)
  await post(
    { action: 'connection', operation: 'save', id: '76561111111111111', source: 'steam', secret },
    user,
  )
  const before = upstream
  await Promise.all([run('/api/u/alice/activity'), run('/api/u/alice/gamecard')])
  await run('/api/status')
  assert.equal(upstream, before + 1)
  await Promise.all(tasks)
  const previousHistory = historyCalls
  const manual = { action: 'connection', operation: 'refresh-history', source: 'steam' }
  await post({ ...manual, uid: 'owner' }, user, 403)
  await post(manual, user)
  await post(manual, user, 429)
  await post({ ...manual, source: 'switch' }, user, 400)
  assert.equal(historyCalls, previousHistory + 1)
  assert.equal(upstream, before + 1)
  const steamImport = { ...local, source: 'steam' }
  const play = {
    appid: 97,
    name: 'Family Demo',
    category: '试玩版',
    minutes: 310,
    progress: { unlocked: 2 },
    secret: 'never keep',
  }
  const prepareSteam = async () => ({
    ...steamImport,
    ...(await (await upload(steamImport)).json()),
    action: 'save',
    entries: [play],
  })
  const firstPlay = await prepareSteam()
  assert.equal((await upload({ ...firstPlay, binding: 'different' })).status, 409)
  assert.equal((await upload(firstPlay)).status, 200)
  assert.deepEqual((await prepareSteam()).known, [
    { appid: 97, name: 'Family Demo', category: '试玩版' },
  ])
  assert.equal(
    (await upload({ ...(await prepareSteam()), entries: [{ ...play, minutes: 10 }] })).status,
    200,
  )
  const libraries = (await get('/api/u/alice/activity')).feeds
  const imported = libraries.find((f: { platform: string }) => f.platform === 'steam').history
  assert.equal(imported.length, 1)
  assert.equal(imported[0].minutes, 310)
  assert.equal(imported[0].progress, undefined)
  assert.doesNotMatch(
    JSON.stringify(sql.prepare('SELECT value FROM shelf').all()),
    /never keep|privateValue/,
  )
  assert.doesNotMatch(JSON.stringify(await get('/api/opening')), /Family Demo/)
  const originalPlatforms = env.PLATFORMS
  env.PLATFORMS = JSON.stringify({
    ...JSON.parse(originalPlatforms),
    epic: { id: 'd'.repeat(32), secret: 'test-epic-key' },
  })
  const epicImport = { ...local, uid: 'owner', source: 'epic' }
  const epicSave = {
    ...epicImport,
    ...(await (await upload(epicImport, root)).json()),
    action: 'save',
    entries: [
      {
        id: 'epic-sample',
        name: 'Sample',
        facts: { 'Sandbox ID': 'sample', Unsafe: 'private' },
        cover: 'https://other.invalid/file',
        minutes: 230,
        progress: { unlocked: 2 },
      },
    ],
  }
  assert.equal((await upload(epicSave, root)).status, 200)
  const catalog = (await get('/api/activity', root)).feeds.find(
    (f: { platform: string }) => f.platform === 'epic',
  )
  assert.equal(catalog.history[0].name, 'Sample')
  assert.doesNotMatch(JSON.stringify(catalog.history), /Unsafe|other.invalid|minutes|progress/)
  env.PLATFORMS = originalPlatforms
  const stored = JSON.stringify([
    sql.prepare('SELECT * FROM site').all(),
    sql.prepare('SELECT * FROM links').all(),
    await get('/api/account', root),
    await get('/api/account', user),
  ])
  for (const credential of [
    secret,
    env.SESSION_KEY,
    'mock-private-value',
    token,
    phone,
    newPhone,
    mac,
    reg.invite,
  ])
    assert.ok(!stored.includes(credential))
  await post({ action: 'connection', operation: 'disconnect', source: 'steam' }, user)
  assert.equal(sql.prepare("SELECT uid FROM achievement_jobs WHERE uid='alice'").get(), undefined)
  const repair = { action: 'connection', operation: 'repair-achievements', source: 'psn' }
  await post(repair, '', 401)
  await post({ ...repair, uid: 'owner' }, user, 403)
  await post(repair, user, 400)
  const registerTestSource = (provider: string, games: unknown[]) => {
    const account = {
      revision: 'mock-' + provider,
      id: provider === 'psn' ? 'me' : '',
      secret: 'test-not-public',
    }
    sql
      .prepare("INSERT INTO links VALUES('alice',?,?,0)")
      .run(provider, seal(env as unknown as Env, 'provider/alice/' + provider, account))
    sql
      .prepare('INSERT INTO shelf VALUES(?,?,?)')
      .run(
        '@alice/' + keyFor('games-' + provider, account.revision),
        JSON.stringify(games),
        Date.now(),
      )
  }
  registerTestSource('psn', [
    { id: 'psn-A', name: 'Known', platform: 'psn', kind: 'game', minutes: 10 },
  ])
  const status = async (source: string) =>
    (await (await post({ ...repair, operation: 'achievement-status', source }, user)).json()).report
  const tick = async (source: string) => {
    sql.prepare("UPDATE achievement_jobs SET due=1 WHERE uid='alice' AND provider=?").run(source)
    await worker.scheduled({ cron: '* * * * *' }, env)
  }
  await post(repair, user)
  await post(repair, user, 429)
  await Promise.all(tasks)
  const part = await status('psn')
  assert.equal(part.phase, 'archive')
  assert.equal(part.active, true)
  assert.equal(part.extra, 0)
  await tick('psn')
  assert.equal((await status('psn')).extra, 2)
  assert.equal((await status('psn')).active, false)
  const readHistory = async (platform: string) =>
    (await get('/api/u/alice/activity', user)).feeds.find(
      (f: { platform: string }) => f.platform === platform,
    ).history
  const psn = await readHistory('psn')
  assert.deepEqual(
    psn.map((g: { id: string }) => g.id),
    ['psn-A', 'psn-trophy-NPWR2', 'psn-trophy-NPWR4'],
  )
  assert.equal(psn[1].minutes, undefined)
  assert.equal(psn[1].progress.unlocked, 2)
  assert.ok(!JSON.stringify(psn).includes('checks'))
  assert.ok(!JSON.stringify(await get('/api/activity')).includes('NPWR2'))
  registerTestSource('xbox', [
    { id: 'xbox-3', name: 'Test', platform: 'xbox', kind: 'game', progress: { unlocked: 5 } },
  ])
  await post({ ...repair, source: 'xbox' }, user)
  await Promise.all(tasks)
  const paused = await status('xbox')
  assert.equal(paused.problem, 'limited')
  assert.ok(paused.due > Date.now())
  rateLimited = false
  const rateClock = t.mock.method(Date, 'now', () => paused.due + 1000)
  await tick('xbox')
  rateClock.mock.restore()
  assert.equal((await status('xbox')).covered, 1)
  assert.deepEqual((await readHistory('xbox'))[0].progress, { unlocked: 5, total: 8 })
  await Promise.all(tasks)
  assert.ok(
    (await get('/api/account', root)).connections.some(
      (c: { configured: boolean }) => c.configured,
    ),
  )
  await post(grant('disabled'), root)
  assert.equal((await run('/u/alice')).status, 404)
  assert.equal((await run(widget)).status, 404)
  await post(grant('disabled', false), root)
  assert.equal((await get('/api/account', user)).user, undefined)
  assert.equal((await get('/api/u/alice/activity')).app, undefined)
  sql.exec("DELETE FROM tickets WHERE k LIKE 'limit:%'")
  const login = { mode: 'login', email: reg.email }
  await send(login)
  const again = session(await post({ ...login, action: 'verify', code: code() }))
  await post({ action: 'logout' }, again)
  assert.equal((await get('/api/account', again)).user, undefined)
  const optional = { mode: 'bind', email: 'maria@example.org' }
  await send(optional, maria)
  await post({ ...optional, action: 'verify', code: code() }, maria)
  assert.equal((await get('/api/account', maria)).user.email, optional.email)
  assert.equal((await get('/api/account', root)).user.email, bind.email)
  sql.exec("DELETE FROM tickets WHERE k LIKE 'limit:%'")
  const recover = { mode: 'recover', email: optional.email }
  await send(recover)
  const recovered = session(await post({ ...recover, action: 'verify', code: code() }))
  assert.equal((await get('/api/account', recovered)).user.recovered, true)
  await post({ action: 'change-password', proof }, recovered)
  assert.equal((await get('/api/account', maria)).user, undefined)
  await post({ action: 'change-password', proof: replacement }, recovered, 401)
  await byPassword('login', 'maria', proof)
  await byPassword('login', 'maria', replacement, 401)
  await post({ ...policy, method: 'both', invite: false }, root)
  await byPassword('register', 'guest8', proof)
  const guestRegistration = { ...reg, email: 'guest7@example.org', id: 'guest7' }
  await send(guestRegistration)
  sql.exec("DELETE FROM tickets WHERE k LIKE 'limit:%'")
  const mails = mailbox.length
  const pending = { ...guestRegistration, code: code() }
  for (const action of ['password', 'send', 'verify']) {
    for (const noticeVersion of [undefined, 'expired']) {
      const failure = await post({ ...pending, action, noticeVersion }, '', 400)
      assert.match((await failure.json()).error, /注册须知/)
    }
  }
  assert.equal(mailbox.length, mails)
  assert.equal(sql.prepare("SELECT id FROM members WHERE id='guest7'").get(), undefined)
  await post({ ...pending, action: 'verify' })

  // Exercise multi-megabyte imports without involving any production codes.
  assert.throws(() => invitationFile('short'))
  const sample = Array.from({ length: 210000 }, (_, i) => 'demo-' + String(i).padStart(6, '0'))
  const { blocks, count } = invitationFile(sample.reverse().join('\r\n') + '\ndemo-000000\n')
  assert.equal(count, sample.length)
  assert.ok(blocks.length > 20 && blocks.length < 48)
  const stage = (block: string) => ({ action: 'invite-block', block })
  await post(stage('sample-invalid'), '', 401)
  await post(stage('sample-invalid'), recovered, 403)
  await post(stage('duplicate\nduplicate'), root, 400)
  const receipts: string[] = []
  for (const block of blocks) receipts.push((await (await post(stage(block), root)).json()).receipt)
  const bulk = { action: 'policy', method: 'password', open: true, invite: true }
  assert.equal((await get('/api/account', root)).admin.fileCount, 0)
  await post({ ...bulk, inviteReceipts: [...receipts].reverse() }, root, 400)
  await post({ ...bulk, inviteReceipts: ['invalid'] }, root, 400)
  await post({ ...bulk, inviteReceipts: receipts }, root)
  const config = await get('/api/account', root)
  assert.equal(config.admin.fileCount, count)
  assert.equal(config.admin.keyCount, 2)
  assert.equal((await get('/api/account')).admin, undefined)
  assert.ok(
    !JSON.stringify([config, sql.prepare('SELECT * FROM site').all()]).includes('demo-000000'),
  )
  await post({ ...bulk, inviteReceipts: receipts }, root, 400)
  const staged = (await (await post(stage('pending-list'), root)).json()).receipt
  sql.exec("UPDATE tickets SET expires=0 WHERE k LIKE 'invite-file:%'")
  await post({ ...bulk, inviteReceipts: [staged], open: false }, root, 400)
  const afterFailure = await get('/api/account', root)
  assert.equal(afterFailure.admin.fileCount, count)
  assert.equal(afterFailure.open, true)
  await byPassword('register', 'fileone', proof, 200, 'demo-000000')
  await byPassword('register', 'filetwo', proof, 403, 'demo-000000')
  await byPassword('register', 'filetwo', proof, 403, 'demo-000000X')
  await byPassword('register', 'filetwo', proof, 200, 'demo-209999')
  await post({ ...bulk, reusable: true }, root)
  await byPassword('register', 'filethree', proof, 200, 'demo-000000')
  const small = (await (await post(stage('tiny-file'), root)).json()).receipt
  await post({ ...bulk, inviteReceipts: [small] }, root)
  assert.equal((await get('/api/account', root)).admin.fileCount, 1)
  await byPassword('register', 'filefour', proof, 403, 'demo-100000')
  await post({ ...bulk, clearFile: true }, root)
  assert.equal(sql.prepare("SELECT k FROM site WHERE k LIKE 'invite-file:%'").get(), undefined)
  await byPassword('register', 'filefour', proof, 403, 'tiny-file')
  await Promise.all(tasks)
  const prior = upstream
  await worker.scheduled({}, env)
  assert.equal(upstream, prior)

  await t.test('A catalog read crossing the two-minute boundary keeps its checked Steam result', async (t) => {
    const start = Date.now() + 300000
    let now = start
    t.mock.method(Date, 'now', () => now)
    let polls = 0
    t.mock.method(globalThis, 'fetch', async (input: URL) => {
      if (!String(input).includes('/GetPlayerSummaries/')) throw Error('offline')
      polls++
      return Response.json({ response: { players: [{ gameid: '42', gameextrainfo: 'Example' }] } })
    })
    const steam = async () => (await get('/api/activity')).feeds[0]
    const first = await steam()
    assert.equal(first.presence.state, 'playing')
    await Promise.all(tasks)
    now = start + 119950
    onCatalogRead = () => { now = start + 120050 }
    const edge = await steam()
    onCatalogRead = undefined
    assert.equal(now, start + 120050)
    assert.equal(edge.presence.state, 'playing')
    assert.equal(edge.failed, false)
    assert.equal(polls, 1)
    assert.equal((await steam()).checkedAt, now)
    assert.equal(polls, 2)
    await Promise.all(tasks)
  })

  await t.test('Concurrent visitors wait for the same slow Steam poll', async (t) => {
    const now = Date.now() + 900000
    t.mock.method(Date, 'now', () => now)
    let polls = 0
    t.mock.method(globalThis, 'fetch', async (input: URL) => {
      if (!String(input).includes('/GetPlayerSummaries/')) throw Error('offline')
      polls++
      await new Promise((resolve) => setTimeout(resolve, 600))
      return Response.json({ response: { players: [{ personastate: 0 }] } })
    })
    const pair = await Promise.all([get('/api/activity'), get('/api/activity')])
    assert.equal(polls, 1)
    assert.deepEqual(pair.map((data) => data.feeds[0].presence.state), ['offline', 'offline'])
    await Promise.all(tasks)
  })
})
