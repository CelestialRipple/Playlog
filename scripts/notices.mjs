// Keep attribution for direct runtime dependencies alongside the source and image.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const sections = [
  'Playlog | Direct dependencies\nSee THIRD_PARTY_NOTICES.md for media, service and icon terms.',
]
for (const name of Object.keys(pkg.dependencies).sort()) {
  const dir = 'node_modules/' + name
  const meta = lock.packages[dir]
  const license = readdirSync(dir).find((f) => /^license(?:\.(?:txt|md))?$/i.test(f))
  const body = license
    ? readFileSync(join(dir, license), 'utf8').trim()
    : 'See https://www.npmjs.com/package/' +
      name +
      '/v/' +
      meta.version +
      ' and the upstream repository.'
  sections.push(name + ' ' + meta.version + ' | ' + meta.license + '\n\n' + body)
}
writeFileSync(
  'docs/dependencies.txt',
  sections.join('\n\n' + '='.repeat(72) + '\n\n').replace(/[ \t]+$/gm, '') + '\n',
)
