import { runIndexPortContract } from '@qudito/db-testing'
import { createMemoryIndexPort } from '../src/index'

runIndexPortContract(() => createMemoryIndexPort())
