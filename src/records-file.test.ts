import { afterEach, describe, expect, it, vi } from 'vitest'

import { getErrorChanges, load, save } from './records-file.js'

vi.mock('node:fs', () => ({
    existsSync: vi.fn<typeof existsSync>(),
    readFileSync: vi.fn<typeof readFileSync>(),
    writeFileSync: vi.fn<typeof writeFileSync>(),
}))

vi.mock('./react-compiler.js', () => ({
    getVersion: vi.fn<() => string>(() => '0.163.0'),
}))

import { existsSync, readFileSync, writeFileSync } from 'node:fs'

afterEach(() => {
    vi.clearAllMocks()
})

describe('getErrorChanges', () => {
    it('returns empty increases/decreases when no errors in either records', () => {
        const result = getErrorChanges({
            filePaths: ['src/index.ts'],
            existingRecords: {},
            newRecords: {},
        })

        expect(result).toEqual({ increases: {}, decreases: {} })
    })

    it('detects increased errors for a file', () => {
        const result = getErrorChanges({
            filePaths: ['src/index.ts'],
            existingRecords: {
                'src/index.ts': { Error: 1 },
            },
            newRecords: {
                'src/index.ts': { Error: 3 },
            },
        })

        expect(result).toEqual({ increases: { 'src/index.ts': 2 }, decreases: {} })
    })

    it('detects decreased errors for a file', () => {
        const result = getErrorChanges({
            filePaths: ['src/index.ts'],
            existingRecords: {
                'src/index.ts': { Error: 5 },
            },
            newRecords: {
                'src/index.ts': { Error: 2 },
            },
        })

        expect(result).toEqual({ increases: {}, decreases: { 'src/index.ts': 3 } })
    })

    it('detects new errors for a file with no previous records', () => {
        const result = getErrorChanges({
            filePaths: ['src/index.ts'],
            existingRecords: {},
            newRecords: {
                'src/index.ts': { Error: 2 },
            },
        })

        expect(result).toEqual({ increases: { 'src/index.ts': 2 }, decreases: {} })
    })

    it('detects all errors fixed - file had errors, now has none', () => {
        const result = getErrorChanges({
            filePaths: ['src/index.ts'],
            existingRecords: {
                'src/index.ts': { Error: 3, Warning: 2 },
            },
            newRecords: {},
        })

        expect(result).toEqual({ increases: {}, decreases: { 'src/index.ts': 5 } })
    })

    it('sums all error types when comparing', () => {
        const result = getErrorChanges({
            filePaths: ['src/index.ts'],
            existingRecords: {
                'src/index.ts': { Error: 1, Warning: 1 },
            },
            newRecords: {
                'src/index.ts': { Error: 2, Warning: 2, Advice: 1 },
            },
        })

        expect(result).toEqual({ increases: { 'src/index.ts': 3 }, decreases: {} })
    })

    it('only checks files in the provided filePaths', () => {
        const result = getErrorChanges({
            filePaths: ['src/index.ts'],
            existingRecords: {
                'src/other.ts': { Error: 0 },
            },
            newRecords: {
                'src/other.ts': { Error: 5 },
            },
        })

        expect(result).toEqual({ increases: {}, decreases: {} })
    })

    it('returns empty for unchanged error counts', () => {
        const result = getErrorChanges({
            filePaths: ['src/index.ts'],
            existingRecords: {
                'src/index.ts': { Error: 2 },
            },
            newRecords: {
                'src/index.ts': { Error: 2 },
            },
        })

        expect(result).toEqual({ increases: {}, decreases: {} })
    })
})

describe('load', () => {
    it('returns null when file does not exist', () => {
        vi.mocked(existsSync).mockReturnValue(false)

        const result = load('/path/to/records.json')

        expect(result).toBeNull()
        expect(existsSync).toHaveBeenCalledWith('/path/to/records.json')
    })

    it('returns parsed records when file exists and is valid JSON', () => {
        const records = {
            recordVersion: 2,
            'react-compiler-version': '0.163.0',
            files: { 'src/index.ts': { Error: 1 } },
        }
        vi.mocked(existsSync).mockReturnValue(true)
        vi.mocked(readFileSync).mockReturnValue(JSON.stringify(records))

        const result = load('/path/to/records.json')

        expect(result).toEqual(records)
        expect(readFileSync).toHaveBeenCalledWith('/path/to/records.json', 'utf8')
    })

    it('returns null when file contains invalid JSON', () => {
        vi.mocked(existsSync).mockReturnValue(true)
        vi.mocked(readFileSync).mockReturnValue('not valid json')

        vi.stubGlobal('console', { warn: vi.fn<typeof console.warn>(), log: console.log })

        const result = load('/path/to/records.json')

        vi.unstubAllGlobals()

        expect(result).toBeNull()
    })
})

describe('save', () => {
    it('writes records to file with sorted file paths', () => {
        save({
            filePaths: ['src/b.ts', 'src/a.ts'],
            recordsPath: '/path/to/records.json',
            compilerErrors: {
                'src/b.ts': { Error: 1 },
                'src/a.ts': { Error: 2 },
            },
            records: null,
        })

        expect(writeFileSync).toHaveBeenCalledWith(
            '/path/to/records.json',
            JSON.stringify(
                {
                    recordVersion: 2,
                    'react-compiler-version': '0.163.0',
                    files: {
                        'src/a.ts': { Error: 2 },
                        'src/b.ts': { Error: 1 },
                    },
                },
                null,
                2,
            ),
        )
    })

    it('removes files with no errors', () => {
        save({
            filePaths: ['src/index.ts'],
            recordsPath: '/path/to/records.json',
            compilerErrors: {
                'src/index.ts': { Error: 0 },
            },
            records: { 'src/index.ts': { Error: 1 } },
        })

        expect(writeFileSync).toHaveBeenCalledWith(
            '/path/to/records.json',
            JSON.stringify(
                {
                    recordVersion: 2,
                    'react-compiler-version': '0.163.0',
                    files: {},
                },
                null,
                2,
            ),
        )
    })

    it('preserves existing records for files not in filePaths', () => {
        save({
            filePaths: ['src/new.ts'],
            recordsPath: '/path/to/records.json',
            compilerErrors: {
                'src/new.ts': { Error: 1 },
            },
            records: { 'src/existing.ts': { Error: 2 } },
        })

        expect(writeFileSync).toHaveBeenCalledWith(
            '/path/to/records.json',
            JSON.stringify(
                {
                    recordVersion: 2,
                    'react-compiler-version': '0.163.0',
                    files: {
                        'src/existing.ts': { Error: 2 },
                        'src/new.ts': { Error: 1 },
                    },
                },
                null,
                2,
            ),
        )
    })
})
