import { expect, it } from 'vitest'
import { inheritFloatingGeometry, projectDockLayout } from './workspace-layout.js'

it('layout projection and inheritance cannot transfer feature identity or resources', () => {
  const geometry = {
    placement: 'floating' as const,
    sidebarWidth: 480,
    floatingWidth: 800,
    floatingHeight: 600,
    floatingX: 30,
    floatingY: 20,
  }
  const target = { ...geometry, id: 'target', title: 'Target', anchor: {}, actions: {}, weight: 3 }
  expect(projectDockLayout(target)).toEqual(geometry)
  const source = { ...geometry, id: 'source', title: 'Source', anchor: {}, actions: {}, weight: 1 }
  const inherited = inheritFloatingGeometry(source, { ...target, floatingWidth: 900 })
  expect(inherited).toEqual({ ...source, floatingWidth: 900 })
  expect(inherited.anchor).toBe(source.anchor)
  expect(inherited.actions).toBe(source.actions)
  expect(inheritFloatingGeometry(source)).toBe(source)
})
