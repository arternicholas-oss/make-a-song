import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

// Called by /checkout/success to poll for song readiness
export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('session_id')

  if (!sessionId) {
    return NextResponse.json({ error: 'Missing session_id' }, { status: 400 })
  }

  // Find order by session_id
  const { data: order } = await supabaseAdmin
    .from('orders')
    .select('id, paid, status, answers')
    .eq('session_id', sessionId)
    .single()

  if (!order || !order.paid) {
    return NextResponse.json({ songId: null, paid: false })
  }

  const albumTrackCount = Number((order.answers as any)?.album_track_count || 1)
  const isChristmas = (order.answers as any)?.campaign === 'christmas-2026'
  const amountCents = isChristmas
    ? ({ 1: 5000, 3: 9900, 5: 14900, 7: 19900 } as Record<number, number>)[albumTrackCount] || 5000
    : 1499
  if (albumTrackCount > 1) {
    const { data: songs = [] } = await supabaseAdmin
      .from('songs').select('song_id').eq('order_id', order.id)
    const ready = order.status === 'completed' && songs.length >= albumTrackCount
    return NextResponse.json({
      songId: null,
      paid: true,
      amountCents,
      albumUrl: ready ? `/album/${order.id}` : null,
      albumTrackCount,
      tracksReady: songs.length,
      status: order.status,
    })
  }

  const { data: song } = await supabaseAdmin
    .from('songs').select('song_id, audio_url')
    .eq('order_id', order.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  return NextResponse.json({ paid: true, amountCents, songId: song?.song_id || null, audioUrl: song?.audio_url || null })
}
