export interface Profile {
  name: string
  handle: string
  avatar: number
  photo?: string
  interests?: string[]
}
export const avatarUrl = (id: number) => './avatars/' + id + '.webp'
const key = 'ragebait.profile.v1'
const presets = ['纯路人甲', '理性客观中立人', '懂哥本哥', '有空再展开', '窗边的收音机', '今天先潜水', '半糖围观员']
export function randomName(previous = '') {
  const candidates = presets.filter(name => name !== previous)
  return candidates[Math.floor(Math.random() * candidates.length)]
}
export function validProfile(value: Profile) {
  const name = value.name.trim()
  const length = [...new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(name)].length
  return length >= 2 && length <= 16 && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(name) &&
    !/^[\s\p{Cf}\p{M}]*$/u.test(name) && /^[a-z0-9_]{2,24}$/i.test(value.handle) &&
    Number.isInteger(value.avatar) && value.avatar >= 0 && value.avatar < 8
}
export function loadProfile(): Profile | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null') as Profile
    if (!value || !validProfile(value)) return null
    if (value.photo && !/^data:image\/(webp|jpeg);base64,[a-z0-9+/=]{1,40960}$/i.test(value.photo)) delete value.photo
    if (!Array.isArray(value.interests)) value.interests = []
    else value.interests = value.interests.filter((x): x is string => typeof x === 'string')
    return value
  } catch { return null }
}
export function saveProfile(value: Profile) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}
export async function cropAvatar(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const ctx = canvas.getContext('2d')
    if (!ctx || !side) throw Error()
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 128, 128)
    for (const quality of [.85, .65, .45]) {
      for (const format of ['image/webp', 'image/jpeg']) {
        const data = canvas.toDataURL(format, quality)
        if (data.startsWith('data:' + format) && atob(data.split(',')[1]).length <= 30720) return data
      }
    }
    throw Error()
  } finally { URL.revokeObjectURL(url) }
}
