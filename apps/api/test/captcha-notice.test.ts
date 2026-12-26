import { describe, it, expect } from 'vitest'
import { noCaptchaProviderNotice } from '../src/captcha-notice'

describe('noCaptchaProviderNotice (#918)', () => {
  it('is LOUD when no provider is configured outside local mode', () => {
    const notice = noCaptchaProviderNotice({})
    expect(notice).not.toBeNull()
    expect(notice).toContain('QUDITO_CAPTCHA_PROVIDER')
    expect(notice).toContain('/forms/submit')
  })

  it('stays loud when QUDITO_MODE names any non-local topology', () => {
    expect(
      noCaptchaProviderNotice({ QUDITO_MODE: 'self-hosted' })
    ).not.toBeNull()
    expect(noCaptchaProviderNotice({ QUDITO_MODE: 'edge' })).not.toBeNull()
    // Fail closed: an operator who forgot QUDITO_MODE on a real server must not get the dev
    // silence, which is why this keys on resolveQuditoMode rather than on NODE_ENV.
    expect(noCaptchaProviderNotice({ QUDITO_MODE: '' })).not.toBeNull()
  })

  it('stays silent in local dev, where the pass-through is the point', () => {
    expect(noCaptchaProviderNotice({ QUDITO_MODE: 'local' })).toBeNull()
  })

  it('says nothing once a provider IS selected — those branches already warn', () => {
    for (const p of ['turnstile', 'recaptcha', 'recaptcha-v3']) {
      expect(noCaptchaProviderNotice({ QUDITO_CAPTCHA_PROVIDER: p })).toBeNull()
      expect(
        noCaptchaProviderNotice({
          QUDITO_CAPTCHA_PROVIDER: p,
          QUDITO_MODE: 'local'
        })
      ).toBeNull()
    }
  })

  it('advertises only providers the boot accepts (#1163: never recaptcha-v3)', () => {
    const notice = String(
      noCaptchaProviderNotice({ QUDITO_MODE: 'self-hosted' })
    )
    expect(notice).toContain('QUDITO_CAPTCHA_PROVIDER=turnstile|recaptcha ')
    expect(notice).not.toContain('recaptcha-v3')
  })

  it('treats a blank provider as unset', () => {
    expect(
      noCaptchaProviderNotice({ QUDITO_CAPTCHA_PROVIDER: '' })
    ).not.toBeNull()
  })

  it('names no secret and echoes no value', () => {
    const notice = String(
      noCaptchaProviderNotice({ QUDITO_MODE: 'self-hosted' })
    )
    expect(notice).not.toContain('SECRET=')
  })
})
