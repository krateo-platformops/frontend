import { ESLint } from 'eslint'
import fs from 'fs'
const dirs = process.argv.slice(2)
const eslint = new ESLint({ overrideConfig: [{ files:['**/*.tsx'], rules: { 'react/jsx-no-literals': ['error', { noStrings: true, allowedStrings: [], ignoreProps: false }] } }] })
const res = await eslint.lintFiles(dirs.map(d=>`${d}/**/*.tsx`))
for (const r of res) { if (/\.test\./.test(r.filePath)) continue
  const ms = r.messages.filter(m=>m.ruleId==='react/jsx-no-literals'); if(!ms.length) continue
  const lines = fs.readFileSync(r.filePath,'utf8').split('\n')
  console.log('## '+r.filePath.replace(/.*\/ui\/src\//,''))
  for (const m of ms) console.log(m.line+': '+lines[m.line-1].trim().slice(0,160))
}
