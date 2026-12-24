import { beforeEach, describe, expect, it } from 'vitest'
import { baseName, currentFile, fileName, formatOf, setCurrentFile } from '../currentFile'

describe('currentFile', () => {
  beforeEach(() => setCurrentFile(null))

  it('reads the format and base name from a file name', () => {
    expect(formatOf('photo.JPG')).toBe('jpeg')
    expect(formatOf('photo.jpeg')).toBe('jpeg')
    expect(formatOf('photo.png')).toBe('png')
    // Formats we can't write are saved as PNG.
    expect(formatOf('anim.gif')).toBe('png')
    expect(baseName('my.photo.jpg')).toBe('my.photo')
    expect(baseName('.png')).toBe('Untitled')
    expect(fileName({ base: 'x', format: 'jpeg' })).toBe('x.jpg')
  })

  it('remembers the file for the tab and titles the page with it', () => {
    expect(currentFile()).toBeNull()
    setCurrentFile({ base: 'cat', format: 'jpeg' })
    expect(currentFile()).toEqual({ base: 'cat', format: 'jpeg' })
    expect(document.title).toBe('cat.jpg - Paint')
    setCurrentFile(null)
    expect(currentFile()).toBeNull()
    expect(document.title).toBe('Untitled - Paint')
  })
})
