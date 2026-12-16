import { blogUrl, ownerName, sourceUrl } from '../lib/site-config.ts'
import { portrait } from './space'
import { useT } from './language'
import { Avatar, Button } from 'animal-island-ui'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import './footer.css'

const projects = [
  ['Animal Island UI', 'https://github.com/guokaigdg/animal-island-ui'],
  ['Three.js', 'https://threejs.org/'],
  ['豆瓣电影', 'https://movie.douban.com/'],
  ['Open-Meteo', 'https://open-meteo.com/'],
  ['TMDB', 'https://www.themoviedb.org/'],
]
const services = [
  ['Steam Web API', 'https://partner.steamgames.com/doc/webapi'],
  ['nxapi', 'https://github.com/samuelthomas2774/nxapi'],
  ['psn-api', 'https://psn-api.achievements.app/'],
  ['OpenXBL', 'https://api.xbl.io/docs'],
  ['egdata', 'https://devs.egdata.app/'],
]

function Credits({ links }: { links: string[][] }) {
  const tr = useT()
  return links.map(([title, href]) => (
    <a key={title} href={href} target="_blank" rel="noreferrer">
      {tr(title)}
    </a>
  ))
}

export function TideFooter({ busy, refresh }: { busy: boolean; refresh: () => void }) {
  const tr = useT()

  return (
    <footer className="tide-footer">
      <div className="tide-sea" aria-hidden="true">
        <i />
        <i />
        <svg className="tide-boat" viewBox="0 0 72 62" fill="none">
          <path d="M34 51V6" stroke="#875737" strokeWidth="3" strokeLinecap="round" />
          <path d="M36 5L53 10L36 15Z" fill="#ff8658" />
          <path d="M30 14L5 44H30Z" fill="#fffef1" />
          <path d="M39 18Q55 25 63 44H39Z" fill="#ffce71" />
          <path d="M4 48H68L58 59H16Z" fill="#b97046" />
          <path d="M3 48H69" stroke="#efac61" strokeWidth="5" strokeLinecap="round" />
        </svg>
        <i />
      </div>
      <div className="wrap tide-content">
        <div className="tide-owner">
          <Avatar {...portrait()} size={46} alt="" />
          <div>
            <strong>© {ownerName}</strong>
            {blogUrl && <a href={blogUrl} target="_blank" rel="noreferrer">
              {tr('个人博客')} <ArrowUpRight size={13} />
            </a>}
            {sourceUrl && <a href={sourceUrl} target="_blank" rel="noreferrer">
              {tr.en ? 'Source code' : '源代码'} <ArrowUpRight size={13} />
            </a>}
          </div>
        </div>
        <div className="tide-credits">
          <div>
            <Credits links={projects} />
          </div>
          <div>
            <Credits links={services} />
          </div>
        </div>
        <Button
          size="small"
          disabled={busy}
          onClick={refresh}
          icon={<RefreshCw size={14} className={busy ? 'spinning' : ''} />}
        >
          {busy ? tr('同步中') : tr('刷新状态')}
        </Button>
      </div>
    </footer>
  )
}
