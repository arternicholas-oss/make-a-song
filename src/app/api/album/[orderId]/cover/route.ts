import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { htmlEscape } from '@/lib/html'

export const runtime = 'nodejs'

export async function GET(_req: NextRequest, { params }: { params: { orderId: string } }) {
  const { data: order } = await supabaseAdmin.from('orders').select('paid, answers, occasion').eq('id', params.orderId).single()
  if (!order?.paid || order.occasion !== 'christmas') return new NextResponse('Not found', { status: 404 })

  const answers = order.answers as any
  const name = htmlEscape(String(answers?.family_album_name || answers?.recipient_name || 'Our Family'))
  const title = htmlEscape(`${name} · Christmas Morning`)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1600" viewBox="0 0 1600 1600">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#102b25"/><stop offset=".58" stop-color="#244b3b"/><stop offset="1" stop-color="#0b1d19"/></linearGradient>
    <radialGradient id="glow"><stop stop-color="#e8c985" stop-opacity=".52"/><stop offset="1" stop-color="#e8c985" stop-opacity="0"/></radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0c5"/><stop offset="1" stop-color="#d6ae61"/></linearGradient>
    <pattern id="snow" width="120" height="120" patternUnits="userSpaceOnUse"><circle cx="18" cy="22" r="2" fill="#fff" opacity=".42"/><circle cx="82" cy="74" r="1.5" fill="#fff" opacity=".3"/><path d="M50 10v14m-7-7h14m-12-5 10 10m0-10L45 22" stroke="#fff" stroke-width="1.5" opacity=".25"/></pattern>
  </defs>
  <rect width="1600" height="1600" fill="url(#bg)"/>
  <rect width="1600" height="1600" fill="url(#snow)"/>
  <circle cx="1115" cy="500" r="510" fill="url(#glow)"/>
  <circle cx="1115" cy="500" r="190" fill="#f5dfa8" opacity=".9"/>
  <path d="M0 1170 Q260 1000 530 1160 T1080 1120 T1600 1080 V1600 H0Z" fill="#0a1b17" opacity=".72"/>
  <path d="M0 1295 Q320 1120 620 1280 T1240 1220 T1600 1250 V1600 H0Z" fill="#081713" opacity=".78"/>
  <g transform="translate(795 640)">
    <path d="M0 0 -210 440h420Z" fill="#0b211b" stroke="#c9a75f" stroke-width="5"/>
    <path d="M0 115 -165 445h330Z" fill="#14362a" stroke="#d8ba76" stroke-width="4"/>
    <path d="M0 245 -112 460h224Z" fill="#1b4936" stroke="#e3c77f" stroke-width="4"/>
    <rect x="-30" y="430" width="60" height="92" fill="#895c3c"/>
    <path d="M0 -48 22 -2h-44Z" fill="url(#gold)"/>
    <circle cx="-92" cy="255" r="18" fill="#d88965"/><circle cx="87" cy="190" r="18" fill="#e9ce83"/>
    <circle cx="38" cy="370" r="16" fill="#d88965"/><circle cx="-140" cy="385" r="14" fill="#e9ce83"/>
  </g>
  <text x="120" y="175" fill="#e8c985" font-family="Arial,sans-serif" font-size="28" letter-spacing="12">A FAMILY CHRISTMAS ORIGINAL</text>
  <path d="M120 215h1360" stroke="#e8c985" stroke-opacity=".6" stroke-width="2"/>
  <text x="120" y="1115" fill="#fff7e5" font-family="Georgia,serif" font-size="98" font-weight="700">${title}</text>
  <text x="120" y="1195" fill="#e8c985" font-family="Arial,sans-serif" font-size="27" letter-spacing="7">MADE FROM YOUR FAMILY’S STORIES</text>
  <text x="120" y="1465" fill="#fff7e5" font-family="Arial,sans-serif" font-size="20" letter-spacing="6" opacity=".72">MAKE A SONG ABOUT YOU · CHRISTMAS COLLECTION</text>
</svg>`

  const safeFile = String(answers?.family_album_name || answers?.recipient_name || 'family-christmas')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'family-christmas'
  return new NextResponse(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Content-Disposition': `inline; filename="${safeFile}-album-art.svg"`,
      'Cache-Control': 'private, max-age=3600',
    },
  })
}
