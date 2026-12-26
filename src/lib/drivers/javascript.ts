import type { Signature } from '../harness'
import { MARK, callArgs, readArgs } from './shared'

export function javascriptDriver(sig: Signature, user: string) {
  // The student's code is in a function of its own, so a `function print()` of theirs doesn't replace ours. It starts
  // on the first line, so that line numbers in errors stay right.
  return `var _solve = (function () {${user}

;return function () { return ${sig.name}.apply(null, arguments) } })()
;(function () {
  function _rint() { return parseInt(readline(), 10) }
  function _rdbl() { return parseFloat(readline()) }
  function _rbool() { return readline().trim() === '1' }
  function _rstr() { return readline() }
  function _rints() {
    var n = _rint(), l = readline().trim()
    return n && l ? l.split(/\\s+/).map(Number) : []
  }
  function _rstrs() { var n = _rint(), a = []; for (var i = 0; i < n; i++) a.push(readline()); return a }
  function _rintss() { var r = _rint(), a = []; for (var i = 0; i < r; i++) a.push(_rints()); return a }
  function _fmt(v, t) {
    if (v === null || v === undefined) return 'null'
    if (Array.isArray(v) || ArrayBuffer.isView(v)) return '[' + Array.from(v, function (x) { return _fmt(x, t.replace('[]', '')) }).join(',') + ']'
    if (typeof v === 'string' && t !== 'string') return JSON.stringify(v)
    if (t === 'boolean' && (v === 0 || v === 1)) return String(v === 1)
    return String(v)
  }
  var _t = _rint()
  for (var _i = 0; _i < _t; _i++) {
${readArgs(sig, (n, c) => `    var ${n} = ${c}`)}
    var _t0 = performance.now()
    try {
      var _r = _solve(${callArgs(sig)})
      print('${MARK}' + _i + '|1|' + Math.round((performance.now() - _t0) * 1000) + '|' + _fmt(_r, '${sig.returns}'))
    } catch (_e) {
      var _m = String((_e && _e.message) || _e).replace(/\\n/g, ' ')
      print('${MARK}' + _i + '|0|' + Math.round((performance.now() - _t0) * 1000) + '|' + _m)
    }
  }
})()
`
}
