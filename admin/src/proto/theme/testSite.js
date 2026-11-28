// Test helper: vitest does not read .css files, so the real src/styles/tokens.css is read with fs (the page gets it from `tokens.css?raw`).
import { readFileSync } from 'node:fs'
import { cwd } from 'node:process'
import { loadTokens } from './siteTheme.js'

export const ROOT = `${cwd()}/` // admin/ (npm test runs there)

export const readText = (relative) => readFileSync(`${ROOT}${relative}`, 'utf8')

loadTokens(readText('src/styles/tokens.css'))
