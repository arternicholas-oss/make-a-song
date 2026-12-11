import type { Metadata } from 'next'
import App from '@/components/App'

const title = 'Their Story. Their Song. Their Christmas. | Make a Song About You'
const description = 'Turn someone you love, a favorite memory, and your Christmas traditions into an original song. Hear a free preview before deciding whether to keep the full song for $50.'

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: 'https://www.makeasongaboutyou.com/christmas' },
  openGraph: {
    title,
    description,
    url: 'https://www.makeasongaboutyou.com/christmas',
    siteName: 'Make a Song About You',
    type: 'website',
    images: ['/og-image.png'],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: ['/og-image.png'],
  },
}

export default function ChristmasPage() {
  return <App campaign="christmas" />
}
