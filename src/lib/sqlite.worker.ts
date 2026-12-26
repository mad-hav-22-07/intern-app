import openSqlite from '@sqlite.org/sqlite-wasm'
import { runScript } from './sqlite'

void openSqlite().then((sqlite) => {
  self.onmessage = ({ data }) => postMessage(runScript(sqlite, data.setup, data.query))
  postMessage('ready')
})
