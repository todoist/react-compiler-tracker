import { execSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

const fixtureDir = join(import.meta.dirname, '__fixtures__/sample-project')
const recordsPath = join(fixtureDir, '.react-compiler.rec.json')
const configPath = join(fixtureDir, '.react-compiler-tracker.config.json')

const { version: oxcVersion } = createRequire(import.meta.url)('oxc-transform-react/package.json') as {
    version: string
}

function runCLIWithStatus(args: string[] = [], cwd = fixtureDir): { output: string; status: number } {
    const cliPath = join(import.meta.dirname, 'index.ts')
    try {
        const output = execSync(`npm exec --no -- tsx ${cliPath} ${args.join(' ')} 2>&1`, {
            cwd,
            encoding: 'utf8',
            stdio: ['pipe', 'pipe', 'pipe'],
        })
        return { output, status: 0 }
    } catch (error) {
        const execError = error as { status?: number; stderr?: string; stdout?: string }
        return { output: execError.stderr || execError.stdout || '', status: execError.status ?? 1 }
    }
}

function runCLI(args: string[] = [], cwd = fixtureDir): string {
    return runCLIWithStatus(args, cwd).output
}

describe('CLI', () => {
    afterEach(() => {
        if (existsSync(recordsPath)) {
            rmSync(recordsPath)
        }
        if (existsSync(configPath)) {
            rmSync(configPath)
        }
    })

    describe('no flag (default check-all)', () => {
        it('runs check on all files when no flag provided', () => {
            const output = runCLI()

            expect(output).toContain('🔍 Checking all 5 source files for React Compiler errors…')
            expect(output).toContain('⚠️  Found 5 React Compiler issues across 2 files')
            expect(existsSync(recordsPath)).toBe(false)
        })

        it('--show-errors works with default check-all', () => {
            const output = runCLI(['--show-errors'])

            expect(output).toContain('Found 5 React Compiler issues')
            expect(output).toContain('Errors:')
            expect(output).toContain('src/bad-hook.ts: Line 12: Cannot access refs during render (x2)')
            expect(output).toContain('src/bad-hook.ts: Line 13: Cannot access refs during render')
            expect(output).toContain('src/bad-component.tsx: Line 9: Hooks must always be called in a consistent order')
        })
    })

    describe('--check-files', () => {
        it('accepts --check-files flag with file arguments', () => {
            const output = runCLI(['--check-files', 'src/bad-component.tsx', 'src/bad-hook.ts'])

            expect(output).toContain('🔍 Checking 2 files for React Compiler errors…')
            expect(output).toContain('React Compiler errors have increased in:')
            expect(output).toContain('• src/bad-component.tsx: +2')
            expect(output).toContain('• src/bad-hook.ts: +3')
            expect(output).toContain('Please fix the errors and run the command again.')
            expect(output).not.toContain('src/good-component.tsx')
            expect(output).not.toContain('src/good-hook.ts')
            expect(existsSync(recordsPath)).toBe(false)
        })

        it('warns only once when the records file contains invalid JSON', () => {
            writeFileSync(recordsPath, '{')

            const output = runCLI(['--check-files', 'src/bad-hook.ts'])

            expect(output.match(/Failed to parse existing tracking file/g)).toHaveLength(1)
            expect(output).toContain('• src/bad-hook.ts: +3')
        })

        it('errors when file does not exist', () => {
            const output = runCLI(['--check-files', 'src/nonexistent-file.tsx'])

            expect(output).toContain('File not found: src/nonexistent-file.tsx')
        })

        it('handles shell-escaped file paths with $ character', () => {
            // Simulate what CI tools do when passing filenames with $ through shell variables
            const output = runCLI(['--check-files', 'src/route.\\$param.tsx'])

            expect(output).toContain('🔍 Checking 1 file for React Compiler errors…')
            expect(output).not.toContain('File not found')
        })

        it('--show-errors shows detailed error info', () => {
            const output = runCLI(['--check-files', '--show-errors', 'src/bad-hook.ts'])

            expect(output).toContain('React Compiler errors have increased')
            expect(output).toContain('Errors:')
            expect(output).toContain('src/bad-hook.ts: Line 12: Cannot access refs during render (x2)')
            expect(output).toContain('src/bad-hook.ts: Line 13: Cannot access refs during render')
        })

        it('--show-errors shows errors even when no increase', () => {
            runCLI(['--overwrite'])
            const output = runCLI(['--check-files', '--show-errors', 'src/bad-hook.ts'])

            expect(output).toContain('Errors:')
            expect(output).toContain('src/bad-hook.ts: Line 12: Cannot access refs during render (x2)')
            expect(output).toContain('src/bad-hook.ts: Line 13: Cannot access refs during render')
            expect(output).not.toContain('React Compiler errors have increased')
            expect(output).toContain('✅ No new React Compiler errors')
        })
    })

    describe('--overwrite', () => {
        it('accepts --overwrite flag', () => {
            const output = runCLI(['--overwrite'])

            expect(output).toContain('🔍 Checking all 5 source files for React Compiler errors and recreating records…')
            expect(output).toContain(
                '✅ Records saved to .react-compiler.rec.json. Found 5 total React Compiler issues across 2 files',
            )

            const records = JSON.parse(readFileSync(recordsPath, 'utf8'))
            expect(records.recordVersion).toBe(2)
            expect(records['react-compiler-version']).toBe(oxcVersion)
            expect(records.files).toEqual({
                'src/bad-component.tsx': {
                    Error: 1,
                    Advice: 1,
                },
                'src/bad-hook.ts': {
                    Error: 3,
                },
            })
        })

        it('--show-errors shows detailed errors while saving', () => {
            const output = runCLI(['--overwrite', '--show-errors'])

            expect(output).toContain('Records saved to')
            expect(output).toContain('Errors:')
            expect(output).toContain('src/bad-hook.ts: Line 12: Cannot access refs during render (x2)')
            expect(output).toContain('src/bad-hook.ts: Line 13: Cannot access refs during render')
            expect(output).toContain('src/bad-component.tsx: Line 9: Hooks must always be called in a consistent order')
        })
    })

    describe('--stage-record-file', () => {
        it('exits cleanly when no files provided', () => {
            const output = runCLI(['--stage-record-file'])

            expect(output).toContain('✅ No files to check')
        })

        it('checks provided files and reports increased errors', () => {
            const output = runCLI(['--stage-record-file', 'src/bad-component.tsx', 'src/bad-hook.ts'])

            expect(output).toContain('🔍 Checking 2 files for React Compiler errors and updating records…')
            expect(output).toContain('React Compiler errors have increased in:')
            expect(output).toContain('• src/bad-component.tsx: +2')
            expect(output).toContain('• src/bad-hook.ts: +3')
        })

        it('--stage-record-file --show-errors shows detailed errors', () => {
            const output = runCLI(['--stage-record-file', '--show-errors', 'src/bad-hook.ts'])

            expect(output).toContain('React Compiler errors have increased')
            expect(output).toContain('Errors:')
            expect(output).toContain('src/bad-hook.ts: Line 12: Cannot access refs during render (x2)')
            expect(output).toContain('src/bad-hook.ts: Line 13: Cannot access refs during render')
        })

        it('--stage-record-file --show-errors shows errors even when no increase', () => {
            runCLI(['--overwrite'])
            const output = runCLI(['--stage-record-file', '--show-errors', 'src/bad-hook.ts'])

            expect(output).toContain('Errors:')
            expect(output).toContain('src/bad-hook.ts: Line 12: Cannot access refs during render (x2)')
            expect(output).toContain('src/bad-hook.ts: Line 13: Cannot access refs during render')
            expect(output).not.toContain('React Compiler errors have increased')
        })

        it('checks provided files with existing records', () => {
            // First create records
            runCLI(['--overwrite'])

            // Then check staged files - should pass since errors match records
            const output = runCLI(['--stage-record-file', 'src/bad-component.tsx', 'src/good-component.tsx'])

            expect(output).toContain('🔍 Checking 2 files for React Compiler errors and updating records…')
            // The staging step may fail in test environment due to gitignore,
            // but the important thing is that error checking passed
            expect(output).not.toContain('React Compiler errors have increased')
        })

        it('removes deleted files from records', () => {
            // First create records
            runCLI(['--overwrite'])

            // Manually add a fake entry to records simulating a previously tracked file
            let records = JSON.parse(readFileSync(recordsPath, 'utf8'))
            records.files['src/deleted-file.tsx'] = { Error: 2 }
            writeFileSync(recordsPath, JSON.stringify(records, null, 2))

            // Verify the fake entry is in records
            records = JSON.parse(readFileSync(recordsPath, 'utf8'))
            expect(records.files['src/deleted-file.tsx']).toEqual({ Error: 2 })

            // Run --stage-record-file WITHOUT the deleted file in arguments
            // (simulating lint-staged which doesn't pass deleted files)
            // The tool should auto-detect that src/deleted-file.tsx no longer exists
            const output = runCLI(['--stage-record-file', 'src/good-component.tsx'])

            expect(output).toContain('🗑️  Removing 1 deleted file from records:')
            expect(output).toContain('• src/deleted-file.tsx')
            expect(output).toContain('🔍 Checking 1 file for React Compiler errors')
            expect(output).not.toContain('File not found')

            // Verify the deleted file was removed from records
            records = JSON.parse(readFileSync(recordsPath, 'utf8'))
            expect(records.files['src/deleted-file.tsx']).toBeUndefined()
        })

        it('exits cleanly when only deleted files provided', () => {
            // First create records
            runCLI(['--overwrite'])

            // Run with only deleted files
            const output = runCLI(['--stage-record-file', 'src/deleted1.tsx', 'src/deleted2.tsx'])

            // Should log the deleted files being removed
            expect(output).toContain('🗑️  Removing 2 deleted files from records:')
            expect(output).toContain('• src/deleted1.tsx')
            expect(output).toContain('• src/deleted2.tsx')
            // Should show clear message when no existing files
            expect(output).toContain('📁 No existing files to check.')
            expect(output).not.toContain('File not found')
        })
    })

    describe('unsupported Oxc version', () => {
        afterEach(() => {
            vi.unstubAllEnvs()
        })

        it('stops every command and leaves records untouched', () => {
            const records = JSON.stringify({ recordVersion: 2, 'react-compiler-version': '0.158.0', files: {} })
            writeFileSync(recordsPath, records)
            vi.stubEnv(
                'NODE_OPTIONS',
                `--require ${join(import.meta.dirname, '__fixtures__/unsupported-oxc-preload.cjs')}`,
            )

            for (const args of [['--overwrite'], ['--check-files', 'src/bad-hook.ts'], ['--stage-record-file'], []]) {
                const { output, status } = runCLIWithStatus(args)

                expect(status).toBe(1)
                expect(output).toContain('oxc-transform-react@0.158.0 is installed')
                expect(output).toContain('Upgrade oxc-transform-react to 0.162.0 or newer')
                expect(readFileSync(recordsPath, 'utf8')).toBe(records)
            }
        })
    })

    describe('records compatibility', () => {
        it.each([
            {
                name: 'records from an older version of the tracker',
                records: { recordVersion: 1, 'react-compiler-version': '1.0.0' },
                expected: 'were created by a different version of the tracker',
                fix: 'Run the tracker with --overwrite',
            },
            {
                name: 'records from an older Oxc version',
                records: { recordVersion: 2, 'react-compiler-version': '0.1.0' },
                expected: `created with oxc-transform-react@0.1.0, but oxc-transform-react@${oxcVersion} is installed`,
                fix: 'Run the tracker with --overwrite',
            },
            {
                name: 'records from a newer Oxc version',
                records: { recordVersion: 2, 'react-compiler-version': '999.0.0' },
                expected: `created with oxc-transform-react@999.0.0, but oxc-transform-react@${oxcVersion} is installed`,
                fix: 'Reinstall your dependencies',
            },
        ])('stops on $name', ({ records, expected, fix }) => {
            const recordsContent = JSON.stringify({ ...records, files: { 'src/bad-hook.ts': { Error: 3 } } })
            writeFileSync(recordsPath, recordsContent)

            for (const command of ['--check-files', '--stage-record-file']) {
                for (const files of [['src/bad-hook.ts'], []]) {
                    const { output, status } = runCLIWithStatus([command, ...files])

                    expect(status).toBe(1)
                    expect(output).toContain(expected)
                    expect(output).toContain(fix)
                    expect(output).not.toContain('Checking 1 file')
                    expect(output).not.toContain('No files to check')
                }
            }

            expect(readFileSync(recordsPath, 'utf8')).toBe(recordsContent)
        })

        it('regenerates incompatible records with --overwrite', () => {
            writeFileSync(
                recordsPath,
                JSON.stringify({ recordVersion: 1, 'react-compiler-version': '1.0.0', files: {} }),
            )

            runCLI(['--overwrite'])

            const records = JSON.parse(readFileSync(recordsPath, 'utf8'))
            expect(records.recordVersion).toBe(2)
            expect(records['react-compiler-version']).toBe(oxcVersion)
            expect(runCLIWithStatus(['--check-files', 'src/bad-hook.ts']).status).toBe(0)
        })
    })

    describe('config file', () => {
        it('uses custom sourceGlob from config', () => {
            writeFileSync(
                configPath,
                JSON.stringify({
                    sourceGlob: 'src/**/*.tsx',
                }),
            )

            const output = runCLI()

            // Should only find .tsx files (3 instead of 5)
            expect(output).toContain('🔍 Checking all 3 source files for React Compiler errors…')
        })

        it('uses custom recordsFile from config', () => {
            const customRecordsPath = join(fixtureDir, 'custom-records.json')
            writeFileSync(
                configPath,
                JSON.stringify({
                    recordsFile: 'custom-records.json',
                }),
            )

            try {
                runCLI(['--overwrite'])

                expect(existsSync(customRecordsPath)).toBe(true)
                expect(existsSync(recordsPath)).toBe(false)

                const records = JSON.parse(readFileSync(customRecordsPath, 'utf8'))
                expect(records.files).toEqual({
                    'src/bad-component.tsx': {
                        Error: 1,
                        Advice: 1,
                    },
                    'src/bad-hook.ts': {
                        Error: 3,
                    },
                })
            } finally {
                if (existsSync(customRecordsPath)) {
                    rmSync(customRecordsPath)
                }
            }
        })
    })
})
