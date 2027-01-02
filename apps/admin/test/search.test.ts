import { describe, it, expect } from 'vitest'
import {
  contentListSearch,
  formsSearch,
  mediaSearch,
  parseContentSort,
  parseSearch,
  stringifySearch
} from '../src/search'

describe('parseSearch / stringifySearch', () => {
  // The router's default reader turns these into a number, a boolean and null.
  it('keeps every value as the text that was typed', () => {
    expect(parseSearch('?q=123&tag=true&category=null')).toEqual({
      q: '123',
      tag: 'true',
      category: 'null'
    })
  })

  it('writes plain query strings, so links shared before still match', () => {
    expect(stringifySearch({ status: 'not-published', q: '123' })).toBe(
      '?status=not-published&q=123'
    )
  })

  it.each(['a b', 'a+b', 'a&b=c', '"quoted"', 'ünï/çødé', '100%'])(
    'round-trips %s',
    (q) => {
      expect(parseSearch(stringifySearch({ q }))).toEqual({ q })
    }
  )

  it('leaves cleared filters out of the URL', () => {
    expect(stringifySearch({ q: undefined, tag: undefined })).toBe('')
  })

  it('round-trips a repeated param', () => {
    expect(parseSearch(stringifySearch({ q: ['a', 'b'] }))).toEqual({
      q: ['a', 'b']
    })
  })
})

describe('contentListSearch', () => {
  it('keeps valid filters', () => {
    const search = {
      q: 'launch',
      status: 'not-published',
      locale: 'en',
      category: 'news',
      tag: 'rust',
      featured: 'has',
      seo: 'custom',
      sort: 'title-asc'
    }
    expect(contentListSearch(search)).toEqual(search)
  })

  it('reads junk as no filter', () => {
    expect(
      contentListSearch({
        status: 'bogus',
        featured: 'maybe',
        seo: 'yes',
        sort: 'size-up',
        q: ''
      })
    ).toEqual({})
  })

  it('uses the first of a repeated param', () => {
    expect(contentListSearch({ q: ['a', 'b'] })).toEqual({ q: 'a' })
  })
})

describe('parseContentSort', () => {
  it('defaults to newest edits first', () => {
    expect(parseContentSort(undefined)).toEqual({
      key: 'updatedAt',
      dir: 'desc'
    })
  })
  it('splits a sort', () => {
    expect(parseContentSort('title-asc')).toEqual({ key: 'title', dir: 'asc' })
  })
})

describe('formsSearch / mediaSearch', () => {
  it('only accepts true or false for read', () => {
    expect(formsSearch({ form: 'contact', read: 'false' })).toEqual({
      form: 'contact',
      read: 'false'
    })
    expect(formsSearch({ read: 'perhaps' })).toEqual({})
  })
  it('passes media filters through as text', () => {
    expect(mediaSearch({ q: '1', type: 'image', sort: 'bytes-desc' })).toEqual({
      q: '1',
      type: 'image',
      sort: 'bytes-desc'
    })
  })
})
