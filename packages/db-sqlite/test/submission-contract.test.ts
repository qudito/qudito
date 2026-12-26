import {
  runSubmissionPortContract,
  runSubmissionPortPagingClampContract
} from '@qudito/db-testing'
import { createSqliteSubmissionPort } from '../src/index'

runSubmissionPortContract(() => createSqliteSubmissionPort(':memory:'))
runSubmissionPortPagingClampContract(() =>
  createSqliteSubmissionPort(':memory:')
)
