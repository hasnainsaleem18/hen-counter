import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

// Testing Library only does this by itself with global test functions. Without it the app goes on after its test.
afterEach(cleanup)
