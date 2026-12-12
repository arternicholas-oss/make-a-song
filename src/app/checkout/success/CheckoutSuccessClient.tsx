'use client'

import { useEffect, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { trackMetaEvent } from '@/components/MetaPixel'

const LOAD_LINES = [
  'Warming up the studio… 🎹',
  'Weaving in that memory you shared… ✍️',
  'Finding the perfect rhyme… 🎯',
  'Setting the groove… 🎸',
  'Polishing the chorus… ✨',
  'Almost there… 🎶',
]

export default function CheckoutSuccessClient() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const sessionId = searchParams.get('session_id')

  const [loadLine, setLoadLine] = useState(0)
  const [error, setError] = useState('')
  const [albumTrackCount, setAlbumTrackCount] = useState(0)
  const [tracksReady, setTracksReady] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setLoadLine(l => (l + 1) % LOAD_LINES.length), 1800)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!sessionId) { setError('Missing session. Please check your email for your song link.'); return }

    let attempts = 0
    let isAlbumOrder = false
    let purchaseTracked = false
    const trackPurchase = (amountCents = 1499) => {
      if (purchaseTracked) return
      const storageKey = `masay-meta-purchase:${sessionId}`
      if (sessionStorage.getItem(storageKey)) {
        purchaseTracked = true
        return
      }
      // The Stripe session ID is a private order lookup token. Remove it from
      // the address before sending the Purchase event to Meta.
      window.history.replaceState(window.history.state, '', window.location.pathname)
      sessionStorage.setItem(storageKey, '1')
      trackMetaEvent('Purchase', { currency: 'USD', value: amountCents / 100 })
      purchaseTracked = true
    }
    const maxAttempts = 150           // up to five minutes for multi-track album generation
    const retryAtAttempts = [15, 30]  // fire self-healing retries at 30s and 60s
    let retriedAt = new Set<number>()

    const poll = async () => {
      try {
        const res = await fetch(`/api/song-by-session?session_id=${sessionId}`)
        if (res.ok) {
          const data = await res.json()
          if (data.paid) trackPurchase(data.amountCents)
          if (data.albumTrackCount > 1) {
            isAlbumOrder = true
            setAlbumTrackCount(data.albumTrackCount)
            setTracksReady(data.tracksReady || 0)
            if (data.status === 'failed' || data.status === 'refunded') {
              setError('We hit a problem finishing the album. Check your email for an update or contact support.')
              return
            }
            if (data.albumUrl) {
              router.replace(data.albumUrl)
              return
            }
          } else if (data.songId) {
            router.replace(`/song/${data.songId}`)
            return
          }
        }
      } catch (e) { /* ignore polling errors */ }

      attempts++

      // Self-healing: if we've been polling a while with no song, fire the
      // retry endpoint. It's safe to call multiple times — it short-circuits
      // if a song already exists or if generation is in flight.
      if (!isAlbumOrder && retryAtAttempts.includes(attempts) && !retriedAt.has(attempts)) {
        retriedAt.add(attempts)
        fetch('/api/retry-generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        }).catch(() => { /* non-critical */ })
      }

      if (attempts >= maxAttempts) {
        setError('Your song is taking a little longer than expected. Check your email — we\'ll send it there too.')
        return
      }

      setTimeout(poll, 2000)
    }

    setTimeout(poll, 2000)
  }, [sessionId, router])

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 24px',
      textAlign: 'center',
      background: '#FFF9F0',
      fontFamily: "'DM Sans', sans-serif",
    }}>
      {error ? (
        <div style={{ maxWidth: 440 }}>
          <div style={{ fontSize: 48, marginBottom: 24 }}>📧</div>
          <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: 28, fontWeight: 700, color: '#1a1410', marginBottom: 12 }}>
            Still writing…
          </h2>
          <p style={{ fontSize: 16, color: '#9A8F88', lineHeight: 1.6 }}>{error}</p>
        </div>
      ) : (
        <>
          <div style={{ position: 'relative', width: 110, height: 110, marginBottom: 40 }}>
            <div style={{
              width: 110, height: 110, borderRadius: '50%',
              background: 'conic-gradient(#FF6B6B, #FFD93D, #6BCB77, #4ECDC4, #C77DFF, #FF9F43, #FF6B6B)',
              animation: 'spin 1.8s linear infinite',
            }} />
            <div style={{ position: 'absolute', top: '22%', left: '22%', right: '22%', bottom: '22%', borderRadius: '50%', background: '#FFF9F0' }} />
            <div style={{ position: 'absolute', top: '44%', left: '44%', right: '44%', bottom: '44%', borderRadius: '50%', background: '#1a1410' }} />
          </div>
          <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: 34, fontWeight: 700, color: '#1a1410', marginBottom: 14 }}>
            {albumTrackCount > 1 ? 'Building your family album…' : 'Writing your song…'}
          </h2>
          <p style={{ fontSize: 16, color: '#9A8F88', animation: 'pulse 1.8s ease infinite' }}>
            {albumTrackCount > 1 ? `Creating track ${Math.min(tracksReady + 1, albumTrackCount)} of ${albumTrackCount} and preparing the cover art…` : LOAD_LINES[loadLine]}
          </p>
          <p style={{ fontSize: 13, color: '#9A8F88', marginTop: 40 }}>
            We&apos;ll email the finished gift page to you when it’s ready.
          </p>
        </>
      )}

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,700&family=DM+Sans:wght@400&display=swap');
        @keyframes spin  { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100%{opacity:1;} 50%{opacity:0.45;} }
      `}</style>
    </div>
  )
}
