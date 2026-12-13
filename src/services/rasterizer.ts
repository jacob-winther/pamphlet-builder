import { createApp, h, nextTick } from 'vue'
import { toJpeg } from 'html-to-image'
import PanelRenderer from '@/components/PanelRenderer.vue'
import type { Panel, Size } from '@/domain/types'
import type { RasterImage } from './pdf'

const CSS_DPI = 96

function dataUrlToBytes(url: string): Uint8Array {
  const base64 = url.slice(url.indexOf(',') + 1)
  const bin = atob(base64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function imagesLoaded(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'))
  await Promise.all(
    imgs.map((img) =>
      img.complete ? Promise.resolve() : new Promise<void>((r) => ((img.onload = () => r()), (img.onerror = () => r()))),
    ),
  )
}

/** Render one panel off-screen with the same component the editor uses, at the requested DPI (A3). */
export async function rasterizePanel(panel: Panel, size: Size, dpi: number): Promise<RasterImage> {
  const host = document.createElement('div')
  host.setAttribute('aria-hidden', 'true')
  host.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none;'
  document.body.appendChild(host)
  const app = createApp({ render: () => h(PanelRenderer, { panel, size }) })
  try {
    app.mount(host)
    await nextTick()
    const node = host.firstElementChild as HTMLElement
    await imagesLoaded(node)
    const url = await toJpeg(node, { quality: 0.92, pixelRatio: dpi / CSS_DPI, backgroundColor: panel.background, cacheBust: false })
    return { bytes: dataUrlToBytes(url), format: 'jpg' }
  } finally {
    app.unmount()
    host.remove()
  }
}

export type Rasterizer = typeof rasterizePanel
