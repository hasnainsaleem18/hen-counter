/** Two groups that may be the same hen. A group's version goes up when it grows, which makes older links to it worthless. */
export interface Link {
  score: number
  a: number
  b: number
  versionA: number
  versionB: number
}

/** Gives the strongest link first (a binary heap). */
export class LinkQueue {
  private readonly items: Link[] = []

  get length(): number {
    return this.items.length
  }

  push(link: Link): void {
    const { items } = this
    let i = items.length
    items.push(link)
    while (i) {
      const parent = (i - 1) >> 1
      if (items[parent]!.score >= link.score) break
      items[i] = items[parent]!
      i = parent
    }
    items[i] = link
  }

  pop(): Link | undefined {
    const { items } = this
    const top = items[0]
    const last = items.pop()
    if (items.length && last) {
      let i = 0
      for (;;) {
        let child = 2 * i + 1
        if (child >= items.length) break
        if (child + 1 < items.length && items[child + 1]!.score > items[child]!.score) child++
        if (items[child]!.score <= last.score) break
        items[i] = items[child]!
        i = child
      }
      items[i] = last
    }
    return top
  }
}
