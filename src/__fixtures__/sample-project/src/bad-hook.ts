import { useRef } from 'react'

/**
 * A custom hook with a React Compiler violation (mutating ref during render)
 *
 * Non-ASCII text before the violation checks that Oxc's byte offsets aren't used as string indices:
 * ✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨✨ ação, coração, função
 */
export function useBadCounter() {
    const countRef = useRef(0)
    // Mutating ref during render - React Compiler violation
    countRef.current += 1
    return countRef.current
}
