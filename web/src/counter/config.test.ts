import { expect, it, vi } from 'vitest'
import { ENGINE_BYTES, MODELS } from './config.ts'

it('knows the exact size of both engines, because a file of another size is not used', async () => {
  const { statSync } = await vi.importActual<{ statSync(path: string): { size: number } }>('node:fs')
  const size = (name: string) => statSync(`node_modules/onnxruntime-web/dist/${name}`).size
  expect(ENGINE_BYTES).toEqual({
    wasm: size('ort-wasm-simd-threaded.wasm'),
    webgpu: size('ort-wasm-simd-threaded.jsep.wasm'),
  })
})

it('gives each model an address that changes with the file', () => {
  expect(MODELS.length).toBeGreaterThan(0)
  for (const { url, bytes } of MODELS) {
    expect(url).toMatch(/^\/model\/[\w.-]+\.onnx\?v=[0-9a-f]{12}$/)
    expect(bytes).toBeGreaterThan(1e6)
  }
})
