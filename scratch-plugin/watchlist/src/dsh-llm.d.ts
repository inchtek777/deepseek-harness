/**
 * The one harness symbol this bundle imports at runtime. The running profile
 * resolves the real module; this declaration keeps the out-of-tree typecheck
 * independent of the checkout's source project references.
 */
declare module '@deepseek-ai/dsh-llm' {
  /** Coded failure surfaced to the loader and the operator. */
  export class HarnessError extends Error {
    readonly code: string
    constructor(message: string, code: string, options?: ErrorOptions)
  }
}
