import type { CType, Signature } from '../harness'
import { MARK, argName, callArgs, readArgs } from './shared'

// The student writes the `impl Solution` block and the driver declares the struct. `int` is `i64` because
// some answers don't fit in 32 bits. Methods are snake_case, as on LeetCode.

/** `twoSum` becomes `two_sum`. */
function snakeCase(name: string): string {
  return name.replace(/([A-Z])/g, '_$1').toLowerCase()
}

export function rustDriver(sig: Signature, user: string) {
  const fn = snakeCase(sig.name)
  return `#![allow(dead_code, unused_imports, unused_variables, unused_mut)]
use std::collections::VecDeque;
use std::io::{self, Read, Write};
use std::panic::{self, AssertUnwindSafe};
use std::time::Instant;

struct Solution;

${user}

thread_local! {
    static _LINES: std::cell::RefCell<VecDeque<String>> = std::cell::RefCell::new(VecDeque::new());
}

fn _fill() {
    let mut buf = String::new();
    io::stdin().read_to_string(&mut buf).unwrap();
    _LINES.with(|l| {
        let mut l = l.borrow_mut();
        for line in buf.lines() {
            l.push_back(line.to_string());
        }
    });
}

fn _rl() -> String {
    _LINES.with(|l| l.borrow_mut().pop_front().unwrap_or_default())
}

fn _rint() -> i64 {
    _rl().trim().parse().unwrap()
}
fn _rdbl() -> f64 {
    _rl().trim().parse().unwrap()
}
fn _rbool() -> bool {
    _rl().trim() == "1"
}
fn _rstr() -> String {
    _rl()
}
fn _rints() -> Vec<i64> {
    let n = _rint() as usize;
    let line = _rl();
    if n == 0 {
        return Vec::new();
    }
    line.split_whitespace().take(n).map(|x| x.parse().unwrap()).collect()
}
fn _rstrs() -> Vec<String> {
    let n = _rint() as usize;
    (0..n).map(|_| _rl()).collect()
}
fn _rintss() -> Vec<Vec<i64>> {
    let r = _rint() as usize;
    (0..r).map(|_| _rints()).collect()
}

trait _Fmt {
    fn _fmt(&self) -> String;
}
impl _Fmt for i64 {
    fn _fmt(&self) -> String {
        self.to_string()
    }
}
impl _Fmt for bool {
    fn _fmt(&self) -> String {
        if *self { "true".to_string() } else { "false".to_string() }
    }
}
impl _Fmt for String {
    fn _fmt(&self) -> String {
        self.clone()
    }
}
impl _Fmt for f64 {
    fn _fmt(&self) -> String {
        // Written as C++ writes a double, so the same answer is the same text.
        let v = *self;
        if v == v.trunc() && v.abs() < 1e15 {
            return (v.trunc() as i64).to_string();
        }
        let mut s = format!("{:.6}", v);
        while s.ends_with('0') {
            s.pop();
        }
        if s.ends_with('.') {
            s.pop();
        }
        s
    }
}
impl<T: _Fmt> _Fmt for Vec<T> {
    fn _fmt(&self) -> String {
        format!("[{}]", self.iter().map(|x| x._fmt()).collect::<Vec<_>>().join(","))
    }
}

fn main() {
    panic::set_hook(Box::new(|_| {}));
    _fill();
    let _t = _rint();
    let mut _out = io::stdout();
    for _i in 0.._t {
${readArgs(sig, (n, c) => `        let ${n} = ${c};`)}
        let _c0 = Instant::now();
        let _r = panic::catch_unwind(AssertUnwindSafe(move || Solution::${fn}(${callArgs(sig)})));
        let _us = _c0.elapsed().as_micros();
        match _r {
            Ok(_v) => {
                writeln!(_out, "${MARK}{}|1|{}|{}", _i, _us, _v._fmt()).unwrap();
            }
            Err(_e) => {
                let _msg = if let Some(_s) = _e.downcast_ref::<&str>() {
                    _s.to_string()
                } else if let Some(_s) = _e.downcast_ref::<String>() {
                    _s.clone()
                } else {
                    "panicked".to_string()
                }
                .replace('\\n', " ");
                writeln!(_out, "${MARK}{}|0|0|{}", _i, _msg).unwrap();
            }
        }
        _out.flush().unwrap();
    }
}
`
}

const RUST_TYPE: Record<CType, string> = {
  int: 'i64',
  double: 'f64',
  boolean: 'bool',
  string: 'String',
  'int[]': 'Vec<i64>',
  'string[]': 'Vec<String>',
  'int[][]': 'Vec<Vec<i64>>',
}

const RUST_ZERO: Record<CType, string> = {
  int: '0',
  double: '0.0',
  boolean: 'false',
  string: 'String::new()',
  'int[]': 'Vec::new()',
  'string[]': 'Vec::new()',
  'int[][]': 'Vec::new()',
}

export function rustStarter(sig: Signature): string {
  const fn = snakeCase(sig.name)
  const params = sig.params.map((p) => `${p.name}: ${RUST_TYPE[p.type]}`).join(', ')
  return `impl Solution {
    pub fn ${fn}(${params}) -> ${RUST_TYPE[sig.returns]} {
        // your code here
        ${RUST_ZERO[sig.returns]}
    }
}
`
}

/** Judge0's ids, newest first. `scripts/verify-driver.mts` reads them too. */
export const rustJudge0 = [108, 73]
