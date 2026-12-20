import codex from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'
export const logos = [codex, claude, gemini]

// Keeping asset imports in this façade makes history logic testable in Node.
export * from './threads'
