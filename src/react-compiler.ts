import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

function getVersion() {
    const { version } = require('oxc-transform-react/package.json') as { version: string }
    return version
}

export { getVersion }
