// A failed screen keeps the person's work in place; only the reload action leaves the page.
import { toast } from '@/components/ui/useToast.js'
import { t } from '@/i18n/index.js'

const CHUNK = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|ChunkLoadError/i
let lastShown = -Infinity

export const isLoadFailure = (e) => CHUNK.test(String((e && (e.message || e.name)) || e))

export function reportFailure(e) {
  console.error(e)
  const now = Date.now()
  if (now - lastShown < 10000) return
  lastShown = now
  toast.error(isLoadFailure(e) ? t('core.screen_load_failed') : t('core.something_failed'), {
    owner: 'load-failure',
    timeout: 60000,
    undo: () => window.location.reload(),
    undoLabel: t('core.reload'),
  })
}
