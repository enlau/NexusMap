import { describe, expect, it } from 'vitest'
import { parsePublicConfig } from './config'

describe('public environment config', () => {
  it('supports fixture-only boot and normalizes a valid origin', () => {
    expect(parsePublicConfig({}).apiOrigin).toBeNull()
    expect(
      parsePublicConfig({ VITE_API_ORIGIN: 'https://api.example.com/' })
        .apiOrigin,
    ).toBe('https://api.example.com')
  })
  it('rejects credentials, non-HTTP URLs and paths in the public origin', () => {
    for (const value of [
      'https://user:secret@example.com',
      'file:///etc/hosts',
      'https://example.com/api',
      'not a url',
    ]) {
      expect(() => parsePublicConfig({ VITE_API_ORIGIN: value })).toThrow()
    }
  })
})
