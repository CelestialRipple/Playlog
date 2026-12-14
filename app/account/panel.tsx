import dynamic from 'next/dynamic'
import { AccountLoading } from './loading'
import {
  Gamepad2,
  Code2,
  KeyRound,
  Settings2,
  UsersRound,
  ArrowLeft,
  LogOut,
  Leaf,
  ArrowUpRight,
} from 'lucide-react'
import { useT, LanguagePicker } from '../language'
import { useState, useEffect } from 'react'
import type { AccountInfo, Send } from './types'
import { call } from './client'
import { invitationFileLimit, invitationFile } from '../../lib/registration'
import { passwordProof } from '../../lib/password-proof'
import { Brand } from '../navigation'
import { BackgroundPicker } from '../wallpaper'
import { AvatarEditor } from './avatar'
import { Title } from 'animal-island-ui'
import { AccessForm } from './access'
import { Security } from './security'
import { Share } from './share'
const Admin = dynamic(() => import('./admin').then((module) => module.Admin), {
  loading: AccountLoading,
})
const Users = dynamic(() => import('./users').then((module) => module.Users), {
  loading: AccountLoading,
})
const Connections = dynamic(() => import('./connections').then((module) => module.Connections), {
  loading: AccountLoading,
})

const tabs = [
  ['connect', '平台连接', Gamepad2],
  ['share', '分享与接口', Code2],
  ['security', '登录安全', KeyRound],
  ['admin', '站点设置', Settings2],
  ['users', '用户管理', UsersRound],
] as const

