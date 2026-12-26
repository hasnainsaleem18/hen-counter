// TypeScript knows the calls of WebGPU, but not these numbers.
declare const GPUBufferUsage: { STORAGE: number; COPY_SRC: number; COPY_DST: number; MAP_READ: number }
declare const GPUMapMode: { READ: number }

const SUM =
  '@group(0) @binding(0) var<storage, read_write> n: u32; @compute @workgroup_size(1) fn main() { n = n * 2; }'

/**
 * Lets the chip do one small sum. A broken chip was seen that refuses every program without an error and takes 30 seconds
 * for each. The engine gives a chip dozens of programs at once. After that the whole browser waits for the chip,
 * even when the worker is gone. So this has to be found out first, with a single program.
 */
async function canCount(adapter: GPUAdapter): Promise<boolean> {
  const device = await adapter.requestDevice()
  try {
    const { STORAGE, COPY_SRC, COPY_DST, MAP_READ } = GPUBufferUsage
    const number = device.createBuffer({ size: 4, usage: STORAGE | COPY_SRC | COPY_DST })
    const answer = device.createBuffer({ size: 4, usage: COPY_DST | MAP_READ })
    device.queue.writeBuffer(number, 0, new Uint32Array([21]))
    const pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: { module: device.createShaderModule({ code: SUM }) },
    })
    const commands = device.createCommandEncoder()
    const pass = commands.beginComputePass()
    pass.setPipeline(pipeline)
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: number } }],
      }),
    )
    pass.dispatchWorkgroups(1)
    pass.end()
    commands.copyBufferToBuffer(number, 0, answer, 0, 4)
    device.queue.submit([commands.finish()])
    await answer.mapAsync(GPUMapMode.READ)
    return new Uint32Array(answer.getMappedRange())[0] === 42
  } finally {
    device.destroy()
  }
}

/** Is there a graphics chip that can run the models? May never answer when the chip hangs. */
export async function hasWebGpu(): Promise<boolean> {
  try {
    const adapter = await navigator.gpu?.requestAdapter()
    return !!adapter && (await canCount(adapter))
  } catch {
    return false
  }
}
