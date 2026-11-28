// The work status of a request (new / progress / closed / spam) as the attributes of a PrimeVue Tag (SPEC 4.7, 2.5). requestMeta.js is not changed: the label comes from there.
//   <Tag :value="workLabel(status)" v-bind="workTag(status)" />
// new: no severity (primary), progress: info, closed: secondary, spam: secondary struck through; an unknown status is secondary.
export function workTag(status) {
  switch (status) {
    case 'new': return { severity: undefined, class: 'wc-new' }
    case 'progress': return { severity: 'info', class: 'wc-progress' }
    case 'closed': return { severity: 'secondary', class: 'wc-closed' }
    case 'spam': return { severity: 'secondary', class: 'wc-spam line-through' }
    default: return { severity: 'secondary', class: 'wc-other' }
  }
}
