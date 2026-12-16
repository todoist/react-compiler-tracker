import { readFileSync } from 'node:fs'
import { Readable } from 'node:stream'

import { transform } from 'oxc-transform-react'

import type { Severity } from 'oxc-transform-react'

type CompilerError = {
    severity: `${Severity}`
    line: number | null
    reason: string
}

type OnCompilerError = (filePath: string, error: CompilerError) => void

/**
 * Oxc reports positions as UTF-8 byte offsets, so lines are counted in the file's bytes, not in its
 * characters, which differ as soon as the file has non-ASCII text.
 */
function getLineStarts(source: Buffer) {
    const lineStarts = [0]
    for (let i = 0; i < source.length; i++) {
        const byte = source[i]
        if (byte === 0x0a) {
            lineStarts.push(i + 1)
        } else if (byte === 0x0d) {
            if (source[i + 1] === 0x0a) {
                i++
            }
            lineStarts.push(i + 1)
        } else if (byte === 0xe2 && source[i + 1] === 0x80 && (source[i + 2] === 0xa8 || source[i + 2] === 0xa9)) {
            i += 2
            lineStarts.push(i + 1)
        }
    }
    return lineStarts
}

function getLine(lineStarts: number[], offset: number) {
    let low = 0
    let high = lineStarts.length
    while (low < high) {
        const mid = (low + high) >>> 1
        if (lineStarts[mid]! <= offset) {
            low = mid + 1
        } else {
            high = mid
        }
    }
    return low
}

async function compileFileWithOxc(filePath: string, onCompilerError: OnCompilerError) {
    const source = readFileSync(filePath)
    const { errors } = await transform(filePath, source.toString('utf8'), {
        reactCompiler: { reportDiagnostics: true, outputMode: 'lint' },
    })

    let lineStarts: number[] | undefined
    for (const error of errors) {
        // Skip parser and JSX transform diagnostics, which Oxc returns in the same list
        if (error.code?.scope !== 'react-compiler') {
            continue
        }

        const offset = error.labels[0]?.start
        onCompilerError(filePath, {
            severity: error.severity,
            line: offset === undefined ? null : getLine((lineStarts ??= getLineStarts(source)), offset),
            reason: error.message,
        })
    }
}

async function compileFiles({ filePaths, onCompilerError }: { filePaths: string[]; onCompilerError: OnCompilerError }) {
    await Readable.from(filePaths).forEach((filePath: string) => compileFileWithOxc(filePath, onCompilerError), {
        concurrency: 64,
    })
}

export { type CompilerError, compileFiles }
