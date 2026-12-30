"""Compass for EE2. Build the mod from the installed version and swap a verified archive atomically."""
import datetime
import hashlib
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import zipfile
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LOCAL = Path(os.environ['LOCALAPPDATA'])
HOME = LOCAL/'Compass-EE2'
APP = LOCAL/'Programs'/'Exiled Exchange 2'
LIVE = APP/'resources'/'app.asar'
VERSION = '1.33.2'
MARK = 'compass/install.json'
ASSETS = ['preload.cjs','main.cjs','advisor.js','loot.js','guide.js','ui.js','ui.css','guide.css','data.js',
          'passive.cjs','passive.js','passive.css','campaign.js','route.js','tree-view.cjs','sidebar.cjs',
          'tree-button.cjs','tree-button.html','tree-button-preload.cjs','filter.cjs','preferences.js','updates.cjs',
          'release-stream.cjs','high-endgame.cjs','uber-plus.cjs','uber-plus.json','Compass High Endgame Local.filter']
WORKER = ['bridge.py','guide.py','character.py','reward_eval.py','reward_eval.lua','path_eval.py','path_eval.lua',
          'passive.py','tree_fit.py','install.py','exchange.json']
ENGINE = ['engine.lua','host.lua','pob.py','vendor/_SimpleGraphic.def.lua','vendor/LICENSE.md',
          'native/AtlasPlan.lua','native/AtlasData.lua','native/CompassTablets.lua','native/Rotation.lua',
          'native/CompassGeneration.lua']
BLOCK = 4194304

def check(ok,why):
    if not ok:
        raise ValueError(why)

def sha(buf):
    return hashlib.sha256(buf).hexdigest()

def write(target,buf):
    target.parent.mkdir(exist_ok=True,parents=True)
    tmp=None
    try:
        with tempfile.NamedTemporaryFile(dir=target.parent,delete=False) as f:
            tmp=Path(f.name)
            f.write(buf)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp,target)
    finally:
        if tmp:
            tmp.unlink(missing_ok=True)

