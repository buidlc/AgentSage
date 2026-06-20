export function rateLimiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>()
  return (ip: string): boolean => {
    const now = Date.now()
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < windowMs)
    if (recent.length >= max) return false
    recent.push(now)
    hits.set(ip, recent)
    return true
  }
}
