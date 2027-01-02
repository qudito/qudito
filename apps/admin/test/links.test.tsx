import { describe, it, expect, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Link } from '@tanstack/react-router'
import type { LinkOptions } from '@tanstack/react-router'
import { collectionLink, entryLink, newEntryLink } from '../src/links'
import { AdminTestRouter } from './lib/router'

afterEach(cleanup)

const hrefOf = (link: LinkOptions) => {
  render(
    <AdminTestRouter>
      <Link {...link}>go</Link>
    </AdminTestRouter>
  )
  return screen.getByRole('link', { name: 'go' }).getAttribute('href')
}

describe('collectionLink', () => {
  it.each([
    ['post', '/posts'],
    ['page', '/pages']
  ])('keeps the address %s had before declared collections', (name, href) => {
    expect(hrefOf(collectionLink(name))).toBe(href)
  })

  it('sends a declared collection to /content', () => {
    expect(hrefOf(collectionLink('product'))).toBe('/content/product')
  })
})

describe('entry links', () => {
  it('opens an entry by collection, locale and slug', () => {
    expect(
      hrefOf(entryLink({ collection: 'post', locale: 'en', slug: 'hello' }))
    ).toBe('/edit/post/en/hello')
  })

  it('opens a blank entry', () => {
    expect(hrefOf(newEntryLink('page'))).toBe('/edit/page/en/new')
  })
})
