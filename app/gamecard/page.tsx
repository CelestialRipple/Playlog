import { CardPage } from './studio'
import { CardIntro, cardMetadata } from '../playlog-seo'
export const metadata = cardMetadata
export default function Page() {
  return <CardPage intro={<CardIntro />} />
}
