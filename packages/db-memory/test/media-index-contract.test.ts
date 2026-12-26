import { runMediaIndexPortContract } from '@qudito/db-testing'
import { createMemoryMediaIndexPort } from '../src/index'

runMediaIndexPortContract(() => createMemoryMediaIndexPort())
