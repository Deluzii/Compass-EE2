-- PoE 2 1.0. Display maximum unscaled rolls, never a promise of returns.
-- Reference pool: https://poe2db.tw/us/Tablet
-- Keep explicit mod slots separate from the number of tablets on a Waystone.
local tablets={}
local prefixes={
    effect="15% monster effectiveness",rare="35% inc. rare monsters",monster="20% monster rarity",
    rarity="12% item rarity",pack="7% pack size",magic="40% inc. magic monsters",xp="18% experience",
    chest="+3 rare chests",exile="+1 Rogue Exile",circle="+1 Summoning Circle",essence="+1 Essence",
}
local shared={
    map="+1 random map modifier",way="40% Waystone quantity",shrine="+1 Shrine",
    box="+1 Strongbox",uRare="+1 rare mod on uniques",spirits="100% inc. Azmeri Spirit chance",
}
local exclusive={
    Abyss={
        depth="20% inc. Depths chance",mods="30% inc. Abyssal mod chance",pit="2x pit reward chance",
        extra="40% chance for +4 Abysses",rares="+3 rares from Abysses",count="30% inc. Abyss monsters",
        bones="30% inc. Desecrated currency chance",gain="12% effectiveness per pit (cap 100%)",
    },
    Breach={
        spawn="+2 rares on stabilisation",power="20% rare Breach effectiveness",size="15% Breach pack size",
        gifts="60% Wombgift quantity",blood="60% Hiveblood quantity",vruun="50% inc. Vruun chance",
        level="30% chance of +1 Wombgift level",
    },
    Delirium={
        stack="30% larger Splinter stacks",boss="30% inc. unique boss chance",shards="26% inc. Mirror Shards",
        size="30% Delirium pack size",timer="5s fog pause per rare kill",slow="30% slower fog dissipation",
        mirrors="30% inc. Fracturing Mirrors",
    },
    Expedition={
        runic="40% chance to duplicate Runics",books="25% Logbook quantity from Runics",
        marker="25% inc. Runic markers",packs="35% inc. Expedition rares",
    },
    Irradiated={},
    Overseer={
        quantity="20% boss item quantity",quality="60% boss item rarity",sustain="30% boss Waystone quantity",
        boxes="+2 Strongboxes",essences="+2 Essences",shrines="+2 Shrines",azmeri="+2 Azmeri Spirits",
    },
    Ritual={
        rolls="+3 Favour rerolls",omens="70% inc. Omen chance",cost="30% lower reroll cost",
        tribute="30% inc. Tribute",defer="30% lower deferral cost",
    },
    Temple={
        unique="25% chance for a Beacon unique",crystal="10% extra Crystal chance",
        reward="60% inc. rare Beacon chest chance",packs="+1 pack around Beacons",
    },
}
local function roll(base,p1,s1,p2,s2,third)
    local mods=assert(exclusive[base],base)
    local function suffix(key) return (assert(mods[key] or shared[key],base.." / "..key)) end
    assert(p1~=p2 and s1~=s2 and (not third or third=="P"))
    return {base=base,p={assert(prefixes[p1]),assert(prefixes[p2])},
        s={suffix(s1),suffix(s2)},third=third or "S"}
end
local unique={base="Abyss",unique="Unforeseen Consequences",fixed="14-18 additional Abysses",uses=1}
local farms={}
local function farm(root,name,why,alternative,slots,limit)
    farms[root]=farms[root] or {}
    assert(not farms[root][name])
    farms[root][name]={why=why,alternative=alternative,slots=slots,limit=limit or 4}
end
local function core(name,why,alternative,...)
    farm(25703,name,why,alternative,{...})
end
local function irr(...) return roll("Irradiated",...) end
local function boss(...) return roll("Overseer",...) end
local function abyss(...) return roll("Abyss",...) end
local function breach(...) return roll("Breach",...) end
local function deli(...) return roll("Delirium",...) end
local function expedition(...) return roll("Expedition",...) end
local function ritual(...) return roll("Ritual",...) end
local function temple(...) return roll("Temple",...) end
local premium=irr("effect","map","rare","way","P")
local density=breach("rare","spawn","effect","power")
local rift=abyss("effect","depth","monster","mods")
local cash=abyss("effect","pit","monster","depth")
local supplies=irr("effect","way","monster","map","P")
local sprint=irr("rarity","shrine","magic","box","P")

core("Max farming / high investment",
    "Stack rare packs and effectiveness. Stabilise Breaches for the extra rares.",
    "If Breaches slow you down, replace them with Irradiated tablets with the same prefixes.",
    density,premium,density,premium)
