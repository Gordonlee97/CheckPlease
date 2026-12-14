import { metadata as root } from '../src/app/layout'
import { metadata as newSplit } from '../src/app/new/layout'
import { metadata as splits } from '../src/app/splits/layout'
import { metadata as groups } from '../src/app/groups/layout'
import { metadata as editGroup } from '../src/app/groups/edit/layout'
import { metadata as history } from '../src/app/history/layout'
import { metadata as share } from '../src/app/share/layout'

jest.mock('next/font/google', () => ({
  Inter: () => ({ variable: '' }),
  Playfair_Display: () => ({ variable: '' }),
}))
jest.mock('../src/app/globals.css', () => ({}))

it('gives every route its own title, suffixed with the app name', () => {
  expect(root.title).toEqual({ default: 'CheckPlease', template: '%s · CheckPlease' })

  const titles = [newSplit, splits, editGroup, history, share].map(m => m.title)
  expect(titles).toEqual(['New split', 'All splits', 'Group', 'Saved split', 'Shared split'])
  // A plain string here would drop the suffix for the group editor underneath
  expect(groups.title).toEqual({ default: 'Groups', template: '%s · CheckPlease' })
})
