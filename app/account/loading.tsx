import { useT } from '../language'

export function AccountLoading() {
  const tr = useT()
  return (
    <p role="status" className="port-status">
      {tr('正在读取账号…')}
    </p>
  )
}
