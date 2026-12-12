import { notFound } from 'next/navigation'
import { supabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

export default async function AlbumPage({ params }: { params: { orderId: string } }) {
  const { data: order } = await supabaseAdmin.from('orders').select('id, paid, status, answers, occasion, genre').eq('id', params.orderId).single()
  if (!order?.paid || order.occasion !== 'christmas' || order.status !== 'completed') notFound()

  const { data: songs = [] } = await supabaseAdmin.from('songs')
    .select('song_id, title, sections, genre')
    .eq('order_id', order.id)
    .order('created_at', { ascending: true })
  const count = Number((order.answers as any)?.album_track_count || 1)
  if (count < 3 || songs.length < count) notFound()

  const name = String((order.answers as any)?.family_album_name || (order.answers as any)?.recipient_name || 'Your Family')
  return (
    <main style={{ minHeight: '100vh', background: '#102b25', color: '#fff7e5', padding: '36px 20px 80px', fontFamily: 'Arial,sans-serif' }}>
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <p style={{ color: '#e8c985', textTransform: 'uppercase', letterSpacing: '.18em', fontSize: 11, fontWeight: 700 }}>Made for Christmas morning</p>
        <h1 style={{ fontFamily: 'Georgia,serif', fontSize: 'clamp(34px,7vw,64px)', lineHeight: 1.05, margin: '12px 0 30px' }}>{name}&apos;s Family Christmas Album</h1>
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,300px),1fr))', gap: 30, alignItems: 'center', marginBottom: 42 }}>
          <img src={`/api/album/${order.id}/cover`} alt={`Custom Christmas album artwork for ${name}`} style={{ width: '100%', display: 'block', borderRadius: 12, boxShadow: '0 22px 60px rgba(0,0,0,.4)' }} />
          <div>
            <p style={{ color: 'rgba(255,247,229,.74)', lineHeight: 1.7 }}>A collection built from the people, traditions, and memories that make your Christmas feel like home.</p>
            <a href={`/api/album/${order.id}/cover`} download style={{ display: 'inline-block', marginTop: 8, background: '#e8c985', color: '#17382c', textDecoration: 'none', fontWeight: 800, padding: '13px 19px', borderRadius: 99 }}>Download album artwork</a>
          </div>
        </section>
        <h2 style={{ fontFamily: 'Georgia,serif', fontSize: 32, margin: '0 0 20px' }}>The songs</h2>
        <div style={{ display: 'grid', gap: 16 }}>
          {songs.slice(0, count).map((song: any, index: number) => (
            <article key={song.song_id} style={{ background: '#fffaf0', color: '#17382c', borderRadius: 18, padding: 22 }}>
              <p style={{ margin: '0 0 8px', fontSize: 11, color: '#987b43', fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase' }}>Track {String(index + 1).padStart(2, '0')}</p>
              <h3 style={{ fontFamily: 'Georgia,serif', fontSize: 24, margin: '0 0 14px' }}>{song.title}</h3>
              <audio controls preload="none" src={`/api/audio/${song.song_id}`} style={{ width: '100%' }} />
              <a href={`/api/audio/${song.song_id}?dl=1`} download style={{ display: 'inline-block', marginTop: 12, color: '#17382c', fontWeight: 700 }}>Download MP3 ↓</a>
            </article>
          ))}
        </div>
        <p style={{ color: 'rgba(255,247,229,.55)', fontSize: 12, marginTop: 30 }}>Keep this link to revisit and share your family album.</p>
      </div>
    </main>
  )
}
