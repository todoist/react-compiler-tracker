import { describe, expect, it } from 'vitest'

import { isSupportedVersion } from './react-compiler.js'

describe('isSupportedVersion', () => {
    it.each([
        ['0.158.0', false],
        ['0.161.9', false],
        ['0.162.0-rc.1', false],
        ['0.162.0', true],
        ['0.163.0', true],
        ['0.1000.0', true],
    ])('%s -> %s', (version, expected) => {
        expect(isSupportedVersion(version)).toBe(expected)
    })
})
