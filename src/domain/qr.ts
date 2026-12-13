import QRCode from 'qrcode'
import type { QrErrorCorrection } from './types'

export interface QrMatrix {
  size: number
  /** SVG path in module units, drawing every dark module. */
  path: string
}

export function qrFits(data: string, ecl: QrErrorCorrection): boolean {
  try {
    QRCode.create(data, { errorCorrectionLevel: ecl })
    return true
  } catch {
    return false
  }
}

/** Build a QR code matrix as an SVG path. Returns null when the data does not fit. */
export function qrMatrix(data: string, ecl: QrErrorCorrection): QrMatrix | null {
  if (!data) return null
  try {
    const qr = QRCode.create(data, { errorCorrectionLevel: ecl })
    const { size, data: bits } = qr.modules
    let path = ''
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (bits[y * size + x]) path += `M${x} ${y}h1v1h-1z`
      }
    }
    return { size, path }
  } catch {
    return null
  }
}
