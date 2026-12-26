import { runImagePortContract } from '@qudito/image-testing'
import { createSharpImageAdapter } from '../src/index'

runImagePortContract(() => createSharpImageAdapter())
