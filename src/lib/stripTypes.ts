import ts from 'typescript'

export type Stripped = { js: string } | { compileError: string }

/** Takes the types off a student's code. Only syntax is checked, so a type error still runs. */
export function stripTypes(code: string): Stripped {
  const { outputText, diagnostics = [] } = ts.transpileModule(code, {
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  })
  if (diagnostics.length) {
    const compileError = diagnostics
      .map(({ file, start = 0, messageText }) => {
        const { line } = ts.getLineAndCharacterOfPosition(file!, start)
        return `Line ${line + 1}: ${ts.flattenDiagnosticMessageText(messageText, '\n')}`
      })
      .join('\n')
    return { compileError }
  }
  // For `export function twoSum`, which people paste from their own editor.
  return { js: `var exports = {}\n${outputText}` }
}
