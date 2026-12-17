#!/usr/bin/env node

import { join, relative } from 'node:path'

import { parseArgs } from './args.js'
import { loadConfig } from './config.js'
import * as oxc from './oxc.js'
import * as reactCompiler from './react-compiler.js'
import * as recordsFile from './records-file.js'
import * as sourceFiles from './source-files.js'
import { pluralize } from './utils.js'

import type { CompilerError } from './oxc.js'
import type { FileErrors } from './records-file.js'

const compilerErrors: Map<string, FileErrors> = new Map()

type ErrorDetailWithCount = {
    line: number | null
    reason: string
    count: number
}

const compilerErrorDetails: Map<string, Map<string, ErrorDetailWithCount>> = new Map()

function onCompilerError(filePath: string, { severity, line, reason }: CompilerError) {
    const relativePath = relative(process.cwd(), filePath)

    const current = compilerErrors.get(relativePath) || {}
    current[severity] = (current[severity] ?? 0) + 1
    compilerErrors.set(relativePath, current)

    const detailsMap = compilerErrorDetails.get(relativePath) || new Map()
    const errorKey = `${line}|${reason}`
    const existing = detailsMap.get(errorKey)
    if (existing) {
        existing.count += 1
    } else {
        detailsMap.set(errorKey, { line, reason, count: 1 })
    }
    compilerErrorDetails.set(relativePath, detailsMap)
}

main().catch(console.error)

async function main() {
    const installedVersion = reactCompiler.getVersion()
    if (!reactCompiler.isSupportedVersion(installedVersion)) {
        exitWithError(
            `oxc-transform-react@${installedVersion} is installed, but the tracker requires ${reactCompiler.MIN_OXC_VERSION} or newer.\n\nUpgrade oxc-transform-react to ${reactCompiler.MIN_OXC_VERSION} or newer.`,
        )
    }

    const config = loadConfig()
    const { command, filePaths: filePathParams, showErrors } = parseArgs(process.argv.slice(2))

    try {
        switch (command) {
            case 'stage-record-file': {
                const filePaths = sourceFiles.filterByGlob({
                    filePaths: sourceFiles.normalizeFilePaths(filePathParams),
                    globPattern: config.sourceGlob,
                })

                return await runStageRecords({
                    filePaths,
                    recordsFilePath: config.recordsFile,
                    showErrors,
                })
            }
            case 'overwrite': {
                return await runOverwriteRecords({
                    sourceGlob: config.sourceGlob,
                    recordsFilePath: config.recordsFile,
                    showErrors,
                })
            }
            case 'check-files': {
                const filePaths = sourceFiles.filterByGlob({
                    filePaths: sourceFiles.normalizeFilePaths(filePathParams),
                    globPattern: config.sourceGlob,
                })
                sourceFiles.validateFilesExist(filePaths)

                return await runCheckFiles({
                    filePaths,
                    recordsFilePath: config.recordsFile,
                    showErrors,
                })
            }
            default: {
                return await runCheckAllFiles({ sourceGlob: config.sourceGlob, showErrors })
            }
        }
    } catch (error: unknown) {
        if (error instanceof Error) {
            exitWithError(error.message)
        } else {
            exitWithError('Failed to compile files')
        }
    }
}

/**
 * Handles the `--overwrite` flag by re-recording errors across all files.
 */
async function runOverwriteRecords({
    sourceGlob,
    recordsFilePath,
    showErrors,
}: {
    sourceGlob: string
    recordsFilePath: string
    showErrors: boolean
}) {
    const filePaths = sourceFiles.getAll({
        globPattern: sourceGlob,
    })

    if (!filePaths.length) {
        exitWithWarning('No files to check')
    }

    console.log(`🔍 Checking all ${filePaths.length} source files for React Compiler errors and recreating records…`)

    //
    // Compile files and update `compilerErrors` with `onCompilerError`
    //

    await oxc.compileFiles({ filePaths, onCompilerError })

    //
    // Overwrite records file
    //

    recordsFile.save({
        filePaths,
        recordsPath: recordsFilePath,
        compilerErrors: Object.fromEntries(compilerErrors.entries()),
        records: null,
    })

    //
    // Report error stats
    //

    const totalErrors = getErrorCount()

    if (totalErrors > 0) {
        let message = `✅ Records saved to ${recordsFilePath}. Found ${totalErrors} total React Compiler issues across ${compilerErrors.size} files`

        if (showErrors) {
            message += '\n\nErrors:'
            message += formatErrorDetails()
        }

        console.log(message)
    } else {
        console.log(`🎉 Records saved to ${recordsFilePath}. No React Compiler errors found`)
    }
}

