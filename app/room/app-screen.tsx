import { useT } from '../language'
import { Laptop, Smartphone } from 'lucide-react'
import type { IconType } from 'react-icons'
import {
  SiAlipay,
  SiApplemusic,
  SiApplepodcasts,
  SiAppletv,
  SiArc,
  SiBaidu,
  SiBilibili,
  SiClaude,
  SiDiscord,
  SiDouban,
  SiFigma,
  SiFirefoxbrowser,
  SiGithub,
  SiGmail,
  SiGooglechrome,
  SiGooglegemini,
  SiGooglemaps,
  SiImessage,
  SiInstagram,
  SiNeteasecloudmusic,
  SiNetflix,
  SiNotion,
  SiOpenai,
  SiPlaystation,
  SiReddit,
  SiSafari,
  SiSinaweibo,
  SiSlack,
  SiSpotify,
  SiSteam,
  SiTaobao,
  SiTelegram,
  SiTencentqq,
  SiTiktok,
  SiWechat,
  SiWhatsapp,
  SiX,
  SiXcode,
  SiXiaohongshu,
  SiYoutube,
  SiZhihu,
} from 'react-icons/si'
import { VscVscode } from 'react-icons/vsc'
import type { AppEvent } from '../../lib/types'
import { appAge } from './state'

// Local aliases keep app names out of third-party lookups and image requests.
const logos = new Map<string, { Icon: IconType; color: string }>()
function key(name: string) {
  return name
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/\.app$/, '')
    .replace(/\s+/g, '')
}
function add(Icon: IconType, color: string, ...names: string[]) {
  for (const name of names) logos.set(key(name), { Icon, color })
}
add(SiWechat, '#07c160', '微信', 'WeChat', 'Weixin')
add(SiTencentqq, '#1eadef', 'QQ', '腾讯QQ')
add(SiBilibili, '#fb7299', '哔哩哔哩', 'bilibili', 'B站')
add(SiXiaohongshu, '#ff2442', '小红书', 'RedNote')
add(SiDouban, '#00aa5b', '豆瓣', 'Douban')
add(SiSinaweibo, '#ec463a', '微博', '新浪微博', 'Weibo')
add(SiZhihu, '#1772f6', '知乎', 'Zhihu')
add(SiAlipay, '#1677ff', '支付宝', 'Alipay')
add(SiTaobao, '#ff5000', '淘宝', 'Taobao')
add(SiBaidu, '#384eee', '百度', 'Baidu')
add(SiTiktok, '#16181e', '抖音', 'TikTok', 'Douyin')
add(SiApplemusic, '#fb315a', '音乐', 'Apple Music', 'Music', '苹果音乐')
add(SiNeteasecloudmusic, '#de1725', '网易云音乐', '网易云', 'NetEase Cloud Music')
add(SiSpotify, '#17b459', 'Spotify')
add(SiApplepodcasts, '#ab43e2', '播客', 'Podcasts', 'Apple Podcasts')
add(SiAppletv, '#141417', '视频', '电视', 'TV', 'Apple TV')
add(SiImessage, '#23c765', '信息', '短信', 'iMessage', 'Messages')
add(SiXcode, '#008dec', 'Xcode')
add(SiSafari, '#078bff', 'Safari', 'Safari浏览器')
add(SiGooglechrome, '#4285f4', 'Google Chrome', 'Chrome', '谷歌浏览器')
add(SiArc, '#6f57e9', 'Arc')
add(SiFirefoxbrowser, '#f65929', 'Firefox', 'Firefox浏览器', '火狐浏览器')
add(SiGmail, '#d83930', 'Gmail')
add(SiGooglemaps, '#269766', 'Google Maps', '谷歌地图')
add(SiYoutube, '#ea2529', 'YouTube')
add(SiNetflix, '#ac0615', 'Netflix', '网飞')
add(SiInstagram, '#e44184', 'Instagram', 'IG')
add(SiReddit, '#f94700', 'Reddit')
add(SiTelegram, '#239cd4', 'Telegram', '电报')
add(SiWhatsapp, '#1fbc65', 'WhatsApp')
add(SiX, '#17181c', 'X', 'Twitter', '推特')
add(SiDiscord, '#5865f2', 'Discord')
add(SiSlack, '#571756', 'Slack')
add(SiFigma, '#202022', 'Figma')
add(SiNotion, '#242424', 'Notion')
add(SiOpenai, '#111827', 'OpenAI', 'ChatGPT', 'Codex')
add(SiClaude, '#d46c4d', 'Claude')
add(SiGooglegemini, '#565aea', 'Gemini', 'Google Gemini')
add(SiGithub, '#202327', 'GitHub', 'GitHub Desktop')
add(VscVscode, '#167dcc', 'Visual Studio Code', 'VS Code', 'Code')
add(SiSteam, '#193252', 'Steam', 'Steam Mobile')
add(SiPlaystation, '#0740b0', 'PS App', 'PlayStation App')

type Props = { device: AppEvent['device']; app?: AppEvent; now: number }

export function AppScreen({ device, app, now }: Props) {
  const tr = useT()

  const Device = device === 'iPhone' ? Smartphone : Laptop
  // Only a manual preview can select an app scene without a matching report.
  const name = app?.app.trim() || (device === 'iPhone' ? (tr.en ? 'WeChat' : '微信') : 'Safari')
  const logo = logos.get(key(name))
  const width = name.replace(/[^\x20-\x7e]/g, 'xx').length
  return (
    <div className="broadcast tv-app" data-device={device}>
      <span className="tv-logo" style={{ backgroundColor: logo?.color }} aria-hidden="true">
        {logo ? <logo.Icon /> : Array.from(name)[0]?.toUpperCase()}
      </span>
      <strong title={name} data-length={width > 24 ? 'long' : width > 14 ? 'medium' : 'short'}>
        {name}
      </strong>
      <span className="tv-app-time">
        <Device aria-hidden="true" />
        {device} · {app ? appAge(app.at, now) : tr('3 分钟前')}
      </span>
      {!app && <span className="tv-sample">{tr('示例')}</span>}
    </div>
  )
}
