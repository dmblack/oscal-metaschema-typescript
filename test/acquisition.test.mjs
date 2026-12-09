/** @file Verifies complete stable selection and explicit upstream exclusion decisions without network calls. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { verifyPublishedSelection } from '../scripts/acquire-sources.mjs'
/** Reviewed fixture distinguishes stable-looking prerelease tags from stable publication status. */
const published = [{ tag_name: 'v1.0.0', draft: false, prerelease: false }, { tag_name: 'v1.0.5', draft: false, prerelease: true }]
const lock = { releases: [{ tag: 'v1.0.0' }], excluded: [{ tag: 'v1.0.5', reason: 'prerelease' }] }

test('acquisition preserves explicit exclusion reasons instead of inferring stability from version syntax',
  /** @returns {void} Confirms the exact reviewed stable and excluded inventories. */
  () => assert.deepEqual(verifyPublishedSelection(published, lock), [published[0]]))

test('new stable and excluded releases both require a reviewed snapshot update',
  /** @returns {void} Rejects coverage drift and previously unrecorded exclusion decisions. */
  () => {
    assert.throws(
      /** @returns {object[]} Attempts selecting an unreviewed stable upstream release. */
      () => verifyPublishedSelection([...published, { tag_name: 'v1.1.0', draft: false, prerelease: false }], lock), /Stable NIST coverage changed/u)
    assert.throws(
      /** @returns {object[]} Attempts silently dropping a newly published prerelease from the inventory. */
      () => verifyPublishedSelection([...published, { tag_name: 'v1.1.0-rc1', draft: false, prerelease: true }], lock), /exclusion inventory changed/u)
  })