/**
 * Handles the `--stage-record-file` flag by checking provided files and updating the records file.
 *
 * If errors have increased, the process will exit with code 1 and the records file will not be updated.
 * Deleted files are automatically detected by checking which recorded files no longer exist on disk.
 */
async function runStageRecords({
    filePaths,
    recordsFilePath,
    showErrors,
}: {
    filePaths: string[]
    recordsFilePath: string
    showErrors: boolean
}) {
    const records = recordsFile.load(recordsFilePath)
    checkRecordsCompatibility({ records, recordsFilePath })

    const recordedFilePaths = records ? Object.keys(records.files) : []
    const { deleted: deletedFromRecords } = sourceFiles.partitionByExistence(recordedFilePaths)

    const { existing: existingFilePaths, deleted: deletedFromInput } = sourceFiles.partitionByExistence(filePaths)

    const allDeletedFilePaths = [...new Set([...deletedFromRecords, ...deletedFromInput])]
    const allFilePaths = [...new Set([...filePaths, ...deletedFromRecords])]

    if (!allFilePaths.length) {
        console.log('✅ No files to check')
        return
    }

    if (allDeletedFilePaths.length > 0) {
        const deletedFileWord = pluralize(allDeletedFilePaths.length, 'file', 'files')
        const fileList = allDeletedFilePaths.map((f) => `  • ${f}`).join('\n')
        console.log(`🗑️  Removing ${allDeletedFilePaths.length} deleted ${deletedFileWord} from records:\n${fileList}`)
    }

    if (!existingFilePaths.length) {
        console.log('📁 No existing files to check.')
    } else {
        const fileWord = pluralize(existingFilePaths.length, 'file', 'files')
        console.log(
            `🔍 Checking ${existingFilePaths.length} ${fileWord} for React Compiler errors and updating records…`,
        )
    }

    //
    // Compile only existing files and update `compilerErrors` with `onCompilerError`
    //

    await oxc.compileFiles({ filePaths: existingFilePaths, onCompilerError })

    checkErrorChanges({ filePaths: existingFilePaths, records, showErrors })

    //
    // Update and stage records file (includes deleted files so they get removed from records)
    //

    recordsFile.save({
        filePaths: allFilePaths,
        recordsPath: recordsFilePath,
        compilerErrors: Object.fromEntries(compilerErrors.entries()),
        records: records?.files ?? null,
    })

    const recordsFileRelativePath = join(process.cwd(), recordsFilePath)

    try {
        recordsFile.stage(recordsFileRelativePath)
    } catch {
        exitWithWarning(`Failed to stage records file at ${recordsFileRelativePath}`)
    }

    console.log(`✅ Records saved to ${recordsFilePath}. No new React Compiler errors`)
}

/**
 * Handles the `--check-files` flag by checking the files passed as arguments.
 *
 * If errors have increased, the process will exit with code 1.
 */
async function runCheckFiles({
    filePaths,
    recordsFilePath,
    showErrors,
}: {
    filePaths: string[]
    recordsFilePath: string
    showErrors: boolean
}) {
    const records = recordsFile.load(recordsFilePath)
    checkRecordsCompatibility({ records, recordsFilePath })

    if (!filePaths.length) {
        console.log('✅ No files to check')
        return
    }

    const fileWord = pluralize(filePaths.length, 'file', 'files')
    console.log(`🔍 Checking ${filePaths.length} ${fileWord} for React Compiler errors…`)

    //
    // Compile files and update `compilerErrors` with `onCompilerError`
    //

    await oxc.compileFiles({ filePaths, onCompilerError })

    checkErrorChanges({ filePaths, records, showErrors })

    console.log('✅ No new React Compiler errors in checked files')
}

/**
 * Handles the no flag case by checking all files and reporting the total number of errors.
 *
 * The records file is not updated.
 */
