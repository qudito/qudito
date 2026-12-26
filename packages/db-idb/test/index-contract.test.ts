import 'fake-indexeddb/auto'
import { runIndexPortContract } from '@qudito/db-testing'
import { createIdbIndexPort } from '../src/index'

let n = 0
runIndexPortContract(() => createIdbIndexPort(`qudito-index-test-${n++}`))
