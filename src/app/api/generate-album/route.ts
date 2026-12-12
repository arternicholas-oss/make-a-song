import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { Resend } from 'resend'
import { supabaseAdmin } from '@/lib/supabase'
import { buildPrompt, parseSong, generateSongId } from '@/lib/prompts'
import { generateMusic } from '@/lib/lyria'
import { htmlEscape } from '@/lib/html'
import type { Answers } from '@/lib/types'

export const runtime = 'nodejs'
export const maxDuration = 300

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' })
const resend = new Resend(process.env.RESEND_API_KEY || '')
const TRACK_DIRECTIONS = [
  'A joyful opening song that welcomes everyone into Christmas morning.',
  'A song focused on the family’s favorite Christmas food, ritual, or tradition.',
  'A funny, affectionate song about the family’s inside jokes and lovable quirks.',
  'A tender tribute to the people and generations who make this family feel like home.',
  'A song about a meaningful place, journey, or memory the family shares.',
  'A grateful celebration of the family’s love and the year they have shared.',
  'A warm closing song about carrying these traditions into next Christmas.',
]

export async function POST(req: NextRequest) {
  let orderForFailure: any = null
  const internalSecret = process.env.INTERNAL_API_SECRET || process.env.REFUND_ADMIN_TOKEN || ''
  if (!internalSecret || req.headers.get('x-internal-secret') !== internalSecret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { orderId } = await req.json()
    if (typeof orderId !== 'string') return NextResponse.json({ error: 'Missing orderId' }, { status: 400 })

    const { data: order, error } = await supabaseAdmin.from('orders').select('*').eq('id', orderId).single()
    if (error || !order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    orderForFailure = order
    if (!order.paid) return NextResponse.json({ error: 'Order not paid' }, { status: 403 })

    const count = Number((order.answers as any)?.album_track_count || 1)
    if (![3, 5, 7].includes(count) || order.occasion !== 'christmas') {
      return NextResponse.json({ error: 'This order is not a family album' }, { status: 400 })
    }

    const { data: existing = [] } = await supabaseAdmin
      .from('songs').select('song_id').eq('order_id', order.id).order('created_at', { ascending: true })
    if (existing.length >= count) {
      await supabaseAdmin.from('orders').update({ status: 'completed', generation_completed_at: new Date().toISOString() }).eq('id', order.id)
      return NextResponse.json({ ok: true, alreadyComplete: true })
    }

    const answers = order.answers as Answers
    const recipient = (answers as any).recipient_name || 'Your family'
    const basePrompt = buildPrompt(answers)
    const missing = count - existing.length

    // Draft all remaining lyrics first; then render them together so the tracks
    // have distinct story roles while sharing the same family, genre, and mood.
    const drafts = await Promise.all(Array.from({ length: missing }, async (_, offset) => {
      const index = existing.length + offset
      const trackPrompt = `${basePrompt}

FAMILY ALBUM TRACK ${index + 1} OF ${count}:
Creative direction: ${TRACK_DIRECTIONS[index]}
Write a distinct song that belongs on the same family Christmas album. Focus on this direction and use the supplied real details naturally. Avoid reusing a chorus or central image from the other songs. Return the required TITLE and song sections only.`
      const msg = await anthropic.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content: trackPrompt }],
      })
      const raw = msg.content.map(b => b.type === 'text' ? b.text : '').join('\n')
      const parsed = parseSong(raw)
      if (!parsed.title || parsed.sections.length < 3) throw new Error(`Track ${index + 1} lyric generation failed`)
      return { index, parsed }
    }))

    const rendered = await Promise.all(drafts.map(async ({ index, parsed }) => {
      const lyrics = parsed.sections.map(s => `[${s.label}]\n${s.lines.join('\n')}`).join('\n\n')
      const music = await generateMusic(
        lyrics,
        order.genre,
        order.tone || (answers as any).tone || 'heartfelt',
        parsed.title,
        (answers as any).voice || 'either',
        'christmas'
      )
      const songId = generateSongId()
      const buffer = Buffer.from(music.audioBase64, 'base64')
      const path = `${songId}.mp3`
      const upload = await supabaseAdmin.storage.from('songs-audio-private').upload(path, buffer, {
        contentType: music.mimeType, upsert: true,
      })
      if (upload.error) throw new Error(`Track ${index + 1} audio storage failed`)

      const { data: signed } = await supabaseAdmin.storage.from('songs-audio-private').createSignedUrl(path, 60 * 60 * 24 * 7)
      return { index, songId, parsed, audioUrl: signed?.signedUrl || null }
    }))

    for (const track of rendered.sort((a, b) => a.index - b.index)) {
      const { error: insertError } = await supabaseAdmin.from('songs').insert({
        song_id: track.songId,
        order_id: order.id,
        title: track.parsed.title,
        sections: track.parsed.sections,
        recipient_name: recipient,
        genre: order.genre,
        tone: order.tone || (answers as any).tone || 'heartfelt',
        occasion: 'christmas',
        is_brand: false,
        regen_count: 0,
        audio_url: track.audioUrl,
        email: order.email,
      })
      if (insertError) throw new Error(`Track ${track.index + 1} could not be saved`)
    }

    const { data: allSongs = [] } = await supabaseAdmin
      .from('songs').select('song_id, title').eq('order_id', order.id).order('created_at', { ascending: true })
    if (allSongs.length < count) throw new Error('The album is incomplete')

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://makeasongaboutyou.com'
    const albumUrl = `${appUrl}/album/${order.id}`
    const safeRecipient = htmlEscape(recipient)
    const trackList = allSongs.map((song: any, i: number) =>
      `<li style="padding:8px 0;border-bottom:1px solid #eee">${i + 1}. ${htmlEscape(song.title || 'Christmas song')}</li>`
    ).join('')

    await supabaseAdmin.from('orders').update({
      status: 'completed',
      generation_completed_at: new Date().toISOString(),
      answers: { ...(order.answers as Record<string, unknown>), album_track_count: count, album_ready: true },
    }).eq('id', order.id)

    if (order.email) {
      try {
        await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || 'songs@makeasongaboutyou.com',
        to: order.email,
        subject: `Your Christmas album for ${recipient} is ready 🎄`,
        html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:32px;background:#fffaf0;color:#17382c">
          <p style="letter-spacing:.15em;text-transform:uppercase;color:#987b43;font-size:12px">A family gift for Christmas morning</p>
          <h1 style="font-family:Georgia,serif;font-size:34px">The album is ready, ${safeRecipient}!</h1>
          <p>Your ${count}-song family album is ready to play and download.</p>
          <ol style="padding-left:22px;line-height:1.6">${trackList}</ol>
          <p style="margin:28px 0"><a href="${albumUrl}" style="background:#17382c;color:#fff;text-decoration:none;padding:14px 22px;border-radius:24px;display:inline-block">Open the family album →</a></p>
          <p style="font-size:13px;color:#777">The album page includes custom cover art, the full tracklist, and MP3 downloads.</p>
        </div>`,
        })
      } catch (emailErr) {
        console.error('[generate-album] album ready email failed:', emailErr)
      }
    }

    return NextResponse.json({ ok: true, albumUrl, tracks: allSongs.length })
  } catch (err) {
    console.error('[generate-album] failed:', err)
    if (orderForFailure?.id) {
      await supabaseAdmin.from('orders').update({ status: 'failed', failed_at: new Date().toISOString(), failure_reason: 'album_generation_failed' }).eq('id', orderForFailure.id)
      const appUrl = process.env.NEXT_PUBLIC_APP_URL
      const refundToken = process.env.REFUND_ADMIN_TOKEN
      if (appUrl && refundToken && orderForFailure.session_id) {
        await fetch(`${appUrl}/api/refund`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-refund-admin-token': refundToken },
          body: JSON.stringify({ sessionId: orderForFailure.session_id, reason: 'album_generation_failed' }),
        }).catch(refundErr => console.error('[generate-album] refund trigger failed:', refundErr))
      }
    }
    return NextResponse.json({ error: 'Album generation failed' }, { status: 500 })
  }
}
