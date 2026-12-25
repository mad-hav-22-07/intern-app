// The site as `npm run dev` starts it, with a stand-in for Claude, so that the pages that use AI can be worked on
// without a key: npm run dev:stand-in
// Its feedback on a case is made up. Write [good], [busy], [slow], [declined] or [cut off] in an answer to get that.
import { spawn } from 'node:child_process'
import { openClaude } from './testers/claude'

const env = { ...process.env, ...(await openClaude()) }
const site = spawn('npm', ['run', 'dev'], { stdio: 'inherit', env, shell: process.platform === 'win32' })
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => site.kill(signal))
site.on('exit', (code) => process.exit(code ?? 1))
