"""Build verified release assets for the current main commit, then publish them together."""
import json
import os
from pathlib import Path
import subprocess
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent))
from build import SOURCE,OUTPUT,PATCH,VERSION,install

REPO='Deluzii/Compass-EE2'
INDEX=OUTPUT.with_name('Compass-EE2-release.json')

def gh(*args):
    return subprocess.check_output(['gh',*args],text=True,encoding='utf8',timeout=300,cwd=SOURCE).strip()

def head():
    return gh('api','repos/'+REPO+'/git/ref/heads/main','--jq','.object.sha')

def version():
    rows=json.loads(gh('release','list','--repo',REPO,'--limit','100','--json','tagName,isPrerelease,isDraft'))
    releases=[install.version_tuple(row['tagName'].removeprefix('v')) for row in rows if not row['isPrerelease']]
    base=install.version_tuple(install.VERSION)
    if not releases or max(releases)<base:return install.VERSION
    major,minor,patch=max(releases)
    return f'{major}.{minor}.{patch+1}'

def publish():
    commit=os.environ['GITHUB_SHA']
    if head()!=commit:
        print('A newer main commit is waiting. Skipping the older release.')
        return
    install.check(version()==VERSION,'Release number changed during testing')
    tag='v'+VERSION
    meta=json.loads(json.loads(INDEX.read_bytes())['signed'])
    install.check(meta['version']==VERSION and meta['project']==REPO,'Unexpected signed project')
    for item in [OUTPUT,PATCH]:
        install.check(meta['files'][item.name]['sha256']==install.sha(item.read_bytes()),'Package changed')
    message=f'''## Compass for Exiled Exchange 2 {tag}

[Download the Windows installer](https://github.com/{REPO}/releases/download/{tag}/{OUTPUT.name})

Extract the ZIP, quit EE2 from its tray icon, run **Install.cmd** and reopen EE2.
Open **Shift + Space → Compass → Setup**. Path of Building 2 is optional.

**High Endgame Local** now uses [NeverSink 6 Uber Plus](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2)
colors, font sizes, sounds, beams and icons. **Breach and Simulacrum Splinters
always show**, from singles up. Other Compass filtering rules and automatic
pricing stay in place. No separate sound files are needed.

**The filter stays opt-in.** To use it for T15+ trade maps, turn
it on in **Compass → Setup** and select **Compass High Endgame Local** once in
PoE 2 under **Options → Game → Item Filter**. EE2 prices update the 1-chaos
stack cutoff while EE2 runs. Changes apply at the next filter load. Reload
manually for immediate changes. Your current filter selection stays intact.

On v1.32.x, choose **Setup → Check now**. On v1.33.x, open **Setup → Updates**.
Quit EE2 from the tray when the download is ready, wait a few seconds and reopen it.
Starting with v1.32.1, live notices are on by default. The [ntfy.sh relay](https://docs.ntfy.sh/privacy/)
sees your IP address and public release information. You can turn live notices off
in Setup and keep automatic GitHub checks.

The small update ZIP and release JSON are for the automatic updater.

[Installation guide](https://github.com/{REPO}/blob/{commit}/share/README.txt)

Installer SHA-256 · `{meta['files'][OUTPUT.name]['sha256']}`'''
    args=['--repo',REPO]
    gh('release','create',tag,*args,'--draft','--target',commit,'--title','Compass EE2 '+tag,
       '--notes',message,str(OUTPUT),str(PATCH),str(INDEX))
    assets=json.loads(gh('release','view',tag,*args,'--json','assets'))['assets']
    for item in [OUTPUT,PATCH,INDEX]:
        data=next(x for x in assets if x['name']==item.name)
        install.check(data['size']==item.stat().st_size and
                      (not data.get('digest') or data['digest']=='sha256:'+install.sha(item.read_bytes())),
                      'Uploaded asset did not match '+item.name)
    install.check(head()==commit,'A newer main commit arrived. Leaving this release as a draft.')
    gh('release','edit',tag,*args,'--draft=false','--latest')
    print(gh('release','view',tag,*args,'--json','url','--jq','.url'))
    if os.getenv('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'],'a',encoding='utf-8') as out:
            out.write('published=true\n')

if __name__=='__main__':
    if sys.argv[1:]==['version']:print(version())
    elif sys.argv[1:]==['publish']:publish()
    else:sys.exit('Expected version or publish')
