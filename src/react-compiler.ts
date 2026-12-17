import { createRequire } from 'node:module'

import semver from 'semver'

const require = createRequire(import.meta.url)

/**
 * First `oxc-transform-react` version that adds `code` to diagnostics, which the tracker relies on.
 */
const MIN_OXC_VERSION = '0.162.0'

function getVersion() {
    const { version } = require('oxc-transform-react/package.json') as { version: string }
    return version
}

function isSupportedVersion(version: string) {
    return semver.gte(version, MIN_OXC_VERSION)
}

export { getVersion, isSupportedVersion, MIN_OXC_VERSION }
