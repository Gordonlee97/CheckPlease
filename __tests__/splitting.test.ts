import { computeSplit } from '../src/lib/splitting'
import { Person, Item } from '../src/lib/types'

const gordon: Person = { id: 'g', name: 'Gordon' }
const sarah: Person = { id: 's', name: 'Sarah' }
const mike: Person = { id: 'm', name: 'Mike' }

describe('computeSplit', () => {
  it('single person takes all items, tax, and tip', () => {
    const items: Item[] = [{ id: '1', name: 'Burger', price: 14, assignedTo: ['g'] }]
    const result = computeSplit([gordon], items, 2, 4, 20)
    expect(result).toHaveLength(1)
    expect(result[0].itemSubtotal).toBe(14)
    expect(result[0].taxShare).toBe(2)
    expect(result[0].tipShare).toBe(4)
    expect(result[0].total).toBe(20)
  })

  it('two people split proportionally by subtotal', () => {
    const items: Item[] = [
      { id: '1', name: 'Burger', price: 14, assignedTo: ['g'] },
      { id: '2', name: 'Salad', price: 10, assignedTo: ['s'] },
    ]
    const result = computeSplit([gordon, sarah], items, 2.4, 4.8, 31.2)
    const g = result.find(r => r.personId === 'g')!
    const s = result.find(r => r.personId === 's')!
    expect(g.itemSubtotal).toBe(14)
    expect(g.taxShare).toBe(1.4)
    expect(g.tipShare).toBe(2.8)
    expect(g.total).toBe(18.2)
    expect(s.total).toBe(13)
    expect(g.total + s.total).toBeCloseTo(31.2, 10)
  })

  it('shared item splits cost equally among assignees', () => {
    const items: Item[] = [
      { id: '1', name: 'Burger', price: 14, assignedTo: ['g'] },
      { id: '2', name: 'Nachos', price: 12, assignedTo: ['g', 's'] },
    ]
    const result = computeSplit([gordon, sarah], items, 0, 0, 26)
    const g = result.find(r => r.personId === 'g')!
    const s = result.find(r => r.personId === 's')!
    expect(g.itemSubtotal).toBe(20)
    expect(s.itemSubtotal).toBe(6)
    expect(g.total + s.total).toBe(26)
  })

  it('rounding guarantee: totals sum exactly to receiptTotal', () => {
    const items: Item[] = [{ id: '1', name: 'Shared', price: 10, assignedTo: ['g', 's', 'm'] }]
    const result = computeSplit([gordon, sarah, mike], items, 1, 2, 13)
    const sum = result.reduce((acc, r) => acc + r.total, 0)
    expect(Math.round(sum * 100)).toBe(Math.round(13 * 100))
  })

  it('marks shared items and records split price per person', () => {
    const items: Item[] = [{ id: '1', name: 'Nachos', price: 12, assignedTo: ['g', 's'] }]
    const result = computeSplit([gordon, sarah], items, 0, 0, 12)
    const g = result.find(r => r.personId === 'g')!
    expect(g.assignedItems[0].shared).toBe(true)
    expect(g.assignedItems[0].price).toBe(6)
  })

  it('component invariant: itemSubtotal + taxShare + tipShare === total for every person', () => {
    const items: Item[] = [{ id: '1', name: 'Shared', price: 10, assignedTo: ['g', 's', 'm'] }]
    const result = computeSplit([gordon, sarah, mike], items, 1, 2, 13)
    for (const share of result) {
      const componentSum = Math.round((share.itemSubtotal + share.taxShare + share.tipShare) * 100)
      expect(componentSum).toBe(Math.round(share.total * 100))
    }
  })

  it('handles zero tax and tip with rounding', () => {
    const items: Item[] = [{ id: '1', name: 'Shared', price: 10, assignedTo: ['g', 's', 'm'] }]
    const result = computeSplit([gordon, sarah, mike], items, 0, 0, 10)
    const sum = result.reduce((acc, r) => acc + r.total, 0)
    expect(Math.round(sum * 100)).toBe(1000)
    for (const share of result) {
      const componentSum = Math.round((share.itemSubtotal + share.taxShare + share.tipShare) * 100)
      expect(componentSum).toBe(Math.round(share.total * 100))
    }
  })

  it('shared item price per person is rounded to 2 decimals', () => {
    const items: Item[] = [{ id: '1', name: 'Nachos', price: 10, assignedTo: ['g', 's', 'm'] }]
    const result = computeSplit([gordon, sarah, mike], items, 0, 0, 10)
    for (const share of result) {
      for (const item of share.assignedItems) {
        const str = item.price.toString()
        const decimals = str.includes('.') ? str.split('.')[1].length : 0
        expect(decimals).toBeLessThanOrEqual(2)
      }
    }
  })

  describe('totals always add up to the receipt', () => {
    const cents = (n: number) => Math.round(n * 100)
    const sumTotals = (r: { total: number }[]) => r.reduce((acc, x) => acc + cents(x.total), 0)

    it('split equally on many items does not lose cents', () => {
      // 6 x $10 split 3 ways: rounding each share to 3.33 used to total $59.94
      const items: Item[] = Array.from({ length: 6 }, (_, i) => ({
        id: String(i), name: `Dish ${i}`, price: 10, assignedTo: ['g', 's', 'm'],
      }))
      const result = computeSplit([gordon, sarah, mike], items, 0, 0, 60)
      expect(sumTotals(result)).toBe(6000)
      // Leftover pennies are spread around, not all dumped on one person
      for (const r of result) expect(r.total).toBe(20)
    })

    it('several shared items plus tax and tip still sum exactly', () => {
      const items: Item[] = [
        { id: '1', name: 'A', price: 10, assignedTo: ['g', 's', 'm'] },
        { id: '2', name: 'B', price: 7, assignedTo: ['g', 's', 'm'] },
        { id: '3', name: 'C', price: 11.11, assignedTo: ['g', 's', 'm'] },
        { id: '4', name: 'D', price: 5, assignedTo: ['s', 'm'] },
        { id: '5', name: 'E', price: 0.1, assignedTo: ['g', 's', 'm'] },
      ]
      // subtotal 33.21, tax 2.99, tip 6.65
      const result = computeSplit([gordon, sarah, mike], items, 2.99, 6.65, 42.85)
      expect(sumTotals(result)).toBe(4285)
      expect(result.reduce((a, r) => a + cents(r.taxShare), 0)).toBe(299)
      expect(result.reduce((a, r) => a + cents(r.tipShare), 0)).toBe(665)
    })

    it("each person's item lines add up to their item subtotal", () => {
      const items: Item[] = Array.from({ length: 4 }, (_, i) => ({
        id: String(i), name: `Dish ${i}`, price: 10, assignedTo: ['g', 's', 'm'],
      }))
      const result = computeSplit([gordon, sarah, mike], items, 0, 0, 40)
      for (const r of result) {
        expect(r.assignedItems.reduce((a, i) => a + cents(i.price), 0)).toBe(cents(r.itemSubtotal))
      }
    })
  })

  it('mid-assignment, tax and tip only cover the items assigned so far', () => {
    const items: Item[] = [
      { id: '1', name: 'Burger', price: 10, assignedTo: ['g'] },
      { id: '2', name: 'Salad', price: 10, assignedTo: [] },
    ]
    const result = computeSplit([gordon, sarah], items, 2, 4, 26)
    const g = result.find(r => r.personId === 'g')!
    expect(g.taxShare).toBe(1)
    expect(g.tipShare).toBe(2)
    expect(g.total).toBe(13)
  })

  describe('when every item is free, tax and tip split evenly', () => {
    it('two people with one free item share tax and tip equally', () => {
      const items: Item[] = [{ id: '1', name: 'Water', price: 0, assignedTo: ['g'] }]
      const result = computeSplit([gordon, sarah], items, 3, 1, 4)
      for (const r of result) {
        expect(r.taxShare).toBe(1.5)
        expect(r.tipShare).toBe(0.5)
      }
    })

    it('three people: shares add up exactly to the tax', () => {
      const items: Item[] = [
        { id: '1', name: 'Water', price: 0, assignedTo: ['g', 's'] },
        { id: '2', name: 'Bread', price: 0, assignedTo: [] },
      ]
      const result = computeSplit([gordon, sarah, mike], items, 1, 0, 1)
      expect(result.map(r => r.taxShare).sort()).toEqual([0.33, 0.33, 0.34])
      for (const r of result) {
        expect(Math.round((r.itemSubtotal + r.taxShare + r.tipShare) * 100)).toBe(Math.round(r.total * 100))
      }
      expect(result.reduce((a, r) => a + Math.round(r.total * 100), 0)).toBe(100)
    })

    it('splits whole-unit tax evenly in a currency without cents', () => {
      const items: Item[] = [{ id: '1', name: 'Tea', price: 0, assignedTo: ['g'] }]
      const result = computeSplit([gordon, sarah, mike], items, 100, 0, 100, 'JPY')
      expect(result.map(r => r.taxShare).sort()).toEqual([33, 33, 34])
      for (const r of result) expect(Number.isInteger(r.total)).toBe(true)
    })
  })

  it('ignores assignments to people no longer in the split', () => {
    // Bob was removed after assigning; his id is still on the shared item
    const items: Item[] = [
      { id: '1', name: 'Shared', price: 30, assignedTo: ['g', 'bob'] },
      { id: '2', name: 'Pasta', price: 30, assignedTo: ['s'] },
    ]
    const result = computeSplit([gordon, sarah], items, 6, 0, 66)
    const g = result.find(r => r.personId === 'g')!
    expect(g.itemSubtotal).toBe(30)
    expect(g.assignedItems[0].shared).toBe(false)
    expect(result.reduce((a, r) => a + Math.round(r.total * 100), 0)).toBe(6600)
  })

  // Shares were worked out to the cent even for yen and won, which have no
  // minor unit; each ¥333.33 then displayed as ¥333 and the total as ¥999.
  it('splits currencies without cents into whole units that add up', () => {
    const items: Item[] = [{ id: '1', name: 'Ramen', price: 1000, assignedTo: ['g', 's', 'm'] }]
    const result = computeSplit([gordon, sarah, mike], items, 0, 0, 1000, 'JPY')
    expect(result.map(r => r.total).sort()).toEqual([333, 333, 334])
    for (const r of result) expect(Number.isInteger(r.total)).toBe(true)
  })

  // The small-gap correction for OCR mismatches used to dump the whole gap
  // on a tiny tax share and push it below zero.
  it('never makes a share negative when correcting a small mismatch', () => {
    const items: Item[] = [
      { id: '1', name: 'Steak', price: 10, assignedTo: ['g'] },
      { id: '2', name: 'Mint', price: 0.1, assignedTo: ['s'] },
    ]
    const result = computeSplit([gordon, sarah], items, 0.01, 0, 10.07)
    for (const r of result) {
      expect(r.taxShare).toBeGreaterThanOrEqual(0)
      expect(r.tipShare).toBeGreaterThanOrEqual(0)
      expect(r.itemSubtotal).toBeGreaterThanOrEqual(0)
    }
    expect(result.reduce((a, r) => a + Math.round(r.total * 100), 0)).toBe(1007)
  })
})

