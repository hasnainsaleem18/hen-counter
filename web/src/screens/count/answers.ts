import type { Answer, Mark } from './machine'

/** What a dot can be changed to. */
export function answersFor(mark: Mark): { to: Answer; words: string }[] {
  const yes: { to: Answer; words: string }[] = mark.sure
    ? []
    : [{ to: mark.kind, words: mark.kind === 'hen' ? 'Yes, it is a hen' : 'Yes, it is an egg' }]
  return mark.kind === 'hen'
    ? [
        ...yes,
        { to: 'nothing', words: 'Not a hen' },
        { to: 'egg', words: 'It is an egg' },
        { to: 'repeat', words: 'Same hen, already counted' },
      ]
    : [...yes, { to: 'nothing', words: 'Not an egg' }, { to: 'hen', words: 'It is a hen' }]
}