core("Fast currency / light investment",
    "Use shrines and magic packs for quick clears. Keep the first two rolls cheap.",
    "Use 7% pack size if magic monster rolls are expensive. Skip costly extra map mods.",
    sprint,boss("magic","shrines","rarity","boxes"),sprint)
core("Earn Atlas points",
    "Keep Waystones coming while you complete marked areas. Tablets do not award Atlas points.",
    "Use spare tablets. Skip any extra map modifier that puts completion at risk.",
    irr("magic","way","pack","shrine","P"),boss("rarity","sustain","magic","quantity"),sprint)
core("Waystones and tablets",
    "Finish map bosses. For tablet drops, try Mountain maps with the tablet quantity mastery.",
    "For a Mountain tablet farm, use Irradiated in every slot with Waystone quantity.",
    supplies,boss("rare","sustain","rarity","quantity"),supplies)
core("Boss drops and Citadels",
    "Prioritise boss item quantity and rarity on maps that accept tablets.",
    "Swap boss rarity for 30% boss Waystone quantity if you are running low.",
    boss("rarity","quantity","effect","quality"),boss("effect","quantity","rarity","quality"))
core("Experience and pack size",
    "Add easy packs. Drop Delirium if the fog costs too much time or leads to deaths.",
    "Use 40% increased magic monsters in place of pack size.",
    irr("xp","shrine","pack","way","P"),breach("xp","size","pack","spawn","P"),
    deli("xp","size","pack","timer","P"))
core("Abyss / Exile cities",
    "Use the one-use unique and add a Rogue Exile on each other base. Not every Exile turns Lichborn.",
    "Budget option: replace the unique with a regular Abyss tablet with +1 Exile and Depths chance.",
    unique,irr("exile","map","rare","way","P"),boss("exile","quantity","monster","quality","P"),
    breach("exile","spawn","effect","power","P"))
core("Abyss / Cleansed maps",
    "Prioritise extra rares and monster rarity in Cleansed areas. Add circles for the Core route.",
    "Use 40% chance for four more Abysses or +3 Abyss rares instead of the pit roll.",
    abyss("rare","depth","monster","mods","P"),abyss("rare","rares","monster","pit","P"),
    abyss("circle","depth","rare","extra","P"))
core("Essences and crafting",
    "Use a guaranteed Essence prefix and Overseer suffixes for additional encounters.",
    "An extra Essence on any tablet is a good start. Only buy difficult rolls if you can clear fast.",
    boss("pack","essences","rarity","quantity"),irr("essence","shrine","pack","way","P"),
    boss("rarity","essences","magic","boxes"))
core("Strongboxes and chests",
    "Stack Strongboxes and rare chests. Add Azmeri Spirits to complement the chest route.",
    "A guaranteed Strongbox on any cheap base can replace a premium Overseer.",
    boss("chest","boxes","rarity","azmeri"),boss("chest","boxes","pack","shrines"),irr("chest","box","rarity","spirits"))

farm(63227,"Currency chests and Omens",
    "Use Ulaman outside fissures. Aim for more Depths per hour and open the currency coffers.",
    "Budget option: 12% item rarity plus Depths chance or double pit reward chance.",
    {rift,rift,cash,rift})
farm(63227,"Fast clears and density",
    "Favour extra Abysses and monsters without stacking per-pit difficulty.",
    "A guaranteed extra Abyss works if you prefer consistent maps.",
    {abyss("pack","extra","rare","count"),abyss("rare","rares","pack","extra"),abyss("pack","count","magic","pit")})
farm(63227,"Depths and boss rewards",
    "Target Depths on every tablet. Extra Abysses give you more opportunities to enter.",
    "Start with just Depths chance. Add 30% increased Abyssal modifier chance for tougher runs.",
    {abyss("monster","depth","effect","extra"),rift,abyss("rarity","depth","monster","gain")})
farm(63227,"Desecrated gear and supports",
    "Prioritise Desecrated currency and Abyssal modifiers, then add more rare monsters.",
    "Swap the extra rare monsters for a 40% chance of four additional Abysses.",
    {abyss("monster","bones","effect","mods"),abyss("rare","bones","monster","rares"),rift})

farm(25844,"Grand Expedition / high investment",
    "Run Irradiated tablets on the island. Add one random map modifier per tablet if safe.",
    "For easier runs, use item rarity and monster rarity. Skip effectiveness if it slows your clear.",
    {premium},3)
