/** Public update feeds may redirect only to another HTTPS URL. */
export async function fetchHttps(url: string, init: RequestInit, fetcher: typeof fetch = fetch): Promise<Response> {
  for (let redirects = 0; redirects <= 5; redirects++) {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('Update URLs must use HTTPS without credentials')
    const response = await fetcher(parsed.href, {...init, redirect: 'manual'})
    if (![301, 302, 303, 307, 308].includes(response.status)) return response
    const location = response.headers.get('location')
    await response.body?.cancel()
    if (!location) throw new Error('Update redirect has no destination')
    url = new URL(location, parsed).href
  }
  throw new Error('Too many update redirects')
}
