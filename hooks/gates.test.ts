import { expect, test } from 'claude-code/testing'
import { splitOptions } from './gates'

const PROPOSAL = `The cache is now out of scope too. That leaves the importer and the export job. Go?

1. Rebuild the index and wait for it to finish.
2. Deploy the importer, then poll until it is healthy.
3. Restart the worker and the app.`

test('a list under a one-word go-ahead ask is a plan to approve, with the word to reply', async () => {
  const found = splitOptions(PROPOSAL)!
  expect(found.approve).toBe('go')
  expect(found.options.map(o => o.key)).toEqual(['1', '2', '3'])
})

test('other go-ahead asks map to the word a person would type', async () => {
  const ask = (q: string) => splitOptions(`${q}\n\n1. Build it.\n2. Ship it.`)?.approve
  expect(ask('Proceed?')).toBe('proceed')
  expect(ask('Here is the plan. Ship it?')).toBe('ship it')
  expect(ask('Sound good?')).toBe('yes')
  expect(ask('OK to run these?')).toBe('yes')
})

test('a real choice is not a plan to approve', async () => {
  expect(splitOptions('Which way should I ship it?\n\n1. Push now.\n2. Hold.')?.approve).toBeUndefined()
})
