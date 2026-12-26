import { stripTypes } from './stripTypes'

self.onmessage = ({ data }) => postMessage(stripTypes(data))
postMessage('ready')
