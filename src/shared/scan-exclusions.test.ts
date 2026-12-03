import {describe,expect,it} from 'vitest'
import {scanPathMatcher,normalizeScanExcludedDirectories,isScanPathExcluded,scanPathsOverlap,scanIgnoreAncestors} from './scan-exclusions'
describe('scan directory exclusions',()=>{
  it('offers nearest parents through the scan boundary, preserving names and excluding volume/share roots',()=>{
    const file='/Users/fangcl/Downloads/work/标书/商务及技术比选应答书【最终1223】.docx'
    expect(scanIgnoreAncestors(file,'/')).toEqual(['/Users/fangcl/Downloads/work/标书','/Users/fangcl/Downloads/work','/Users/fangcl/Downloads','/Users/fangcl','/Users'])
    expect(scanIgnoreAncestors(file,'/Users/fangcl/Downloads')).toEqual(['/Users/fangcl/Downloads/work/标书','/Users/fangcl/Downloads/work'])
    expect(scanIgnoreAncestors('/scan/file','/scan')).toEqual([])
    expect(scanIgnoreAncestors('/other/file','/scan')).toEqual([])
    expect(scanIgnoreAncestors('/scan/back\\slash/file','/scan')).toEqual(['/scan/back\\slash'])
    expect(scanIgnoreAncestors('C:\\Users\\Alex\\Work\\file.docx','c:/')).toEqual(['C:\\Users\\Alex\\Work','C:\\Users\\Alex','C:\\Users'])
    expect(scanIgnoreAncestors('C:/Users/Alex/Work/file.docx','c:/users/alex')).toEqual(['C:/Users/Alex/Work'])
    expect(scanIgnoreAncestors('\\\\Server\\Share\\Work\\file.docx','\\\\server\\share')).toEqual(['\\\\Server\\Share\\Work'])
    expect(scanIgnoreAncestors('//Server/Share/file.docx','//server/share')).toEqual([])
  })
  it('normalizes absolute paths without changing valid spaces or POSIX backslashes',()=>{
    expect(normalizeScanExcludedDirectories(['/Users/alex/Private/','/Users/alex/./Private','/Users/alex/x/../Private','/Users/alex/trailing ','/Users/alex/back\\slash','relative',null,'/bad\npath'])).toEqual(['/Users/alex/Private','/Users/alex/trailing ','/Users/alex/back\\slash'])
  })
  it('matches full components and nested directories, never sibling prefixes',()=>{
    expect(isScanPathExcluded('/Users/alex/Private/child',['/Users/alex/Private'])).toBe(true)
    expect(isScanPathExcluded('/Users/alex/Private-copy',['/Users/alex/Private'])).toBe(false)
    expect(isScanPathExcluded('/Users/alex/Public/../Private/file',['/Users/alex/Private'])).toBe(true)
    expect(scanPathsOverlap('/Users/alex',['/Users/alex/Private'])).toBe(true)
    expect(scanPathsOverlap('/Users/alex/Public',['/Users/alex/Private'])).toBe(false)
    expect(isScanPathExcluded('/anything',['/'])).toBe(true)
  })
  it('normalizes Windows drives and UNC paths with case-insensitive boundaries',()=>{
    expect(normalizeScanExcludedDirectories(['C:\\Users\\Alex\\Private','c:/users/alex/private/'])).toEqual(['c:/users/alex/private'])
    expect(isScanPathExcluded('C:\\Users\\Alex\\Private\\child',['c:/users/alex/private'])).toBe(true)
    expect(isScanPathExcluded('C:\\Users\\Alex\\Private-copy',['c:/users/alex/private'])).toBe(false)
    expect(isScanPathExcluded('C:\\anything',['c:/'])).toBe(true)
    expect(isScanPathExcluded('\\\\server\\Share\\folder\\child',['\\\\SERVER\\share\\folder'])).toBe(true)
    expect(isScanPathExcluded('\\\\server\\Share2\\file',['\\\\server\\Share'])).toBe(false)
  })
})

it('matches large removal batches on complete normalized path components',()=>{
  const matches=scanPathMatcher(['/home/photos/a.jpg','/home/cache','C:\\Users\\Test\\Data','//server/share/old'])
  for(const path of ['/home/photos/a.jpg','/home/cache/file','c:/users/test/data/image.jpg','//server/share/old/nested'])expect(matches(path)).toBe(true)
  for(const path of ['/home/photos/a.jpg.bak','/home/cache-new','C:/Users/Test/Database','//server/share/older'])expect(matches(path)).toBe(false)
  expect(scanPathMatcher(['/'])('/any/path')).toBe(true)
  expect(scanPathMatcher(['C:/'])('c:/any/path')).toBe(true)
})
