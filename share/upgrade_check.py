"""Exercise an actual update against an isolated copy, never the running EE2."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import json,os,subprocess

sys.path.insert(0,str(Path(__file__).resolve().parent))
import build
from build import install

FIXTURE=r'''
import sys,os,json
from pathlib import Path
root=Path(sys.argv[1])
sys.path.insert(0,str(root/'Compass-EE2'))
import install
assert install.ROOT==install.HOME==root/'Compass-EE2'
assert install.LIVE.is_relative_to(root)
install.running=lambda:False
home=install.HOME
live=install.LIVE
files=home/'updates'
pending=files/'pending.zip'
original=live.read_bytes()
install.apply(live,home,home)
prior=live.read_bytes()
stamp=install.sha(pending.read_bytes())
size=pending.stat().st_size
version=sys.argv[2]
settings=home/'settings.json'
settings.write_text('{"autoUpdates":false}')
for digest in [stamp,'0'*64]:
    try:install.upgrade(version,digest,size)
    except ValueError:pass
    else:raise AssertionError('Untrusted or disabled update')
    assert live.read_bytes()==prior
settings.write_text('{"autoUpdates":true,"favorite":"kept"}')
try:install.upgrade(version,'0'*64,size)
except ValueError:pass
else:raise AssertionError('Tamper check')
assert live.read_bytes()==prior
install.upgrade(version,stamp,size)
assert not pending.exists() and live.read_bytes()!=prior
assert json.loads(install.Archive(live.read_bytes()).read(install.MARK))['version']==version
for asset in ('high-endgame.cjs','uber-plus.cjs','uber-plus.json','Compass High Endgame Local.filter'):
    assert install.Archive(live.read_bytes()).read('compass/'+asset)==(home/asset).read_bytes()
assert json.loads(settings.read_bytes())['favorite']=='kept'
assert json.loads((home/'runtime.json').read_bytes())['python']==sys.executable
install.apply(live,home,home,True)
assert live.read_bytes()==original
print('PASS upgrade, opt-out, tamper block, settings and runtime retained, exact uninstall')
'''

def run(package=None,version=None):
    original=install.LIVE.read_bytes()
    app=install.Archive(original)
    if install.MARK in app.files:
        key=json.loads(app.read(install.MARK))['original']
        original=(install.HOME/'backups'/(key+'.asar')).read_bytes()
        assert install.sha(original)==key
    with TemporaryDirectory(prefix='Compass upgrade test ') as name:
        root=Path(name).resolve()
        home=root/'Compass-EE2'
        live=root/'Programs'/'Exiled Exchange 2'/'resources'/'app.asar'
        install.write(live,original)
        if package:
            before='1.31.999'
        else:
            before=install.VERSION
            a,b,c=install.version_tuple(before)
            version=f'{a}.{b}.{c+1}'
        for k,v in build.sources():
            if k=='install.py':v=v.replace(install.VERSION.encode(),before.encode())
            install.write(home/k,v)
        runtime=dict(python=sys.executable,runtime=(home/'runtime-id.txt').read_text().strip())
        install.write(home/'runtime.json',json.dumps(runtime).encode())
        pending=home/'updates'/'pending.zip'
        pending.parent.mkdir()
        if package:install.write(pending,Path(package).read_bytes())
        else:
            build.VERSION=version
            build.archive_for(pending,list(build.sources()),False)
        subprocess.run([sys.executable,'-I','-B','-c',FIXTURE,str(root),version],
            env=dict(os.environ,LOCALAPPDATA=str(root)),check=True,timeout=90)

if __name__=='__main__':run(*sys.argv[1:])
