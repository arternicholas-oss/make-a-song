'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

const META_PIXEL_ID = '1062596827191427'
const PUBLIC_TRACKING_PATHS = new Set(['/', '/christmas'])

type Fbq = ((...args: any[]) => void) & {
  callMethod?: (...args: any[]) => void
  queue?: any[]
  push?: (...args: any[]) => void
  loaded?: boolean
  version?: string
}

type PixelWindow = Window & { fbq?: Fbq; _fbq?: Fbq }

function initializeMetaPixel() {
  const target = window as PixelWindow
  if (target.fbq) return

  const fbq = function (...args: any[]) {
    if (fbq.callMethod) fbq.callMethod.apply(fbq, args)
    else fbq.queue?.push(args)
  } as Fbq

  fbq.push = fbq
  fbq.loaded = true
  fbq.version = '2.0'
  fbq.queue = []
  target.fbq = fbq
  target._fbq = fbq

  const script = document.createElement('script')
  script.async = true
  script.src = 'https://connect.facebook.net/en_US/fbevents.js'
  const firstScript = document.getElementsByTagName('script')[0]
  if (firstScript?.parentNode) firstScript.parentNode.insertBefore(script, firstScript)
  else document.head.appendChild(script)

  fbq('init', META_PIXEL_ID)
}

export function trackMetaEvent(eventName: string, parameters?: Record<string, string | number>) {
  if (typeof window === 'undefined') return
  ;(window as PixelWindow).fbq?.('track', eventName, parameters)
}

export function MetaPixel() {
  const pathname = usePathname()

  useEffect(() => {
    const shouldLoadPixel = PUBLIC_TRACKING_PATHS.has(pathname) || pathname === '/checkout/success'
    if (!shouldLoadPixel) return

    initializeMetaPixel()
    if (PUBLIC_TRACKING_PATHS.has(pathname)) trackMetaEvent('PageView')
  }, [pathname])

  return null
}
