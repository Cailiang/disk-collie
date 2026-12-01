import {describe, expect, it, vi} from 'vitest'
import {fetchHttps} from './https-fetch'

describe('update feed redirects', () => {
  it('follows HTTPS redirects and blocks downgrade before sending another request', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(null, {status: 302, headers: {location: 'https://cdn.example/feed'}})).mockResolvedValueOnce(new Response('feed'))
    expect(await (await fetchHttps('https://example.com/feed', {}, fetcher)).text()).toBe('feed')
    expect(fetcher).toHaveBeenLastCalledWith('https://cdn.example/feed', {redirect: 'manual'})
    fetcher.mockReset().mockResolvedValue(new Response(null, {status: 302, headers: {location: 'http://example.com/feed'}}))
    await expect(fetchHttps('https://example.com/feed', {}, fetcher)).rejects.toThrow('HTTPS')
    expect(fetcher).toHaveBeenCalledOnce()
  })
})
