import type { Signature } from '../harness'
import { STUDENT_FILE } from '../pythonRun'
import { MARK, callArgs, readArgs } from './shared'

// The student's code is compiled by itself, so its first line is line 1 in every error. A string in JSON is
// also one in Python.
export function pythonDriver(sig: Signature, user: string) {
  return `import sys, time
import sys as _sys, time as _time
from typing import List, Optional, Dict, Set, Tuple

exec(compile(${JSON.stringify(user)}, '${STUDENT_FILE}', 'exec'))

def _rl():
    _s = _sys.stdin.readline()
    if _s.endswith('\\n'):
        _s = _s[:-1]
    if _s.endswith('\\r'):
        _s = _s[:-1]
    return _s

def _rint():
    return int(_rl().strip())

def _rdbl():
    return float(_rl().strip())

def _rbool():
    return _rl().strip() == '1'

def _rstr():
    return _rl()

def _rints():
    _n = _rint()
    _l = _rl()
    return [int(_x) for _x in _l.split()] if _n else []

def _rstrs():
    _n = _rint()
    return [_rl() for _ in range(_n)]

def _rintss():
    _r = _rint()
    return [_rints() for _ in range(_r)]

def _fmt(_v):
    if _v is True:
        return 'true'
    if _v is False:
        return 'false'
    if _v is None:
        return 'null'
    if isinstance(_v, (list, tuple)):
        return '[' + ','.join(_fmt(_x) for _x in _v) + ']'
    if isinstance(_v, float):
        return ('%g' % _v)
    return str(_v)

def _emit(_line):
    _sys.stdout.write(_line + '\\n')
    _sys.stdout.flush()

def _why(_e):
    _line, _tb = 0, _e.__traceback__
    while _tb:
        if _tb.tb_frame.f_code.co_filename == '${STUDENT_FILE}':
            _line = _tb.tb_lineno
        _tb = _tb.tb_next
    _text = '%s: %s' % (type(_e).__name__, 'too much memory' if isinstance(_e, MemoryError) else _e)
    return _text.replace('\\n', ' ') + (' (line %d)' % _line if _line else '')

def _main():
    _t = _rint()
    _sol = Solution()
    for _i in range(_t):
${readArgs(sig, (n, c) => `        ${n} = ${c}`)}
        _t0 = _time.perf_counter()
        try:
            _r = _sol.${sig.name}(${callArgs(sig)})
            _us = int((_time.perf_counter() - _t0) * 1000000)
            _emit('${MARK}%d|1|%d|%s' % (_i, _us, _fmt(_r)))
        except Exception as _e:
            _us = int((_time.perf_counter() - _t0) * 1000000)
            _emit('${MARK}%d|0|%d|%s' % (_i, _us, _why(_e)))

_main()
`
}
