const Module = require('node:module')

// oxlint-disable-next-line no-underscore-dangle
const load = Module._load
// oxlint-disable-next-line no-underscore-dangle
Module._load = function (request, ...args) {
    return request === 'oxc-transform-react/package.json' ? { version: '0.158.0' } : load.call(this, request, ...args)
}
