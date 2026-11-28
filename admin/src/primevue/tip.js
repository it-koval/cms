// The options of the `v-tooltip` directive (SPEC 4.3): the text, off on a touch screen (a finger has no hover), a pause before it shows.
//   <Button v-tooltip="tip(t('x'))" />
import { vp } from '@/utils/viewport.js'

export const tip = (text) => ({ value: text, disabled: vp.touch, showDelay: 400 })