class Archive:
    def __init__(self,raw):
        self.raw=raw
        a,b,c,n=struct.unpack_from('<4I',raw)
        check(a==4 and b==c+4 and n<=c and b<len(raw),'Incompatible EE2 archive')
        self.offset=8+b
        self.root=json.loads(raw[16:16+n])
        self.files={}
        def walk(node,name=''):
            for k,v in node['files'].items():
                if 'files' in v:
                    walk(v,name+k+'/')
                else:
                    self.files[name+k]=v
        walk(self.root)
        pkg=json.loads(self.read('package.json'))
        check(pkg.get('name')=='exiled-exchange-2' and pkg.get('main')=='main.js','Unexpected app package')
        self.version=pkg['version']
        check(re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+(?:[-.][a-zA-Z0-9.]+)?',self.version),'Unknown EE2 release')
    def read(self,key):
        info=self.files[key]
        a=self.offset+int(info['offset'])
        buf=self.raw[a:a+info['size']]
        check(len(buf)==info['size'],'Incomplete '+key)
        if 'integrity' in info:
            check(info['integrity']['hash']==sha(buf),'Changed source file '+key)
        return buf
    def encode(self,changes):
        # Preserve native/unpacked modules and byte positions of every untouched asset.
        data=bytearray(self.raw[self.offset:])
        for k,buf in changes.items():
            node=self.root
            *parts,leaf=k.split('/')
            for part in parts:
                node=node['files'].setdefault(part,{'files':{}})
            node['files'][leaf]={'offset':str(len(data)),'size':len(buf),'integrity':{
                'algorithm':'SHA256','hash':sha(buf),'blockSize':BLOCK,
                'blocks':[sha(buf[i:i+BLOCK]) for i in range(0,len(buf),BLOCK)]}}
            data.extend(buf)
        info=json.dumps(self.root,separators=(',',':'),ensure_ascii=False).encode()
        pad=(-len(info))%4
        n=len(info)+pad
        return struct.pack('<4I',4,n+8,n+4,len(info))+info+b'\0'*pad+data

def sub1(s,pat,repl):
    s,n=re.subn(pat,repl,s)
    check(n==1,'Unsupported EE2 interface. Expected one match for '+pat[:65])
    return s

def catalog(archive, base):
    # Both Windows OCR and the renderer must use the same canonical names.
    # Keep the offline exchange snapshot even for entries without a recent trade.
    saved=json.loads((base/'exchange.json').read_text(encoding='utf-8'))
    gems=set(saved['GEM'])
    names=set(saved['ITEM'])
    for line in archive.read('data/en/items.ndjson').decode().splitlines():
        item=json.loads(line)
        name=item.get('name')
        if not name or item.get('namespace')!='ITEM' or name.startswith('[DNT]'):continue
        cat=item.get('craftable',{}).get('category')
        if cat in ('Currency','Omen','UncutSkillGem') or (item.get('tradeTag') and cat!='Map'):
            names.add(name)
    # A generic ground label doesn't identify its level or key reward.
    names.update(['Thaumaturgic Flux',"Zarokh's Reliquary Key"])
    all_names=names|gems
    check(len(all_names)>=724 and {'Omen of Light','Iron Rune',"Garukhan's Resolve"}<=all_names,'Incomplete exchange data')
    check(all(re.fullmatch(r"[\w .’'():-]{3,85}",n) for n in all_names),'Unknown characters in exchange data')
    return dict(ITEM=sorted(names-gems),GEM=sorted(gems))

def reader_names(data):
    return ('\n'.join(sorted(data['ITEM']+data['GEM']))+'\n').encode('utf-8')

def trade_stats(archive):
    """Build a local lookup using the installed EE2 item's category and roll convention."""
    bases={}
    for line in archive.read('data/en/items.ndjson').decode().splitlines():
        item=json.loads(line)
        category=item.get('craftable',{}).get('category')
        if category and item.get('namespace')=='ITEM':
            bases[item['name']]=category
    rolls={}
    for line in archive.read('data/en/stats.ndjson').decode().splitlines():
        entry=json.loads(line)
        resolve=entry.get('resolve',{})
        tests=resolve.get('test',[]) if resolve.get('strat') in ('select','only-type') else []
        for i,stat in enumerate(entry.get('stats',[entry])):
            trade=stat.get('trade',{})
            if trade.get('option') or trade.get('count'):continue
            for source,ids in (trade.get('ids') or {}).items():
                if source not in ('explicit','implicit','rune','enchant','fractured','desecrated','crafted','skill'):continue
                if len(ids)!=1 or not re.fullmatch(r'(?:[a-z]+\.stat_\d+|skill\.[\w.-]+)',ids[0]):continue
                kind=tests[i] if i<len(tests) else None
                if isinstance(kind,dict):
                    if source not in kind:continue
                    kind=kind[source]
                # Trade uses signed values for reductions. Some trade fields
                # also reverse the stat's underlying sign and comparison.
                better=stat.get('better',0)
                if stat.get('id')=='fire_damage_taken_when_enemy_ignited':
                    better=-1  # A smaller Fireflower self-hit is preferable.
                if trade.get('inverted'):better=-better
                for matcher in stat.get('matchers',[]):
                    text=' '.join(matcher['string'].lower().split()).replace('’',"'").replace('‘',"'")
                    if not re.search(r'[#0-9]',text):continue
                    if text.count('#')>1 and not (text.count('#')==2 and '# to #' in text):continue
                    if '#' not in text and 'value' in matcher:continue
                    key='|'.join((source,kind or '',text))
                    info={'id':ids[0],'bound':'min' if better>0 else 'max' if better<0 else 'exact'}
                    if bool(matcher.get('negate'))!=bool(trade.get('inverted')):info['negate']=True
                    # Omit ambiguous matches instead of selecting an arbitrary ID.
                    if key in rolls and rolls[key]!=info:rolls[key]=None
                    else:rolls[key]=info
    return {'bases':bases,'rolls':{k:v for k,v in rolls.items() if v}}

def guide_assets(base):
    """Bundle local PoB viewer art with the overlay, including the attribution map."""
    folder=base/'icons' if base==HOME or (base/'files.json').exists() else base.parent/'PoB2-MCP/viewer/icons'
    credits=folder/'credits.json'
    if not credits.is_file():
        return {}
    index=credits.read_bytes()
    images={'credits.json':index}
    for entry in json.loads(index).values():
        name=entry['file']
        if re.fullmatch(r'[a-zA-Z0-9_.-]+\.webp',name) and (folder/name).is_file():
            images[name]=(folder/name).read_bytes()
    return images

def patch(raw,base):
    a=Archive(raw)
    check(MARK not in a.files and 'compass' not in a.root['files'],'Already modified archive')
    html=a.read('index.html').decode()
    js=re.findall(r'src="/(assets/index-[\w-]+\.js)"',html)
    check(len(js)==1,'Renderer layout changed')
    key=js[0]
    source=a.read(key).decode()
    for token in ('name:"CheckedItem"','itemStats:', 'tradeService:', 'doSearch:', 'price-window','action:"stash-search"', 'MAIN->CLIENT::item-text'):
        check(token in source,'Missing native control '+token)
    host=re.findall(r'await ([\w$]+)\.init\(\),[\w$]+\(\(\)=>[\w$]+\(\)\.language',source)
    conf=re.findall(r'await [\w$]+\(([\w$]+)\(\)\.language\),await [\w$]+\.init\(\)',source)
    check(len(host)==len(conf)==1,'Host bridge changed')
    save=re.findall(r'function ([\w$]+)\([\w$]+\)\{[^{}]{0,320}\(\{name:"CLIENT->MAIN::save-config"',source)
    push=re.findall(r'function ([\w$]+)\(\)\{[\w$]+\.sendEvent\(\{name:"CLIENT->MAIN::update-host-config"',source)
    limits=re.findall(r'const ([\w$]+)=\{SEARCH:[^;]{1,190},EXCHANGE:[^;]{1,190},FETCH:',source)
    check(len(limits)==1,'EE2 rate limiter interface changed')
    # Borrow EE2's own lookup and refresh queue. Only mark a price book current
    # after the successful database swap, using the league that started the load.
    source=sub1(source,r',(\{xchgRate:[^{}]{1,150}?,findPriceByQuery:([\w$]+),autoCurrency:[\w$]+,queuePricesFetch:([\w$]+),cachedCurrencyByQuery:)',
        lambda m:',globalThis.CompassLoot?.bindPrices?.('+m[2]+','+m[3]+'),'+m[1])
    source=sub1(source,r'const ([\w$]+)=[\w$]+\.selected\.value;if\(!\(!\1\|\|!\1\.isPopular\|\|\1\.realm!=="pc-ggg"\).{0,1150}?/overviewData\.json.{0,210}?const [\w$]+=([\w$]+)\.rates,.{0,650}?=new Map,[\w$]+=Date\.now\(\)(?=\}catch)',
        lambda m:m[0]+',globalThis.CompassLoot?.received?.('+m[1]+'.id,'+m[2]+'.primary)')
    # Use EE2's built-in stash-search action for one manual, game-focused
    # shortcut. Rebuild on every native shortcut change, with no config write.
    source=sub1(source,r'return\{shortcuts:([\w$]+),restoreClipboard:',lambda m:
        'return{shortcuts:globalThis.CompassAdvisor?.breachShortcuts?.('+m[1]+')??'+m[1]+',restoreClipboard:')
    preferences=','+limits[0]+(','+save[0]+','+push[0] if len(save)==len(push)==1 else '')
    # EE2 captures the text when registering each key. Load local search settings
    # before the first shortcut list is sent on mount. PoB loads independently.
    source=sub1(source,r'([\w$]+)\.mount\("#app"\)',lambda m:
        'await globalThis.EE2Compass?.connect('+m[1]+','+host[0]+','+conf[0]+preferences+'),'+m[0])
    scripts='<link rel="stylesheet" href="/compass/ui.css">\n'
    scripts+='<link rel="stylesheet" href="/compass/guide.css">\n'
    scripts+='<link rel="stylesheet" href="/compass/passive.css">\n'
    for s in ['data.js','preferences.js','advisor.js','catalog.js','loot.js','route.js','guide.js','campaign.js','passive.js','ui.js']:
        scripts+='<script src="/compass/'+s+'"></script>\n'
    html=sub1(html,r'</head>',scripts+'</head>')
    main=a.read('main.js').decode()
    check('preload:' not in main and 'http://localhost:' in main,'Check current preload and host configuration first')
    main=sub1(main,r'webviewTag:!0,spellcheck:!1',lambda m:m[0]+',preload:require("path").join(__dirname,"compass","preload.cjs")')
    main=sub1(main,r'this\.window\.loadURL\(([\w$]+)\)',lambda m:
        'try{require("./compass/main.cjs").attach(this.window,'+m[1]+',this.poeWindow,()=>!this.isInteractable)}catch(e){console.error(e)}'+m[0])
    # Observe EE2's native manual shortcut dispatch, never issue a command from the watcher.
    main=sub1(main,r'(else if\(([\w$]+)\.action\.type==="paste-in-chat"\))([\w$]+\(\2\.action\.text,\2\.action\.send,this\.clipboard\));',
        lambda m:m[1]+'{'+m[3]+';if('+m[2]+'.action.send&&'+m[2]+'.action.text==="/reloaditemfilter")'+
        'try{require("./compass/main.cjs").reloadSent()}catch{}}')
    main=sub1(main,r'\.autoUpdater\.on\("update-downloaded",[\w$]+=>\{this\.info=',lambda m:
        m[0].split('this.info=')[0]+'try{require("./compass/main.cjs").arm()}catch(e){console.error(e)}this.info=')
    changes={'index.html':html.encode(),key:source.encode(),'main.js':main.encode(),
        'compass/catalog.js':('globalThis.CompassExchange='+json.dumps(catalog(a,base),ensure_ascii=True)+';\n').encode(),
        MARK:json.dumps(dict(version=VERSION,ee=a.version,original=sha(raw))).encode()}
    for name in ASSETS:
        changes['compass/'+name]=(base/name).read_bytes()
    art=guide_assets(base)
    for name,data in art.items():
        changes['compass/icons/'+name]=data
    icons={n:t["file"] for n,t in json.loads(art.get('credits.json',b'{}')).items() if t["file"] in art}
    changes['compass/catalog.js']+=('globalThis.CompassIcons='+json.dumps(icons)+';\n').encode()
    changes['compass/catalog.js']+=('globalThis.CompassTradeStats='+json.dumps(trade_stats(a))+';\n').encode()
    patched=a.encode(changes)
    test=Archive(patched)
    for k,v in changes.items():
        check(test.read(k)==v,'Verification failed '+k)
    return patched

def deploy():
    if ROOT==HOME:
        return
    python=Path(sys.executable)
    runtime_id=''
    if (ROOT/'files.json').is_file():
        # Only copy files shipped with this release. Keep the working runtime
        # independent of Downloads and of the Python version on the user's PATH.
        manifest=json.loads((ROOT/'files.json').read_bytes())
        for rel,digest in manifest.items():
            file=(ROOT/rel).resolve()
            check(not Path(rel).is_absolute() and '..' not in Path(rel).parts and
                  file.is_relative_to(ROOT) and file.is_file() and not (ROOT/rel).is_symlink()
                  and sha(file.read_bytes())==digest,'Missing or changed release file: '+rel)
        runtime_id=(ROOT/'runtime-id.txt').read_text(encoding='ascii').strip()
        check(re.fullmatch('[0-9a-f]{64}',runtime_id),'Unknown runtime')
        runtime=HOME/('runtime-'+runtime_id[:16])
        for rel in manifest:
            if rel.startswith('runtime/'):
                dest=runtime/Path(rel).relative_to('runtime')
                check(dest.resolve().is_relative_to(runtime),'Unexpected runtime location')
                if not dest.exists() or sha(dest.read_bytes())!=manifest[rel]:
                    dest.parent.mkdir(parents=True,exist_ok=True)
                    shutil.copyfile(ROOT/rel,dest)
                    check(sha(dest.read_bytes())==manifest[rel],'Runtime copy failed: '+rel)
        if 'runtime/python.exe' in manifest:
            python=runtime/'python.exe'
        else:
            old=json.loads((HOME/'runtime.json').read_bytes())
            check(old.get('runtime')==runtime_id,'The full installer is required for this update.')
            python=Path(old['python'])
        check(python.is_file(),'Missing embedded runtime')
        engine=ROOT/'engine'
        reader=ROOT/'LootReader.exe'
    else:
        reader=ROOT/'test-output'/'LootReader.exe'
        if not reader.exists() or not (reader.parent/'loot.txt').exists() or any(reader.stat().st_mtime_ns < (ROOT/k).stat().st_mtime_ns for k in ('LootReader.cs','compile_reader.py','exchange.json','install.py')):
            subprocess.run([sys.executable,'-B',str(ROOT/'compile_reader.py')],check=True)
        engine=ROOT/'engine' if (ROOT/'engine').is_dir() else ROOT.parent/'Optimizer'
        if (ROOT/'runtime-id.txt').is_file():
            runtime_id=(ROOT/'runtime-id.txt').read_text(encoding='ascii').strip()
    write(HOME/'LootReader.exe',reader.read_bytes())
    for name in ENGINE:
        write(HOME/'engine'/name,(engine/name).read_bytes())
    for name in [*ASSETS,*WORKER]:
        write(HOME/name,(ROOT/name).read_bytes())
    for name,data in guide_assets(ROOT).items():
        write(HOME/'icons'/name,data)
    write(HOME/'runtime.json',json.dumps({'python':str(python),'runtime':runtime_id}).encode())

def log(msg):
    HOME.mkdir(exist_ok=True)
    with (HOME/'restore.log').open('a',encoding='utf8') as out:
        out.write(datetime.datetime.now().isoformat(timespec='seconds')+' '+msg+'\n')

def running():
    cmd=[str(Path(os.environ['SystemRoot'])/'System32'/'tasklist.exe'),'/FI','IMAGENAME eq Exiled Exchange 2.exe','/FO','CSV','/NH']
    return b'exiled exchange 2.exe' in subprocess.check_output(cmd,creationflags=subprocess.CREATE_NO_WINDOW).lower()

def apply(target,store,assets,remove=False,before=None):
    raw=target.read_bytes()
    a=Archive(raw)
    backup=store/'backups'
    mod=MARK in a.files
    if mod:
        record=json.loads(a.read(MARK))
        tag=record['original']
        check(re.fullmatch('[0-9a-f]{64}',tag),'Invalid backup id')
        original=(backup/(tag+'.asar')).read_bytes()
        check(sha(original)==tag and Archive(original).version==a.version,'Backup version mismatch')
        installed=backup/(tag+'.installed')
        check(installed.is_file() and installed.read_text().strip()==sha(raw),'App was changed separately. Preserving those changes.')
    else:
        original=raw
        tag=sha(original)
        if remove:
            return 'Already stock'
    buf=original if remove else patch(original,assets)
    if raw==buf:
        if before:before()
        return 'Already installed '+a.version
    if not remove:
        bak=backup/(tag+'.asar')
        if not bak.exists():
            write(bak,original)
        check(sha(bak.read_bytes())==tag,'Unable to verify backup')
    if before:
        before()
    check(sha(target.read_bytes())==sha(raw),'Update in progress. Retry after EE2 finishes updating.')
    if not remove:
        write(store/'loot.txt',reader_names(catalog(a,assets)))
    write(target,buf)
    try:
        check(sha(target.read_bytes())==sha(buf),'Failed to verify installation')
        if not remove:
            write(backup/(tag+'.installed'),sha(buf).encode())
    except Exception:
        write(target,raw)
        raise
    return ('Restored original ' if remove else 'Installed Compass on EE2 ')+a.version

def closed():
    check(not running(),'Quit Exiled Exchange 2 from its tray icon first.')

def version_tuple(text):
    check(re.fullmatch(r'(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})',text),'Invalid version')
    return tuple(map(int,text.split('.')))

def unpack_release(data,work):
    import io
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries=archive.infolist()
        check(0<len(entries)<12000 and sum(e.file_size for e in entries)<512*1024*1024,'Invalid package size')
        seen=set()
        for entry in entries:
            name=entry.filename
            parts=name.split('/')
            check(len(parts)>1 and parts[0]=='Compass-EE2' and name.casefold() not in seen and
                  all(part and part not in ('.','..') and not part.endswith((' ','.')) and
                      not re.search(r'[\\:*?"<>|\x00-\x1f]',part) and not Path(part).is_reserved()
                      for part in parts),'Invalid archive member')
            seen.add(name.casefold())
            dest=work.joinpath(*parts[1:])
            check(dest.resolve().is_relative_to(work) and (entry.external_attr >> 28)!=10,'Unexpected archive path')
            dest.parent.mkdir(exist_ok=True,parents=True)
            with dest.open('xb') as stream:stream.write(archive.read(entry))
    manifest=json.loads((work/'files.json').read_bytes())
    included={p.relative_to(work).as_posix() for p in work.rglob('*') if p.is_file()}
    check(set(manifest)|{'files.json'}==included and 'install.py' in manifest,'Incomplete release')
    for rel,digest in manifest.items():
        check(sha((work/rel).read_bytes())==digest,'Damaged file in release')

def upgrade(version,digest,size):
    """Only the signed manifest verified in the EE2 main process provides these arguments."""
    check(ROOT==HOME and version_tuple(version)>version_tuple(VERSION),'Invalid upgrade')
    check(re.fullmatch('[0-9a-f]{64}',digest) and 0<size<=100*1024*1024,'Invalid package descriptor')
    for _ in range(80):
        if not running():break
        time.sleep(.25)
    closed()
    file=HOME/'updates'/'pending.zip'
    check(file.stat().st_size==size,'Package length changed')
    data=file.read_bytes()
    check(len(data)==size and sha(data)==digest,'Package changed after verification')
    previous=Archive(LIVE.read_bytes())
    check(MARK in previous.files,'Compass has been removed or EE2 updated')
    record=json.loads(previous.read(MARK))
    check(record['version']==VERSION and re.fullmatch('[0-9a-f]{64}',record['original']),'Installation changed')
    check(json.loads((HOME/'settings.json').read_bytes()).get('autoUpdates',True)
          if (HOME/'settings.json').is_file() else True,'Automatic updates disabled')
    with tempfile.TemporaryDirectory(prefix='Compass upgrade ') as folder:
        work=Path(folder).resolve()
        unpack_release(data,work)
        spec=importlib.util.spec_from_file_location('compass_new_install',work/'install.py')
        nxt=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(nxt)
        check(nxt.VERSION==version and nxt.HOME==HOME and nxt.LIVE==LIVE,'Release does not match this installation')
        restore_files={}
        def prepare():
            closed()
            check(sha(LIVE.read_bytes())==sha(previous.raw),'EE2 changed before update')
            # Never replace settings, build saves, or an existing runtime in place.
            parts=set(ASSETS+WORKER+nxt.ASSETS+nxt.WORKER+['LootReader.exe','loot.txt','runtime.json'])
            parts.update('engine/'+n for n in ENGINE+nxt.ENGINE)
            for rel in parts:
                path=HOME/rel
                check(path.resolve().is_relative_to(HOME) and not path.is_symlink(),'Unexpected helper location')
                restore_files[path]=path.read_bytes() if path.exists() else None
            nxt.deploy()
            closed()
        try:
            result=nxt.apply(LIVE,HOME,work,before=prepare)
        except Exception:
            for name,content in restore_files.items():
                if content is None:name.unlink(missing_ok=True)
                elif not name.exists() or name.read_bytes()!=content:write(name,content)
            raise
        log('Installed signed Compass '+version+' · '+result)
    if file.exists() and sha(file.read_bytes())==digest:
        file.unlink(missing_ok=True)
        (file.parent/'release.json').unlink(missing_ok=True)

def restore(old,target=LIVE,store=HOME,assets=HOME,seconds=360,alive=running):
    deadline=time.monotonic()+seconds
    prev=None
    while time.monotonic()<deadline:
        time.sleep(1)
        try:
            st=target.stat()
            stamp=(st.st_size,st.st_mtime_ns)
            if prev!=stamp:
                prev=stamp
                continue
            if st.st_size<1000000:
                continue
            with target.open('rb') as f:
                header=f.read(16)
                meta=json.loads(f.read(struct.unpack_from('<I',header,12)[0]))
            if 'compass' in meta['files']:
                continue
            a=Archive(target.read_bytes())
            if a.version==old:
                continue
            # NSIS sometimes relaunches EE2 before the final file copy settles.
            # Never swap code under a running instance. Finish at its next clean exit.
            if alive():
                if store==HOME:
                    log('Waiting for the first clean exit of EE2 '+a.version)
                while alive():
                    time.sleep(8)
                prev=None
                deadline=time.monotonic()+60
                continue
            def safe():
                check(not alive(),'EE2 just opened')
            return apply(target,store,assets,before=safe)
        except (OSError,struct.error,KeyError,json.JSONDecodeError):
            continue
    return 'No completed EE2 update detected'

def main():
    action=sys.argv[1] if len(sys.argv)>1 else 'install'
    if action=='upgrade':
        check(len(sys.argv)==5,'Missing update data')
        upgrade(sys.argv[2],sys.argv[3],int(sys.argv[4]))
        return
    if action=='stage':
        out=ROOT/'test-output'
        out.mkdir(exist_ok=True)
        file=out/'app.asar'
        check(not file.is_symlink(),'Unexpected test path')
        raw=LIVE.read_bytes()
        if MARK in Archive(raw).files:
            raw=(HOME/'backups'/(json.loads(Archive(raw).read(MARK))['original']+'.asar')).read_bytes()
        write(file,raw)
        print(apply(file,out,ROOT))
        return
    if action=='watch':
        check(ROOT==HOME and sys.argv[2].isdigit(),'Run the helper through EE2')
        log('Official EE2 update scheduled from '+sys.argv[3])
        log(restore(sys.argv[3]))
        return
    if action=='status':
        a=Archive(LIVE.read_bytes())
        print(a.version, a.read(MARK).decode() if MARK in a.files else 'Stock')
        return
    check(action in ('install','remove'),'Unknown operation')
    closed()
    check(LIVE.is_file(),'Install Exiled Exchange 2 for this Windows user first. Expected '+str(LIVE))
    # Validate the EE2 layout and backup before replacing any installed helper.
    def prepare():
        closed()
        if action=='install':deploy()
        closed()
    msg=apply(LIVE,HOME,ROOT,remove=action=='remove',before=prepare)
    log(msg)
    print(msg)

if __name__=='__main__':
    try:
        main()
    except Exception as exc:
        if len(sys.argv)>1 and sys.argv[1] in ('watch','upgrade'):
            log('Compass '+sys.argv[1]+' stopped. '+str(exc)[:260])
            sys.exit(1)
        else:
            raise
