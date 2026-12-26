// The site as `npm run dev` starts it, with a stand-in for Claude, so that the pages that use AI can be worked on
// without a key: npm run dev:stand-in
// What it says about an answer is made up. Write [good], [busy], [slow], [declined], [cut off] or [no credit] in one to get
// that. In an interview, [push] and [move] choose what comes next, and [busy review] makes the first try at its review fail. It
// counts the same way as the real one.
import { spawn } from 'node:child_process'
import { openClaude } from './testers/claude'

const env = { ...process.env, ...(await openClaude()) }
const site = spawn('npm', ['run', 'dev'], { stdio: 'inherit', env, shell: process.platform === 'win32' })
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => site.kill(signal))
site.on('exit', (code) => process.exit(code ?? 1))
