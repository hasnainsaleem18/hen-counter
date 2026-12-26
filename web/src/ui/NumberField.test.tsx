import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { MOST, NumberField } from './NumberField'

afterEach(cleanup)

function open(first: number, limits: { min?: number; max?: number } = {}) {
  const Example = () => {
    const [value, setValue] = useState(first)
    return (
      <>
        <NumberField label="Hens" thing="hen" value={value} onChange={setValue} {...limits} />
        <output>{value}</output>
      </>
    )
  }
  render(<Example />)
  return {
    user: userEvent.setup(),
    box: screen.getByRole('textbox', { name: 'Hens' }),
    less: screen.getByRole('button', { name: 'One hen less' }),
    more: screen.getByRole('button', { name: 'One hen more' }),
    value: () => Number(screen.getByRole('status').textContent),
  }
}

describe('a number', () => {
  it('goes up and down by one', async () => {
    const { user, less, more, value } = open(5)
    await user.click(more)
    await user.click(more)
    await user.click(less)
    expect(value()).toBe(6)
  })

  it('is replaced by typing, without having to delete it first', async () => {
    const { user, box, value } = open(58)
    await user.click(box)
    await user.keyboard('61')
    expect(value()).toBe(61)
    expect(box).toHaveValue('61')
  })

  it('takes digits only', async () => {
    const { user, box, value } = open(1)
    await user.click(box)
    await user.keyboard('-1a2.')
    expect(value()).toBe(12)
  })

  it('can be empty while typing, and shows the number again afterwards', async () => {
    const { user, box, value } = open(7)
    await user.clear(box)
    expect(box).toHaveValue('')
    await user.tab()
    expect(box).toHaveValue('7')
    expect(value()).toBe(7)
  })

  it('stays between its limits', async () => {
    const { user, box, less, more, value } = open(1, { min: 1, max: 3 })
    expect(less).toBeDisabled()
    await user.click(box)
    await user.keyboard('9')
    expect(value()).toBe(3)
    expect(more).toBeDisabled()
  })

  it('never gets larger than a record can hold', async () => {
    const { user, box, value } = open(1)
    await user.click(box)
    await user.keyboard('99999999')
    expect(value()).toBe(MOST)
  })
})
