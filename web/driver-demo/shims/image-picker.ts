import i18n from 'i18next'

const yes = async () => ({ granted: true })
export const requestCameraPermissionsAsync = yes, requestMediaLibraryPermissionsAsync = yes
const result = (url: string | null) => (url ? { canceled: false, assets: [{ base64: url.split(',')[1] }] } : { canceled: true, assets: [] })

/** Document d'exemple photographié sur le siège : l'appareil photo n'est pas utilisé dans la démonstration. */
export function sampleDoc(ref = 'M-2026-0135') {
  const c = Object.assign(document.createElement('canvas'), { width: 600, height: 800 }), g = c.getContext('2d')!
  g.fillStyle = '#2a3350'; g.fillRect(0, 0, 600, 800)
  g.translate(300, 400); g.rotate(-0.035); g.translate(-300, -400)
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 30; g.fillStyle = '#fbfaf6'; g.fillRect(62, 62, 476, 676); g.shadowBlur = 0
  g.fillStyle = '#0b1a3c'; g.textAlign = 'center'; g.font = '700 32px sans-serif'; g.fillText(i18n.t('demo.sampleDoc'), 300, 140)
  g.font = '24px sans-serif'; g.fillText(ref, 300, 182)
  g.fillStyle = '#c3cbdd'
  for (let i = 0; i < 9; i++) { g.fillRect(100, 236 + i * 38, 210 - (i % 3) * 34, 10); g.fillRect(400, 236 + i * 38, 96 - (i % 2) * 24, 10) }
  g.strokeStyle = '#8d99b8'; g.lineWidth = 2; g.strokeRect(320, 600, 176, 92)
  g.strokeStyle = '#0a4fc9'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(345, 660); g.bezierCurveTo(375, 590, 385, 700, 415, 640); g.bezierCurveTo(430, 610, 440, 690, 475, 634); g.stroke()
  return c.toDataURL('image/jpeg', 0.85)
}
export const launchCameraAsync = async () => { await new Promise((r) => setTimeout(r, 500)); return result(sampleDoc()) }

/** Image choisie par le visiteur : réduite puis gardée en mémoire, elle ne quitte jamais le navigateur. */
export const launchImageLibraryAsync = () => new Promise<ReturnType<typeof result>>((ok) => {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' })
  input.addEventListener('cancel', () => ok(result(null)))
  input.addEventListener('change', () => {
    const f = input.files?.[0]
    if (!f) return ok(result(null))
    const r = new FileReader()
    r.onerror = () => ok(result(null))
    r.onload = () => {
      const img = new Image()
      img.onerror = () => ok(result(null))
      img.onload = () => {
        const k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) })
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
        ok(result(c.toDataURL('image/jpeg', 0.8)))
      }
      img.src = String(r.result)
    }
    r.readAsDataURL(f)
  })
  input.click()
})
