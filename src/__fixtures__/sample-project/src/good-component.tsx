/**
 * A clean component that compiles without issues
 *
 * The namespace tag makes Oxc's JSX transform report a warning, which must not be counted as a React
 * Compiler error.
 */
export function Clean({ name }: { name: string }) {
    return (
        <div>
            Hello, {name}!<svg:rect />
        </div>
    )
}