async function runCheckAllFiles({ sourceGlob, showErrors }: { sourceGlob: string; showErrors: boolean }) {
    const filePaths = sourceFiles.getAll({
        globPattern: sourceGlob,
    })

    if (!filePaths.length) {
        exitWithWarning('No files to check')
    }

    console.log(`🔍 Checking all ${filePaths.length} source files for React Compiler errors…`)

    //
    // Compile files and update `compilerErrors` with `onCompilerError`
    //

    await oxc.compileFiles({ filePaths, onCompilerError })

    //
    // Report error stats
    //

    const totalErrors = getErrorCount()

    if (totalErrors > 0) {
        let message = `Found ${totalErrors} React Compiler issues across ${compilerErrors.size} files`

        if (showErrors) {
            message += '\n\nErrors:'
            message += formatErrorDetails()
        }

        exitWithWarning(message)
    }

    console.log('🎉 No React Compiler errors found')
}

function getErrorCount() {
    return Array.from(compilerErrors.values()).reduce(
        (sum, errors) => sum + Object.values(errors).reduce((a, b) => a + b, 0),
        0,
    )
}

function formatErrorDetails(filePaths?: string[]): string {
    let result = ''
    for (const [filePath, detailsMap] of compilerErrorDetails) {
        if (filePaths && !filePaths.includes(filePath)) continue

        for (const detail of detailsMap.values()) {
            const lineInfo = detail.line ? `Line ${detail.line}` : 'Unknown location'
            const countSuffix = detail.count > 1 ? ` (x${detail.count})` : ''
            result += `\n    - ${filePath}: ${lineInfo}: ${detail.reason}${countSuffix}`
        }
    }
    return result
}

/**
 * Records are only valid for the tracker format and compiler version that created them. Exit with
 * an error explaining how to fix a mismatch, instead of reporting misleading error changes.
 */
function checkRecordsCompatibility({
    records,
    recordsFilePath,
}: {
    records: recordsFile.Records | null
    recordsFilePath: string
}) {
    if (!records) {
        return
    }

    if (records.recordVersion !== recordsFile.RECORD_VERSION) {
        exitWithError(
            `The records in ${recordsFilePath} were created by a different version of the tracker.\n\nRun the tracker with --overwrite to regenerate them.`,
        )
    }

    const recordedVersion = records['react-compiler-version']
    const installedVersion = reactCompiler.getVersion()

    if (recordedVersion === installedVersion) {
        return
    }

    const versions = `The records in ${recordsFilePath} were created with oxc-transform-react@${recordedVersion}, but oxc-transform-react@${installedVersion} is installed.`
    const isUpgrade = installedVersion.localeCompare(recordedVersion, undefined, { numeric: true }) > 0

    exitWithError(
        isUpgrade
            ? `${versions}\n\nRun the tracker with --overwrite to regenerate them.`
            : `${versions}\n\nReinstall your dependencies and run the command again.`,
    )
}

/**
 * Compare error changes between the existing records and errors captured during this session in `compilerErrors`.
 * If errors have increased, exit with an error message.
 * If errors have decreased, report the good news.
 */
function checkErrorChanges({
    filePaths,
    records,
    showErrors,
}: {
    filePaths: string[]
    records: recordsFile.Records | null
    showErrors: boolean
}) {
    const { increases, decreases } = recordsFile.getErrorChanges({
        filePaths,
        existingRecords: records?.files ?? {},
        newRecords: Object.fromEntries(compilerErrors.entries()),
    })

    const increaseEntries = Object.entries(increases)

    // Report decreases first so users see their progress even if there are also increases
    const decreaseEntries = Object.entries(decreases)
    if (decreaseEntries.length) {
        const decreaseList = decreaseEntries.map(([filePath, count]) => `  • ${filePath}: -${count}`)
        console.log(`🎉 React Compiler errors have decreased in:\n${decreaseList.join('\n')}`)
        if (increaseEntries.length) {
            console.log() // blank line separator
        }
    }

    // Show detailed errors for all checked files if requested
    if (showErrors) {
        const errorDetails = formatErrorDetails(filePaths)
        if (errorDetails) {
            console.log(`Errors:${errorDetails}`)
        }
    }

    // Report increases (exit with error)
    if (increaseEntries.length) {
        const errorList = increaseEntries.map(([filePath, count]) => `  • ${filePath}: +${count}`)

        let errorMessage = `React Compiler errors have increased in:\n${errorList.join('\n')}`

        errorMessage += '\n\nPlease fix the errors and run the command again.'

        exitWithError(errorMessage)
    }
}

function exitWithWarning(message: string): never {
    console.warn(`⚠️  ${message}`)
    process.exit(0)
}

function exitWithError(message: string): never {
    console.error(`❌ ${message}`)
    process.exit(1)
}
