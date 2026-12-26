import { runDataPortContract } from '@qudito/db-testing'
import { createSqliteAdapter } from '../src/index'

runDataPortContract(() => createSqliteAdapter(':memory:'))
