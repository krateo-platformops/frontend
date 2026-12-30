/**
 * #1533: a node whose parent is not in the data (deleted, or filtered out). G6 throws on an edge from a node it does not
 * have, and the chart was replaced by the library's error text; the node is drawn, without the arrow from its parent.
 */
import { describe, expect, it } from 'vitest'

import { toGraphData } from './utils'

const node = (uid: string, parents: string[] = []) => ({ kind: 'Service', name: uid, parentRefs: parents.map((parent) => ({ uid: parent })), uid })

describe('toGraphData — a parent that is not in the data', () => {
  it('keeps every node and leaves out the edge from the missing parent', () => {
    const graph = toGraphData([node('orders', ['orders-db']), node('shop', ['orders'])])
    expect(graph.nodes.map((one) => one.id)).toEqual(['orders', 'shop'])
    expect(graph.edges).toEqual([{ source: 'orders', target: 'shop' }])
  })

  it('CONTROL: a parent that is there keeps its edge', () => {
    const graph = toGraphData([node('orders-db'), node('orders', ['orders-db'])])
    expect(graph.edges).toEqual([{ source: 'orders-db', target: 'orders' }])
  })
})
