import { describe, expect, it } from 'vitest'
import { problemWords } from './problemWords'

describe('a blocked camera', () => {
  it('is allowed in the settings of an iPhone', () => {
    const iPhone =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Safari/604.1'
    expect(problemWords('camera-blocked', iPhone).more).toContain('look for Safari in Settings')
  })

  it('is allowed next to the address in other browsers, which also call themselves Safari', () => {
    const android = 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36'
    expect(problemWords('camera-blocked', android).more).toContain('in front of the address')
    expect(problemWords('camera-blocked', android).more).not.toContain('Safari')
  })
})