farm(25844,"Fast Water runs",
    "Rush excavated chests on Water islands. Keep these cheap and skip harder map modifiers.",
    "Prioritise the island's chest bonuses. You can run without tablets to save currency.",
    {irr("rarity","shrine","chest","way","P")},3)
farm(25844,"Logbook farming",
    "Use Expedition tablets in regular maps. Hit Runic markers and duplicate the monsters.",
    "Swap duplication for 25% increased Runic markers if it costs less.",
    {expedition("pack","books","rare","runic"),expedition("rare","runic","effect","books"),
      expedition("pack","books","monster","marker")})
farm(25844,"Experience",
    "In regular maps, focus on Runics per minute. Leave difficult remnants if they slow you down.",
    "On a Grand Expedition island, use Irradiated with experience and pack size instead.",
    {expedition("xp","runic","pack","marker"),expedition("xp","marker","magic","packs","P")})

farm(30679,"Liquid and Potent Emotions",
    "Aim for more bosses and fog packs. Keep the fog covering your route while you clear.",
    "If the fog outruns you, swap pack size for a five-second pause on rare kills.",
    {deli("monster","boss","effect","size"),deli("effect","boss","rare","shards"),deli("rare","size","monster","timer")})
farm(30679,"Simulacrum farming",
    "Buy Splinter stack size first. Add bosses and Mirror Shards on maps you can finish in fog.",
    "A 20% or higher Splinter roll is a good starting point. Aim for 30% on upgrades.",
    {deli("monster","stack","effect","boss"),deli("rare","stack","monster","shards"),deli("monster","stack","effect","boss")})
farm(30679,"Map coverage and uptime",
    "Extend the fog with rare kills. Add Mirror Shards and Fracturing Mirrors for coverage.",
    "Swap a timer pause for up to 12 extra seconds before fog dissipates.",
    {deli("rare","timer","pack","slow"),deli("pack","mirrors","magic","shards"),deli("rare","slow","monster","timer")})

farm(5477,"Currency and Genesis",
    "Prioritise rare monsters for drops, then Wombgifts for Genesis crafting.",
    "For Hiveblood farming, target 60% increased Hiveblood quantity on every Breach tablet.",
    {density,breach("monster","gifts","effect","level"),breach("pack","blood","rare","spawn")})
farm(5477,"Hive density",
    "Stack Breach pack size and Hiveblood quantity. Stabilise each Unstable Breach.",
    "For a pure Hiveblood farm, the quantity roll alone is enough to get started.",
    {breach("pack","blood","magic","size"),breach("pack","size","rare","blood"),breach("pack","blood","rare","spawn")})
farm(5477,"Vruun and Lineage Supports",
    "Look for Vruun in Unstable Breaches. Stack encounter chance before improving rare drops.",
    "Keep the Vruun roll. Use Breach pack size if the rare monster rolls are expensive.",
    {breach("rarity","vruun","effect","spawn"),breach("effect","vruun","monster","power")})

farm(18887,"Favour shopping",
    "Buy rerolls and Omen chance first. Bring cheaper rerolls if Tribute limits the pages you see.",
    "Two rerolls is a useful budget roll. Add lower deferral cost for expensive Favours.",
    {ritual("pack","rolls","magic","omens"),ritual("pack","omens","rare","cost"),ritual("pack","rolls","rare","tribute")})
farm(18887,"Audience with the King",
    "Prioritise Tribute earned and spend it on Favours. Add packs near the altars.",
    "Swap extra rerolls for lower reroll cost when you run out of Tribute.",
    {ritual("pack","tribute","magic","rolls"),ritual("pack","tribute","rare","cost")})
farm(18887,"Unique rewards",
    "See more Favour pages and reserve enough Tribute to defer expensive uniques.",
    "If deferrals are affordable, swap their cost reduction for more Tribute.",
    {ritual("pack","rolls","rare","cost"),ritual("pack","cost","magic","defer"),ritual("pack","rolls","rare","tribute")})

farm(14255,"Currency and chests",
    "Prioritise rare Vaal Beacon chests and more Crystals. These rolls affect the map's Beacons.",
    "For extra encounters, swap Crystal chance for a chance to spawn a Beacon unique.",
    {temple("rarity","reward","chest","crystal"),temple("chest","crystal","rarity","reward")})
farm(14255,"Room upgrades and stability",
    "Extra Crystals help you run more Temple layouts. The tablet does not upgrade rooms directly.",
    "Start with the extra Crystal roll. Treat extra Beacon packs as optional.",
    {temple("pack","crystal","magic","reward"),temple("rarity","crystal","pack","packs")})