export function Account() {
  const tr = useT()

  const [info, setInfo] = useState<AccountInfo>()
  const [busy, setBusy] = useState(false)
  const [upload, setUpload] = useState('')
  const [message, notice] = useState('')
  const [tab, select] = useState(() => location.hash.slice(1))
  useEffect(() => {
    document.title = tr('账号与设置 · Playlog')
  }, [tr])
  useEffect(() => {
    const sync = () => {
      select(location.hash.slice(1))
      notice('')
    }
    window.addEventListener('hashchange', sync)
    call()
      .then(setInfo)
      .catch(() => notice('未能读取账号，请刷新重试。'))
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const user = info?.user
  const admin = user?.role === 'admin'
  const resetting = !!user && (user.setup || (tab === 'reset' && user.recovered))
  const current =
    tabs.slice(0, admin ? tabs.length : 3).find(([key]) => key === tab)?.[0] || 'connect'
  const home = user ? '/u/' + user.id : '/'
  const send: Send = async (body, success, refresh = true) => {
    if (busy) return
    setBusy(true)
    notice('')
    try {
      const { plain, previous, repeat, inviteFile, ...payload } = body
      if (admin && body.action === 'policy' && inviteFile instanceof File && inviteFile.name) {
        if (inviteFile.size > invitationFileLimit) throw Error(tr('请选择 4 MB 以内的文本文件。'))
        const { blocks, count } = invitationFile(await inviteFile.text())
        const receipts: string[] = []
        for (const block of blocks) {
          setUpload(
            tr('正在导入注册码') +
              ' · ' +
              count.toLocaleString(tr.locale) +
              ' · ' +
              (receipts.length + 1) +
              '/' +
              blocks.length,
          )
          const { receipt } = await call({ action: 'invite-block', block, uid: user.id })
          if (!receipt) throw Error(tr('注册码文件不完整或已过期，请重新选择并保存。'))
          receipts.push(receipt)
        }
        payload.inviteReceipts = receipts
      }
      if (typeof plain === 'string') {
        if (repeat !== undefined && repeat !== plain) throw Error(tr('两次填写的密码不一致。'))
        if (!crypto.subtle) throw Error(tr('请通过 HTTPS 打开本站。'))
        const id = user?.id || String(body.id)
        payload.proof = await passwordProof(id, plain)
        if (typeof previous === 'string' && previous)
          payload.oldProof = await passwordProof(id, previous)
      }
      const result = await call({ ...payload, uid: user?.id })
      if (result.id) {
        if (body.action === 'bootstrap' || result.setup || body.mode === 'recover') {
          setInfo(await call())
          location.hash = result.setup ? 'security' : 'reset'
        } else location.replace('/u/' + result.id)
        return
      }
      if (body.action === 'logout') {
        location.replace('/')
        return
      }
      if (refresh) setInfo(await call(undefined, info?.admin?.offset))
      if (body.action === 'change-password' && resetting)
        location.hash = admin ? 'admin' : 'connect'
      notice(result.queued ? tr('申请已提交，等待管理员审核。') : success || '')
      return result
    } catch (e) {
      notice(e instanceof Error ? e.message : tr('操作失败，请重试。'))
    } finally {
      setUpload('')
      setBusy(false)
    }
  }
  return (
    <div className="portal">
      <header>
        <div className="wrap port-header">
          <a className="port-back" href={home} aria-label={user ? tr('我的主页') : tr('返回首页')}>
            <ArrowLeft size={18} />
            <span>{user ? tr('我的主页') : tr('返回首页')}</span>
          </a>
          <Brand href={home} />
          <div className="actions">
            <LanguagePicker />
            <BackgroundPicker />
            {user && (
              <button
                className="port-logout"
                aria-label={tr('退出登录')}
                onClick={() => send({ action: 'logout' })}
              >
                <LogOut size={18} />
                <span>{tr('退出登录')}</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main className={'wrap port-main' + (user && !resetting ? '' : ' signed-out')}>
        {info && user && !resetting && (
          <>
            <div className="port-welcome">
              <div className="port-person">
                {!admin && <AvatarEditor image={info.avatar} busy={busy} send={send} />}
                <div>
                  <Title variant="ribbon" color="app-teal">
                    <Leaf size={18} />
                    {admin ? tr('管理中心') : tr('我的 Playlog')}
                  </Title>
                  <h1>{user.id}</h1>
                  <p>
                    {admin ? tr('管理员') : tr('普通用户')}　{user.email || tr('尚未绑定邮箱')}
                  </p>
                </div>
              </div>
              <a href={home} className="port-link">
                {user.published ? tr('我的公开主页') : tr('我的私密主页')}{' '}
                <ArrowUpRight size={17} />
              </a>
            </div>
            <nav className="port-tabs" aria-label={tr('账号设置')}>
              {tabs.slice(0, admin ? tabs.length : 3).map(([key, name, Icon]) => (
                <a key={key} aria-current={current === key ? 'page' : undefined} href={'#' + key}>
                  <Icon size={17} />
                  {tr(name)}
                  {key === 'users' && !!info.admin?.counts.pending && (
                    <b>{info.admin.counts.pending}</b>
                  )}
                </a>
              ))}
            </nav>
          </>
        )}
        {message && (
          <div role="status" className="port-status" onClick={() => notice('')}>
            {tr(message)}
          </div>
        )}
        {!info && !message && <p role="status">{tr('正在读取账号…')}</p>}
        {info && (
          <fieldset disabled={busy} aria-busy={busy} inert={busy}>
            {!user ? (
              <AccessForm
                info={info}
                send={send}
                mode={
                  tab === 'admin'
                    ? 'bootstrap'
                    : tab === 'recover' && info.mailReady
                      ? 'recover'
                      : tab === 'register' && info.open
                        ? 'register'
                        : 'login'
                }
                key={tab}
              />
            ) : resetting ? (
              <Security user={user} send={send} reset />
            ) : current === 'security' ? (
              <div className="port-grid equal">
                <Security user={user} send={send} />
                {info.mailReady && <AccessForm mode="bind" send={send} info={info} />}
              </div>
            ) : current === 'admin' && info.admin ? (
              <Admin info={info} send={send} upload={upload} />
            ) : current === 'users' && info.admin ? (
              <Users
                info={info}
                send={send}
                go={(n) =>
                  call(undefined, n)
                    .then(setInfo)
                    .catch(() => notice(tr('未能载入用户。')))
                }
              />
            ) : current === 'share' ? (
              <Share user={user} send={send} />
            ) : (
              <Connections info={info} send={send} />
            )}
          </fieldset>
        )}
      </main>
    </div>
  )
}
