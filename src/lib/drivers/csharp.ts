import type { Signature } from '../harness'
import { MARK, callArgs, readArgs } from './shared'

// The judge runs Mono 6.6, so nothing newer than C# 7. `int` is a `long` here because some answers don't
// fit in 32 bits. Methods are PascalCase, as on LeetCode.

const CS_METHOD: Record<Signature['returns'], string> = {
  int: 'long',
  double: 'double',
  boolean: 'bool',
  string: 'string',
  'int[]': 'int[]',
  'string[]': 'string[]',
  'int[][]': 'int[][]',
}

const pascal = (name: string) => name.charAt(0).toUpperCase() + name.slice(1)

export function csharpDriver(sig: Signature, user: string) {
  const method = pascal(sig.name)
  return `using System;
using System.Globalization;
using System.Diagnostics;

${user}

class Judge {
    static System.IO.TextReader _in = Console.In;

    static string _rl() {
        string s = _in.ReadLine();
        return s == null ? "" : s;
    }
    static long _rint() { return long.Parse(_rl().Trim(), CultureInfo.InvariantCulture); }
    static double _rdbl() { return double.Parse(_rl().Trim(), CultureInfo.InvariantCulture); }
    static bool _rbool() { return _rl().Trim() == "1"; }
    static string _rstr() { return _rl(); }
    static int[] _rints() {
        int n = (int) _rint();
        string l = _rl().Trim();
        if (n == 0 || l.Length == 0) return new int[0];
        string[] p = l.Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
        int[] v = new int[n];
        for (int i = 0; i < n; i++) v[i] = int.Parse(p[i], CultureInfo.InvariantCulture);
        return v;
    }
    static string[] _rstrs() {
        int n = (int) _rint();
        string[] v = new string[n];
        for (int i = 0; i < n; i++) v[i] = _rl();
        return v;
    }
    static int[][] _rintss() {
        int r = (int) _rint();
        int[][] a = new int[r][];
        for (int i = 0; i < r; i++) a[i] = _rints();
        return a;
    }
    static string _fmt(object v) {
        if (v == null) return "null";
        if (v is bool vb) return vb ? "true" : "false";
        if (v is int[] via) {
            string[] parts = new string[via.Length];
            for (int i = 0; i < via.Length; i++) parts[i] = via[i].ToString(CultureInfo.InvariantCulture);
            return "[" + string.Join(",", parts) + "]";
        }
        if (v is int[][] viaa) {
            string[] parts = new string[viaa.Length];
            for (int i = 0; i < viaa.Length; i++) parts[i] = _fmt(viaa[i]);
            return "[" + string.Join(",", parts) + "]";
        }
        if (v is string[] vsa) {
            return "[" + string.Join(",", vsa) + "]";
        }
        if (v is double vd) return vd.ToString(CultureInfo.InvariantCulture);
        if (v is long vl) return vl.ToString(CultureInfo.InvariantCulture);
        if (v is string vs) return vs;
        return v.ToString();
    }

    static void Main(string[] _args) {
        long _t = _rint();
        Solution _sol = new Solution();
        for (long _i = 0; _i < _t; _i++) {
${readArgs(sig, (n, c) => `            var ${n} = ${c};`)}
            Stopwatch _sw = Stopwatch.StartNew();
            try {
                var _r = _sol.${method}(${callArgs(sig)});
                _sw.Stop();
                long _us = _sw.ElapsedTicks * 1000000L / Stopwatch.Frequency;
                Console.WriteLine("${MARK}" + _i + "|1|" + _us + "|" + _fmt(_r));
            } catch (Exception _e) {
                string _m = (_e.GetType().Name + ": " + _e.Message).Replace("\\n", " ");
                Console.WriteLine("${MARK}" + _i + "|0|0|" + _m);
            }
            Console.Out.Flush();
        }
    }
}
`
}

const CS_ZERO: Record<Signature['returns'], string> = {
  int: '0',
  double: '0.0',
  boolean: 'false',
  string: '""',
  'int[]': 'new int[0]',
  'string[]': 'new string[0]',
  'int[][]': 'new int[0][]',
}

export function csharpStarter(sig: Signature) {
  const method = pascal(sig.name)
  const params = sig.params.map((p) => `${CS_METHOD[p.type]} ${p.name}`).join(', ')
  return `public class Solution {
    public ${CS_METHOD[sig.returns]} ${method}(${params}) {
        // your code here
        return ${CS_ZERO[sig.returns]};
    }
}
`
}

/** Judge0's ids, newest first. `scripts/verify-driver.mts` reads them too. */
export const csharpJudge0 = [51]
