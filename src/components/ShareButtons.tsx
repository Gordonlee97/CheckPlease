import { Copy, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'

interface Props {
  sharing: boolean
  onShare: () => void
  onCopy: () => void
}

export function ShareButtons({ sharing, onShare, onCopy }: Props) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Button onClick={() => onShare()} disabled={sharing}>
        <Share2 aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
        Share link
      </Button>
      <Button variant="secondary" onClick={() => onCopy()} disabled={sharing}>
        <Copy aria-hidden="true" className="size-[18px]" strokeWidth={1.5} />
        Copy text
      </Button>
    </div>
  )
}
