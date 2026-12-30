"""Build a Windows extension from explicit sources and pinned, unmodified packages.

Put python-3.12.10-embed-amd64.zip from python.org and the three CPython 3.12
win_amd64 wheels under test-output/release-inputs. Run compile_reader.py first.
"""
from pathlib import Path, PurePosixPath
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import json
import sys
import os
import re
import urllib.request

HERE=Path(__file__).resolve().parent
SOURCE=HERE.parent
sys.path.insert(0,str(SOURCE))
import install

FOLDER='Compass-EE2'
OUTPUT=Path(os.environ.get('COMPASS_OUTPUT',SOURCE.parent)).resolve()/'Compass-EE2-Windows.zip'
PATCH=OUTPUT.with_name('Compass-EE2-update.zip')
VERSION=os.environ.get('COMPASS_RELEASE_VERSION',install.VERSION)
INPUTS=SOURCE/'test-output'/'release-inputs'
RUNTIME={
    'python-3.12.10-embed-amd64.zip':'4acbed6dd1c744b0376e3b1cf57ce906f9dc9e95e68824584c8099a63025a3c3',
    'numpy-2.5.1-cp312-cp312-win_amd64.whl':'f7d60026c0bdb1380e83bfa7a0419c4577ee4b9a08880afcb6dadeb74c649fa2',
    'pillow-12.3.0-cp312-cp312-win_amd64.whl':'a2b55dd6b2a4c4b7d87ffa56bdb33fdc5fdb9a462173861a7bc097f17d91cb09',
    'scipy-1.18.1-cp312-cp312-win_amd64.whl':'5e4d44984abc0020154ea81b247adeddcc3ac5527b975ff798bd1ba0adc513c2',
}

def fetch():
    INPUTS.mkdir(exist_ok=True,parents=True)
    for name,digest in RUNTIME.items():
        file=INPUTS/name
        if file.is_file() and install.sha(file.read_bytes())==digest:continue
        if name.endswith('.zip'):
            url='https://www.python.org/ftp/python/3.12.10/'+name
        else:
            project,version=name.split('-')[:2]
            with urllib.request.urlopen('https://pypi.org/pypi/'+project+'/'+version+'/json',timeout=35) as f:
                url=next(i['url'] for i in json.load(f)['urls'] if i['filename']==name and i['digests']['sha256']==digest)
            install.check(url.startswith('https://files.pythonhosted.org/'),'Unexpected wheel host')
        with urllib.request.urlopen(url,timeout=120) as f:data=f.read(90_000_000)
        install.check(install.sha(data)==digest,'Runtime digest mismatch')
        install.write(file,data)

def command(action):
    return (r'''@echo off
setlocal DisableDelayedExpansion
title Compass for Exiled Exchange 2
echo Quit Exiled Exchange 2 from its tray icon first.
if not exist "%~dp0runtime\python.exe" (
  echo Extract the entire ZIP first, then try again.
  pause
  exit /b 1
)
"%~dp0runtime\python.exe" -I -B "%~dp0install.py" '''+action+'''
set "RESULT=%ERRORLEVEL%"
if "%RESULT%"=="0" (
  echo You can now reopen Exiled Exchange 2.
) else (
  echo Setup stopped. Check the message above.
)
pause
exit /b %RESULT%
''').replace('\n','\r\n').encode('ascii')

def sources():
    for k in install.ASSETS+install.WORKER+['LootReader.cs','runtime-id.txt']:
        buf=(SOURCE/k).read_bytes()
        if k=='install.py':
            buf,count=re.subn(rb"(?m)^VERSION = '[0-9.]+'",b"VERSION = '"+VERSION.encode('ascii')+b"'",buf)
            install.check(count==1,'Missing installer version')
        yield k,buf
    for k in install.ENGINE:
        yield 'engine/'+k,(SOURCE/'engine'/k).read_bytes()
    reader=SOURCE/'test-output'/'LootReader.exe'
    install.check(reader.stat().st_mtime_ns>=(SOURCE/'LootReader.cs').stat().st_mtime_ns,'Rebuild the Windows reader first')
    yield 'LootReader.exe',reader.read_bytes()
    yield 'README.txt',(HERE/'README.txt').read_text(encoding='utf8').replace('\n','\r\n').encode()
    yield 'Install.cmd',command('install')
    yield 'Uninstall.cmd',command('remove')

def runtime():
    for filename,digest in RUNTIME.items():
        file=INPUTS/filename
        install.check(install.sha(file.read_bytes())==digest,'Wrong release input '+filename)
        with ZipFile(file) as upstream:
            for info in upstream.infolist():
                if not info.is_dir():
                    yield 'runtime/'+info.filename,upstream.read(info)

def check_private(name,buf):
    if name.lower().endswith('.filter'):
        install.check(name=='Compass High Endgame Local.filter' and
                      buf.startswith(b'# Compass High Endgame Local |') and
                      b'[[Config' not in buf and b'### Filter Configuration' not in buf,
                      'Unexpected filter or editor metadata')
    data=buf.lower().replace(b'/',b'\\')
    for token in [b':\\users\\',b'<pathofbuilding2>',b'poesessid=',b'bearer ',b'-----begin private key',b'github_pat_']:
        if token in data or token.decode().encode('utf-16le') in data:
            raise ValueError('Check possible user content in '+name)

def archive_for(output,files,full):
    pending=output.with_suffix('.zip.new')
    manifest={}
    names=set()
    with ZipFile(pending,'w',compression=ZIP_DEFLATED) as archive:
        def add(name,data):
            path=PurePosixPath(name)
            install.check(not path.is_absolute() and '..' not in path.parts and '\\' not in name
                        and ':' not in name and name.casefold() not in names,'Unexpected member '+name)
            names.add(name.casefold())
            info=ZipInfo(FOLDER+'/'+name,date_time=(2026,12,29,0,0,0))
            info.compress_type=ZIP_DEFLATED
            info.external_attr=0o100644<<16
            archive.writestr(info,data,compresslevel=5)
            manifest[name]=install.sha(data)
        for name,buf in files:
            check_private(name,buf)
            add(name,buf)
        if full:
            for name,buf in runtime():add(name,buf)
        add('files.json',json.dumps(manifest,sort_keys=True,indent=1).encode())
    with ZipFile(pending) as archive:
        for name,digest in manifest.items():
            install.check(install.sha(archive.read(FOLDER+'/'+name))==digest,'Failed reading '+name)
    pending.replace(output)
    print('Verified',len(manifest),'files in',output.name,output.stat().st_size,'bytes')

def build():
    install.version_tuple(VERSION)
    OUTPUT.parent.mkdir(parents=True,exist_ok=True)
    files=list(sources())
    fingerprint=install.sha(''.join(sorted(RUNTIME.values())).encode('ascii'))
    install.check(dict(files)['runtime-id.txt'].decode('ascii').strip()==fingerprint,'Update the runtime ID before release')
    archive_for(OUTPUT,files,True)
    archive_for(PATCH,files,False)
    with ZipFile(OUTPUT) as full, ZipFile(PATCH) as patch:
        for name in patch.namelist():
            if name!=FOLDER+'/files.json':
                install.check(full.read(name)==patch.read(name),'Mismatched package content')

if __name__=='__main__':
    if '--fetch' in sys.argv:fetch()
    build()
