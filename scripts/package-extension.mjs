import { mkdir,cp } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
await mkdir('public/autofill',{recursive:true});
await cp('extension/core.js','public/autofill/core.js');await cp('extension/content.js','public/autofill/content.js');
execFileSync('python3',['-c',`import zipfile,pathlib,json
root=pathlib.Path('extension')
for advanced in [False,True]:
    target='public/applyflow-extension'+('-devtools' if advanced else '')+'.zip'
    with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as z:
        for p in sorted(root.rglob('*')):
            if not p.is_file(): continue
            if p.name=='manifest.json' and advanced:
                manifest=json.loads(p.read_text())
                manifest['name']='Applyflow — Application Assistant (DevTools)'
                manifest['permissions'].append('debugger')
                z.writestr('manifest.json',json.dumps(manifest,indent=2))
            else: z.write(p,p.relative_to(root))`],{cwd:resolve('.')});
console.log('Packaged the Chrome extension and shared practice-page scripts.');
