"""Build the narrowly scoped local Windows OCR reader. Standard .NET / Windows SDK only."""
import subprocess, os, json, sys
from pathlib import Path
import install
root=Path(__file__).resolve().parent
dest=root/'test-output'
dest.mkdir(exist_ok=True)
windir=Path(os.environ["WINDIR"])
fx=windir/'Microsoft.NET/Framework64/v4.0.30319'
pf=Path(os.environ['ProgramFiles(x86)'])
facade=pf/'Reference Assemblies/Microsoft/Framework/.NETFramework/v4.8/Facades/System.Runtime.dll'
winmd=sorted((pf/'Windows Kits/10/UnionMetadata').glob('10.*/Windows.winmd'))[-1]
refs=['System.Drawing.dll','System.Web.Extensions.dll',fx/'System.Runtime.WindowsRuntime.dll',facade,winmd]
subprocess.run([str(fx/'csc.exe'),'/nologo','/optimize+','/target:exe','/codepage:65001','/platform:x64',
               '/out:'+str(dest/'LootReader.exe'),*['/r:'+str(p) for p in refs],str(root/'LootReader.cs')],check=True)
if '--package' in sys.argv:
    print('Built the x64 Windows label reader. The installed EE2 supplies the item catalog.')
    sys.exit(0)
a=install.Archive(install.LIVE.read_bytes())
catalog=install.catalog(a,root)
names=catalog['ITEM']+catalog['GEM']
install.write(dest/'loot.txt',install.reader_names(catalog))
print(len(names),'exchange and currency labels including',len(catalog['GEM']),'lineage gems')
test=json.loads(subprocess.check_output([str(dest/'LootReader.exe'),'--test'],encoding='utf-8'))
assert test['catalog']==len(names) and test['failed']==[],test['failed'][:5]
assert test['omens']>=45 and not test['missed'],test['missed'][:6]
print('Windows OCR matched',test['omens'],'Omen names in each of four filter color combinations.')
assert test['corrections']=={'Omen of Light':1,'Omen of Whittling':2,'Omen of Dextral Erasure':1,
    'Omen of Chance':1,'Uncut Skill Gem (Level 19)':3,'Thaumaturgic Flux (Level 12)':1,
    "Mórrigan's Insight":1,"Oisín's Oath":1,"Zarokh's Reliquary Key: Temporalis":1},test['corrections']
assert test['filter']==dict.fromkeys(['Omen of Light','Omen of Whittling','Omen of Amelioration','Omen of the Hunt',
    'Omen of the Liege','Iron Rune',"Garukhan's Resolve",'Uncut Skill Gem (Level 19)'],1),test['filter']
print('Matched every catalog entry bare and in prefix/suffix stacks. Passed colored Omen, rune and gem OCR examples.')
assert test['labels']=={'Divine Orb':2,'Exalted Orb':2,'Chaos Orb':1},test
assert test['variants']=={'Divine Orb':5,'Chaos Orb':2,'Exalted Orb':1,'Greater Exalted Orb':1,'Omen of Light':1},test
assert {sample['title'] for sample in test['hovers']}=={'Exalted Orb','Vaal Orb'},test
for sample in test['hovers']:
    assert sample['ignored']==[sample['title']],sample
    assert sample['labels']=={sample['title']:3,'Divine Orb':1},sample
assert test['guarded']=={'Exalted Orb':2,'Vaal Orb':1} and test['away']=={'Exalted Orb':3,'Vaal Orb':1},test
assert test['hidden']=={} and test['expired']=={'Vaal Orb':1},test
print('Windows OCR passed ordinary labels, stacks, both strongbox hovers, tooltip context and cursor movement.')
