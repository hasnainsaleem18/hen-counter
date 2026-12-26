import { act, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CounterError } from '@/counter/types'
import { fake, result } from '../testing/counter'
import { data } from '../testing/data'
import { openApp, setUpScreens } from '../testing/open'

vi.mock('@/data', () => import('../testing/data'))
vi.mock('@/counter', () => import('../testing/counter'))
setUpScreens()

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const video = new File(['x'], 'shed.mp4', { type: 'video/mp4' })

async function startCamera(name = 'Start counting') {
  const app = await openApp('/')
  await app.user.click(button(name))
  await waitFor(() => expect(button(name === 'Start counting' ? 'Done' : 'Take')).toBeEnabled())
  return app
}

describe('start', () => {
  it('shows the shed, where the records are, and three ways to count', async () => {
    await openApp('/')
    expect(screen.getByRole('heading', { name: 'Count the hens' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home shed' })).toHaveAttribute('href', '/shed')
    expect(screen.getByText('Saved')).toBeInTheDocument()
    expect(button('Take a picture')).toBeInTheDocument()
    expect(screen.getByLabelText('Saved video or photo')).toHaveAttribute('accept', 'video/*,image/*')
    await waitFor(() => expect(document.title).toBe('Count | Hen counter'))
  })

  it.each([
    [{ state: 'saving', waiting: 1 }, 'Saving'],
    [{ state: 'offline', waiting: 2 }, 'No internet, 2 waiting'],
    [{ state: 'offline', waiting: 0 }, 'No internet'],
    [{ state: 'local', waiting: 0 }, 'On this phone only'],
    [{ state: 'problem', waiting: 3 }, '3 not sent yet'],
  ] as const)('says where the records are: %o', async (sync, words) => {
    Object.assign(data.sync, sync)
    await openApp('/')
    expect(screen.getByText(words)).toBeInTheDocument()
  })

  it('leads to signing in again when the session is over', async () => {
    data.session.status = 'expired'
    data.sync.state = 'problem'
    await openApp('/')
    expect(screen.getByRole('link', { name: 'Sign in again' })).toHaveAttribute('href', '/sign-in')
  })

  it('gets the model while the person gets ready, and says so only while it loads', async () => {
    let loaded = () => {}
    fake.counter.prepare.mockImplementation(async (onProgress) => {
      onProgress?.({ step: 'loading', done: 12_100_000, total: 38_000_000 })
      await new Promise<void>((resolve) => (loaded = resolve))
    })
    await openApp('/')
    const words = await screen.findByText('Getting the counter ready, first time only: 12 of 38 MB')
    await act(async () => loaded())
    expect(words).not.toBeInTheDocument()
  })

  it('lets a person who may only look go to the numbers instead', async () => {
    data.sheds.canEdit = false
    await openApp('/')
    expect(screen.queryByRole('button', { name: 'Start counting' })).toBeNull()
    expect(screen.getByText(/Ask the owner/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See today' })).toHaveAttribute('href', '/today')
    expect(fake.counter.prepare).not.toHaveBeenCalled()
  })
})

describe('recording', () => {
  it('fills the screen, without the menu, and says how the speed is', async () => {
    await startCamera()
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(fake.counter.record).toHaveBeenCalledWith(expect.objectContaining({ mode: 'sweep' }))
    act(() => fake.camera.onState({ hint: 'good', seconds: 14.4, along: 0.46 }))
    expect(screen.getByRole('status')).toHaveTextContent('Good Keep this speed.')
    expect(screen.getByText('0:14')).toBeInTheDocument()
    act(() => fake.camera.onState({ hint: 'fast', seconds: 15, along: 0.5 }))
    expect(screen.getByRole('status')).toHaveTextContent('Slower')
    act(() => fake.camera.onState({ hint: 'dark', seconds: 15, along: 0.5 }))
    expect(screen.getByRole('status')).toHaveTextContent('Turn on the light')
    act(() => fake.camera.onState({ hint: 'blurry', seconds: 15, along: 0.5 }))
    expect(screen.getByRole('status')).toHaveTextContent('Hold the phone still')
  })

  it('counts what was recorded when Done is pressed', async () => {
    const { user } = await startCamera()
    await user.click(button('Done'))
    expect(fake.camera.finish).toHaveBeenCalled()
    const taken = { pictures: 38 }
    await act(async () => fake.camera.take(taken))
    expect(await screen.findByRole('heading', { name: 'Counting' })).toHaveFocus()
    expect(fake.counter.count).toHaveBeenCalledWith(taken, expect.anything())
  })

  it('switches between the lenses', async () => {
    const { user } = await startCamera()
    const lens = button('Wide camera')
    expect(lens).toHaveAttribute('aria-pressed', 'true')
    await user.click(lens)
    expect(fake.camera.setWide).toHaveBeenCalledWith(false)
    await waitFor(() => expect(lens).toHaveAttribute('aria-pressed', 'false'))
  })

  it('stops the camera when the person goes back', async () => {
    const { user } = await startCamera()
    await user.click(button('Stop and go back'))
    expect(fake.camera.signal?.aborted).toBe(true)
    expect(screen.getByRole('heading', { name: 'Count the hens' })).toBeInTheDocument()
  })

  it('takes one picture without a way to sweep', async () => {
    await startCamera('Take a picture')
    expect(fake.counter.record).toHaveBeenCalledWith(expect.objectContaining({ mode: 'picture' }))
    expect(screen.queryByText('Left wall')).toBeNull()
  })
})

describe('counting', () => {
  it('shows how far it is and can be stopped', async () => {
    const { user } = await openApp('/')
    await user.upload(screen.getByLabelText('Saved video or photo'), video)
    const [file, options] = fake.counter.countFile.mock.calls[0]!
    expect(file).toBe(video)
    act(() => options.onProgress({ step: 'counting', picture: 24, of: 38, secondsLeft: 18, part: 0.63, preview: null }))
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '63')
    expect(screen.getByText('About 20 seconds left')).toBeInTheDocument()
    expect(screen.getByText('Picture 24 of 38')).toBeInTheDocument()
    act(() => options.onProgress({ step: 'loading', done: 12_000_000, total: 38_000_000 }))
    expect(screen.getByText('Getting the counter ready, first time only')).toBeInTheDocument()
    expect(screen.getByText('12 of 38 MB')).toBeInTheDocument()
    await user.click(button('Cancel'))
    expect(options.signal.aborted).toBe(true)
    expect(screen.getByRole('heading', { name: 'Count the hens' })).toBeInTheDocument()
  })
})

describe('when something goes wrong', () => {
  it('says that the camera is blocked and tries again', async () => {
    fake.counter.record.mockRejectedValueOnce(new CounterError('camera-blocked'))
    const { user } = await openApp('/')
    await user.click(button('Start counting'))
    expect(await screen.findByRole('heading', { name: 'The camera is blocked' })).toHaveFocus()
    expect(screen.getByText(/Allow the camera when the browser asks/)).toBeInTheDocument()
    await user.click(button('Try again'))
    await waitFor(() => expect(button('Done')).toBeEnabled())
  })

  it('never stays on a dead camera, for example when the page was hidden', async () => {
    await startCamera()
    await act(async () => fake.camera.fail(new DOMException('Stopped', 'AbortError')))
    expect(await screen.findByRole('heading', { name: 'The camera stopped' })).toBeInTheDocument()
  })

  it.each([
    ['no-camera', 'No camera found'],
    ['cannot-open-video', 'This video did not open'],
    ['cannot-open-photo', 'This photo did not open'],
  ] as const)('offers a saved file for %s', async (problem, title) => {
    fake.counter.countFile.mockRejectedValueOnce(new CounterError(problem))
    const { user } = await openApp('/')
    await user.upload(screen.getByLabelText('Saved video or photo'), video)
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Saved video or photo'), video)
    expect(fake.counter.countFile).toHaveBeenCalledTimes(2)
  })

  it('counts the same recording again after the model did not load', async () => {
    fake.counter.count.mockRejectedValueOnce(new CounterError('model-did-not-load'))
    const { user } = await startCamera()
    const taken = { pictures: 38 }
    await act(async () => fake.camera.take(taken))
    expect(await screen.findByRole('heading', { name: 'The counter is not on this phone yet' })).toBeInTheDocument()
    await user.click(button('Try again'))
    expect(fake.counter.count).toHaveBeenCalledTimes(2)
    expect(fake.counter.count.mock.calls[1]![0]).toBe(taken)
  })

  it('goes back to the start', async () => {
    fake.counter.countFile.mockRejectedValueOnce(new Error('anything'))
    const { user } = await openApp('/')
    await user.upload(screen.getByLabelText('Saved video or photo'), video)
    await screen.findByRole('heading', { name: 'The count did not finish' })
    await user.click(button('Back'))
    expect(screen.getByRole('heading', { name: 'Count the hens' })).toBeInTheDocument()
  })
})

describe('leaving a count that was not saved', () => {
  async function openResult() {
    fake.counter.countFile.mockResolvedValueOnce(result())
    const app = await openApp('/today', '/')
    await app.user.upload(screen.getByLabelText('Saved video or photo'), video)
    await screen.findByRole('heading', { name: /56 of 58 hens seen/ })
    return app
  }

  it('asks before the cross throws it away', async () => {
    const { user } = await openResult()
    await user.click(button('Close'))
    const question = screen.getByRole('dialog', { name: 'Throw away this count?' })
    expect(question).toHaveTextContent('56 hens and 1 egg counted, not saved yet.')
    await user.click(within(question).getByRole('button', { name: 'Keep it' }))
    expect(screen.getByRole('heading', { name: /56 of 58/ })).toBeInTheDocument()
    await user.click(button('Close'))
    await user.click(button('Throw it away'))
    expect(screen.getByRole('heading', { name: 'Count the hens' })).toBeInTheDocument()
  })

  it('asks before counting again', async () => {
    const { user } = await openResult()
    await user.click(button('Count again'))
    await user.click(button('Throw it away'))
    expect(fake.counter.record).toHaveBeenCalled()
  })

  it('asks when the person goes back or to another page', async () => {
    const { user, router, address } = await openResult()
    await act(() => router.navigate('/history'))
    await user.click(button('Keep it'))
    expect(address()).toBe('/')
    await act(() => router.navigate('/history'))
    await user.click(button('Throw it away'))
    await waitFor(() => expect(address()).toBe('/history'))
  })
})
