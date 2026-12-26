import 'fake-indexeddb/auto'
import { runMediaIndexPortContract } from '@qudito/db-testing'
import { createIdbMediaIndexPort } from '../src/index'

let n = 0
runMediaIndexPortContract(() =>
  createIdbMediaIndexPort(`qudito-media-index-test-${n++}`)
)
