/** The file name that tracebacks give the student's own code. The driver and the runner both look for it. */
export const STUDENT_FILE = 'solution.py'

/** Pyodide starts only if this fits it. The test in python.test.ts compares it with the package. */
export const ABOUT = { abi_version: '2026_0', arch: 'wasm32', platform: 'emscripten_5_0_3', version: '314.0.8', python: '3.14.2' } as const

/** What the worker answers with when a run is over. */
export type Ending = { error?: string; compileError?: string }

/**
 * Defines `_run(program, stdin)`, which runs one program with variables of its own and returns None, or
 * what went wrong. `npm run verify:problems` runs it in Node.
 */
export const RUNNER = `
def _runner():
    import builtins, io, linecache, sys, traceback, types
    # A run may change a module, such as heapq or the precision of decimal, and the next one must not see it.
    # Modules that Python itself didn't need yet are imported afresh.
    modules = dict(sys.modules)
    clean = [(vars(thing), dict(vars(thing))) for thing in [*modules.values(), sys.__stdout__, sys.__stderr__] if hasattr(thing, '__dict__')]
    depth = sys.getrecursionlimit()

    def explain(error):
        # Only the student's own lines. The ones around them are ours.
        frames = [f for f in traceback.extract_tb(error.__traceback__) if f.filename == '${STUDENT_FILE}']
        if isinstance(error, SystemExit):
            return 'error', 'The program ended itself with exit(), so the cases after that did not run.'
        text = ''.join(traceback.format_list(frames) + traceback.format_exception_only(error)).strip()
        if isinstance(error, ModuleNotFoundError):
            text += '\\nOnly the library that comes with Python is here, so packages such as numpy and pandas are not.'
        return 'compileError' if isinstance(error, SyntaxError) and not frames else 'error', text

    def run(program, stdin):
        for names, before in clean:
            for name in names.keys() - before.keys():
                del names[name]
            names.update(before)
        sys.modules.clear()
        sys.modules.update(modules)
        sys.setrecursionlimit(depth)
        linecache.clearcache()
        sys.stdin, sys.stdout, sys.stderr = io.StringIO(stdin), sys.__stdout__, sys.__stderr__
        sys.modules['__main__'] = types.ModuleType('__main__')
        try:
            exec(compile(program, '<judge>', 'exec'), {})
        except BaseException as error:
            return explain(error)
        finally:
            sys.__stdout__.flush()
            sys.__stderr__.flush()

    return run

_run = _runner()
`
