import {
  runSubmissionPortContract,
  runSubmissionPortPagingClampContract
} from '@qudito/db-testing'
import { createMemorySubmissionPort } from '../src/index'

runSubmissionPortContract(() => createMemorySubmissionPort())
runSubmissionPortPagingClampContract(() => createMemorySubmissionPort())