farm(14255,"Atziri and uniques",
    "Pair the Beacon unique roll with the extra rare modifier on uniques for map drops.",
    "For faster Temple access, replace the extra rare modifier with Crystal chance.",
    {temple("effect","unique","rarity","uRare"),temple("rarity","unique","monster","uRare")})

-- A three-mod rare may prioritise either the second prefix or second suffix.
-- Only owned Core nodes count for automatic crafting, even in a different pool.
function tablets.forGoal(book,slots,budget)
    local s=book[book.index]
    local goal=s.pool.goals[s.goal]
    local farm=(farms[s.pool.root] or {})[goal.name]
    if not farm then return end
    local own=book[1].owned
    local craft=2+(own[58273] and 1 or 0)+(own[23554] and 1 or 0)
    local count=math.min(farm.limit,math.max(1,math.floor(slots or 3)))
    local mods=budget and math.max(2,math.min(4,math.floor(budget))) or craft
    local a={pool=s.pool.name,goal=goal.name,why=farm.why,alternative=farm.alternative,
        mods=mods,craft=craft,limit=farm.limit,rows={},bases={},needs={},tips={}}
    local counts={}
    for i=1,count do
        local r=farm.slots[(i-1)%#farm.slots+1]
        if not counts[r.base] then a.bases[#a.bases+1]=r.base;counts[r.base]=0 end
        counts[r.base]=counts[r.base]+1
        if r.unique then
            a.rows[i]={base=r.base,unique=r.unique,fixed=r.fixed,uses=r.uses}
        else
            a.rows[i]={base=r.base,p=r.p,s=r.s,pn=(mods==4 or mods==3 and r.third=="P") and 2 or 1,
                sn=(mods==4 or mods==3 and r.third=="S") and 2 or 1}
        end
    end
    for i,name in ipairs(a.bases) do a.bases[i]=counts[name].."x "..name end
    a.basket=table.concat(a.bases,"  +  ")
    local first=a.rows[1]
    a.summary=a.basket.."    /    "..(first.unique or (first.s[1].."    /    "..first.p[1]))
    if not own[58273] then a.needs[#a.needs+1]="Environment of the Exceptional" end
    if not own[23554] then a.needs[#a.needs+1]="Divine Power" end
    a.unlock=craft==4 and "Both rare tablet crafting passives marked owned." or
        ("Still to mark   /   "..table.concat(a.needs," and "))
    if counts.Irradiated and not own[23851] then a.tips[#a.tips+1]="Irradiated drops need Eons of Contamination." end
    if counts.Overseer and not own[1621] then a.tips[#a.tips+1]="Overseer drops need Eons of Domination." end
    if count==4 then
        a.slotNote=own[45829] and "City only. Confirm the extra slot choice on History of the Precursors (-25% tablet effect)." or
            "City preview. Unlock History of the Precursors and choose the extra slot (-25% tablet effect)."
    elseif first.unique then
        a.slotNote="For four City slots, choose the extra slot on History of the Precursors (-25% tablet effect)."
    elseif farm.limit==3 then
        a.slotNote="Grand Expedition islands use Irradiated tablets. No City slot."
    else
        a.slotNote="Use a Waystone with 3-5 modifiers for two slots or 6+ for three."
    end
    return a
end
function tablets.list(a)
    local lines={"Compass Atlas / "..a.pool.." / "..a.goal,
        a.basket.."   |   "..a.mods.." mods per regular tablet   |   Max rolls before bonuses"}
    for i,r in ipairs(a.rows) do
        lines[#lines+1]=""
        if r.unique then
            lines[#lines+1]=i..". "..r.unique.." ("..r.base.." Tablet, one use)"
            lines[#lines+1]="   "..r.fixed.." / fixed unique"
        else
            lines[#lines+1]=i..". "..r.base.." Tablet"
            lines[#lines+1]="   Prefix   "..table.concat(r.p,"  +  ",1,r.pn)
            lines[#lines+1]="   Suffix   "..table.concat(r.s,"  +  ",1,r.sn)
        end
    end
    lines[#lines+1]=""
    lines[#lines+1]=a.why
    lines[#lines+1]=a.alternative
    lines[#lines+1]=a.slotNote
    lines[#lines+1]="Owned Core passives support crafting "..a.craft.." mods. "..a.unlock
    for _,tip in ipairs(a.tips) do lines[#lines+1]=tip end
    return table.concat(lines,"\n")
end
return tablets

