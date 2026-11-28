// Sample data for prototype P3, in the shapes the three real screens give SortableTree today (English labels on purpose).
import * as T from '@/components/ui/treeOps.js'

/** Pages (PagesView): nested via T.nest of the flat list; `home` is locked, `legal` is not editable, an article may live only inside News (the rule of canPlace). */
export const pageRows = [
  { id: 1, parentId: null, title: 'Home', url: '/', template: 'home', status: 'published', home: true },
  { id: 2, parentId: null, title: 'About us', url: '/about', template: 'page', status: 'published' },
  { id: 3, parentId: null, title: 'Services', url: '/services', template: 'page', status: 'published' },
  { id: 31, parentId: 3, title: 'Web design', url: '/services/web', template: 'page', status: 'published' },
  { id: 32, parentId: 3, title: 'SEO', url: '/services/seo', template: 'page', status: 'draft' },
  { id: 4, parentId: null, title: 'News', url: '/news', template: 'news', status: 'published' },
  { id: 41, parentId: 4, title: 'First article', url: '/news/first', template: 'article', status: 'published' },
  { id: 42, parentId: 4, title: 'Second article', url: '/news/second', template: 'article', status: 'draft' },
  { id: 5, parentId: null, title: 'Contacts', url: '/contacts', template: 'page', status: 'published' },
  { id: 6, parentId: null, title: 'Legal', url: '/legal', template: 'page', status: 'published', readonly: true },
]
export const pageTree = () => T.nest(pageRows)
export const pageLocked = (p) => (p.home ? 'The home page stays first' : p.readonly ? 'You may not edit this page' : false)
export function pageRule({ node, parent }) {
  if (node.template === 'article' && !(parent && parent.template === 'news')) return 'An article can only live inside News'
  if (node.template === 'news' && parent) return 'News is a top level page'
  return true
}

/** Records of a collection with tree() (CollectionList): a flat list with parentId, no rules, no locks. */
export const recordRows = [
  { id: 'c1', parentId: null, title: 'Catalog' },
  { id: 'c2', parentId: 'c1', title: 'Chairs' },
  { id: 'c3', parentId: 'c1', title: 'Tables' },
  { id: 'c4', parentId: 'c3', title: 'Office tables' },
  { id: 'c5', parentId: null, title: 'Services' },
  { id: 'c6', parentId: null, title: 'Delivery' },
]
export const recordTree = () => T.nest(recordRows)

/** Menu areas (MenusEditor): ids are `_id`, rows have inputs, `depth` 2 for the header (one nested level) and 1 for the footer; all branches always open. */
export const menuItems = (depth) => (depth > 1
  ? [
    { _id: 'm1', label: 'Home', link: '/', children: [] },
    { _id: 'm2', label: 'Services', link: '/services', children: [{ _id: 'm21', label: 'Web design', link: '/services/web', children: [] }, { _id: 'm22', label: 'SEO', link: '/services/seo', children: [] }] },
    { _id: 'm3', label: 'About us', link: '/about', children: [] },
    { _id: 'm4', label: 'Contacts', link: '/contacts', children: [] },
  ]
  : [
    { _id: 'f1', label: 'Privacy', link: '/privacy', children: [] },
    { _id: 'f2', label: 'Terms', link: '/terms', children: [] },
  ])

/** n nodes in total: groups of `branch` nodes (one parent + branch-1 children), a second level only. */
export function bigTree(n = 500, branch = 25) {
  const out = []
  let id = 1
  while (id <= n) {
    const parent = { id: id++, title: `Group ${out.length + 1}`, children: [] }
    for (let i = 1; i < branch && id <= n; i++) parent.children.push({ id: id++, title: `Item ${parent.id}.${i}`, children: [] })
    out.push(parent)
  }
  return out
}

/** Media folders (FolderTree): flat, with the number of files. */
export const folderRows = [
  { id: 'f1', parentId: null, name: 'Photos', position: 0, files: 4 },
  { id: 'f2', parentId: 'f1', name: 'Events', position: 0, files: 2 },
  { id: 'f3', parentId: 'f1', name: 'Team', position: 1, files: 1 },
  { id: 'f4', parentId: null, name: 'Documents', position: 1, files: 3 },
  { id: 'f5', parentId: null, name: 'Logos', position: 2, files: 0 },
]
