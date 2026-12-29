-- Local Atlas planner. Each connected component has a separate point pool.
local data=LoadModule("Modules/Compass/AtlasData")
local planner={pools={},nodes={},logIds={}}
local pools,nodes=planner.pools,planner.nodes
for id,v in pairs(data) do
    nodes[id]={id=id,name=v[1],x=v[2],y=v[3],links=v[4],kind=v[5],hint=v[6],options=v[7],logId=v.logId}
    if v.logId then planner.logIds[v.logId]=id end
end
local function pool(name,root,cap,earn,defaults,gates)
    local p={name=name,root=root,cap=cap,earn=earn,defaults=defaults or {},gates=gates or {},
        ids={root},goals={},minX=0,maxX=0,minY=0,maxY=0}
    pools[#pools+1]=p
    nodes[root].pool=p
    for _,id in ipairs(p.ids) do
        local n=nodes[id]
        p.minX=math.min(p.minX,n.x)
        p.maxX=math.max(p.maxX,n.x)
        p.minY=math.min(p.minY,n.y)
        p.maxY=math.max(p.maxY,n.y)
        for _,j in ipairs(n.links) do
            if not nodes[j].pool then
                nodes[j].pool=p
                p.ids[#p.ids+1]=j
            end
        end
    end
    for k,g in ipairs(p.gates) do
        for _,id in ipairs(g[2]) do nodes[id].gate=k end
    end
    return p
end
local function goal(p,name,why,order,options)
    local g={name=name,why=why,order=order,options=options or {},rank={}}
    for k,id in ipairs(order) do g.rank[id]=k end
    p.goals[#p.goals+1]=g
end
local core=pool("Core Atlas",25703,75,"Earn points in the Fortress and on your own Ancient modifier maps.",{
    [8652]=4,[1242]=2,[39487]=1,[63810]=3,[26988]=6,[54341]=2,[35678]=1,
    [16758]=1,[64838]=3,[52474]=2,[36527]=2,[32649]=1,[14472]=1,[45795]=2,
    [64253]=3,[55675]=2,[35272]=1,[62587]=2,[717]=1,[39795]=3,[2427]=1,[5401]=3,
    [49430]=3,[54111]=3,[45829]=3,[64675]=1,[54245]=1,[30270]=2,[26531]=1,[45387]=3,
},{
    {"Patriarch Halls",{29194}},
    {"Matriarch Halls",{56668}},
    {"Arbiter of Divinity",{23554}},
})
goal(core,"Max farming / high investment",
    "Stack rares, tablet modifiers and monster effectiveness. Switch to fast clears if tougher packs slow you down.",
    {46509,53605,21512,64838,16758,58273,29194,23554,56668,59620,54111,23851,52474,1621,39067,45829,5401,52081,2427,49430},
    {[16758]=2,[64838]=1,[45829]=1,[30270]=1,[55675]=5,[35272]=2,[717]=3})
goal(core,"Fast currency / light investment",
    "Use shrines and large magic packs to clear quickly. Take Water chest currency without relying on expensive tablets.",
    {43159,56321,23851,52474,16895,2427,46509,16758,64838,58273,41094,55675,36527,52081,56668,23554,49430,717},
    {[64838]=4,[16758]=3,[64675]=2,[54111]=1})
goal(core,"Earn Atlas points",
    "Prioritise Precursor Influence and Spires to spread Ancient modifiers. Run the marked maps as area owner.",
    {33009,33910,58273,46509,23851,1621,59620,21512,52474,64838,16758,39795,23554,56668,29194},
    {[39795]=1,[64838]=4,[16758]=1})
goal(core,"Waystones and tablets",
    "Stack boss Waystone quantity, improve tablet drops, then unlock rare tablets. Finish the boss in each map.",
    {1621,46509,23851,58273,59620,21512,39795,23554,56668,25768,1963,29194,33009,33910},
    {[39795]=1,[55675]=4,[32649]=3,[64838]=4})
goal(core,"Boss drops and Citadels",
    "Increase boss loot and powerful boss encounters. Mark your Halls and Arbiter unlocks before planning late points.",
    {1621,26077,47355,54341,14472,36527,32649,58273,56668,29194,23554,45829,28472,13897,53343,20254},
    {[54341]=1,[32649]=2,[55675]=6,[45829]=2,[14472]=2,[35272]=2})
goal(core,"Experience and pack size",
    "Scale monster count, shrine experience and magic pack size first. Leave stronger rares until later.",
    {43159,56321,35678,23851,52474,16895,16758,62781,41094,52081,39067,49430,55675,36527,46509,20023},
    {[35678]=2,[16758]=1,[52474]=2,[64838]=4,[64675]=2,[54111]=1})
goal(core,"Abyss / Exile cities",
    "Combine paired Exiles, Forest bonuses and city rares. Use the Abyss pool separately for Ulaman and Omens.",
    {1963,14747,16758,25768,32649,55675,5401,45829,16378,64675,39067,64838,29194,23554,56668,58273,46509,59620,20023},
    {[16758]=3,[32649]=3,[55675]=4,[45829]=1,[62587]=1,[64838]=3})
goal(core,"Abyss / Cleansed maps",
    "Bring Summoning Circles and extra packs to Cleansed maps for Fracturing Orb chances. Pair with the Abyss pool.",
    {26077,47355,64838,52081,35272,55675,32649,16758,46509,59620,58273,2427,56668,23554,29194,52474},
    {[35272]=2,[55675]=6,[32649]=2,[16758]=2,[64838]=3})
goal(core,"Essences and crafting",
    "Prioritise Essence spawns, larger packs and corruption. Desert and Vaal cities add more opportunities.",
    {10745,53033,63810,53605,35292,26988,55675,32649,17073,45387,62587,46509,21512,64838,53343},
    {[55675]=5,[32649]=1,[62587]=2,[45387]=3,[30270]=1})
goal(core,"Strongboxes and chests",
    "Improve strongboxes first, then Mountain chest quantity and Water currency. Add spirits for repeat openings.",
    {9153,58856,17096,40290,36527,55675,2427,50672,62587,39795,47897,46509,58273,56668,23554},
    {[55675]=1,[36527]=1,[62587]=3,[64675]=2,[30270]=2,[16758]=3})

local abyss=pool("Abyss",63227,35,"Run maps near the Well of Souls and defeat the Abyss pinnacle boss.",
    {[965]=3,[25524]=2,[35469]=2},{
    {"Northern Abyssal Wounds",{4357,43912,43434,26306,59874}},
    {"Southern Abyssal Wounds",{28712,25339}},
})
goal(abyss,"Currency chests and Omens",
    "Pick Ulaman with Strange Aversions for currency chests. Target Omens next, then add pits and more monsters.",
    {965,25524,6847,53609,4357,43912,3570,35469,46056,43434,26306,28712,25339,59874,41515,64878})
goal(abyss,"Fast clears and density",
    "Add pits and packs before investing in Depths. Take the extra Abyss chance to avoid scaling pit toughness.",
    {6847,35469,46056,53609,26306,965,25524,28712,25339,43434,4357,41515,64878,3570},{[35469]=3})
goal(abyss,"Depths and boss rewards",
    "Use level 78+ areas for Abyssal Ire. Carry Waystone modifiers into Depths only when you can handle them.",
    {64878,3570,41515,25524,43912,965,6847,53609,35469,46056,43434,59874},{[25524]=1})
goal(abyss,"Desecrated gear and supports",
    "Target Ancient Desecrated Currency, Lineage Supports and tier 5 rare drops. Open the northern branch when available.",
    {41515,25524,43434,59874,43912,26306,46056,6847,53609,4357,3570,64878},{[965]=2,[25524]=3})

local exp=pool("Expedition",25844,24,"Defeat Expedition bosses to earn points for this tree.",
    {[42673]=1,[379]=6,[12090]=1,[51877]=3,[182]=2,[52933]=1})
goal(exp,"Grand Expedition / high investment",
    "Scale Desert runs with Grand Expedition levels, extra Runic modifiers and Remnant bonuses. Check immunities first.",
    {11295,42673,379,12090,2098,51877,182,52933,11918,33248,41292,16035})
goal(exp,"Fast Water runs",
    "Avoid carrying Runic modifiers. Use Water, quicker explosive chains and Power Runes to shorten runs.",
    {11295,42673,379,182,52933,12090,2098,51877,11918,33248,41292,16035},
    {[42673]=2,[379]=1,[182]=1,[51877]=1,[52933]=2})
goal(exp,"Logbook farming",
    "Prioritise Runic monster Logbook drops, then extra encounters and additional Runic modifiers.",
    {11918,12090,42673,11295,52933,51877,2098,182,379,16035,33248,41292},{[12090]=2})
goal(exp,"Experience",
    "Build experience per Runic modifier. Add more encounters and use extra missing life to maintain kill speed.",
    {51877,42673,11295,12090,182,52933,2098,379,11918,16035,41292,33248},{[51877]=2,[12090]=2})


local deli=pool("Delirium",30679,31,"Map near the Withered Willow and defeat the Delirium pinnacle boss.",{[21420]=2})
goal(deli,"Liquid and Potent Emotions",
    "Get more Emotions per kill, then add unique monsters in fog and keep the fog active for longer.",
    {25235,55251,2311,25571,41958,58666,35968,55418,41113,21420,62042,47144})
goal(deli,"Simulacrum farming",
    "Use level 75+ maps for Splinters. Spread fog around Simulacrums and push it to 100% for another chance.",
    {43672,39508,11083,21420,55251,35968,62042,55418,41113,25235,2311,41958},{[21420]=1})
goal(deli,"Map coverage and uptime",
    "Extend fog duration and spread it to more maps. Add Grand Mirrors and Shards as you earn points.",
    {55251,21420,39508,35968,41958,58666,47144,25235,2311,41113,43672})
local breach=pool("Breach",5477,32,"Map near the Monastery of the Keepers and defeat Xesht.",
    {[4871]=1,[57514]=1,[63846]=2,[24620]=2})
goal(breach,"Currency and Genesis",
    "Invest in the Currency Womb and Genesis passives, then improve Wombgift levels and rare monster rewards.",
    {21252,29245,53394,4871,57514,63540,7110,36793,53248,48183,63809,24869})
goal(breach,"Hive density",
    "Add waves, spread Hives and increase pack size. Ailith brings more monsters and skills to each encounter.",
    {63540,7110,24869,24620,57514,63809,53394,36793,21252,29245,48183},{[57514]=3})
goal(breach,"Vruun and Lineage Supports",
    "Find Vruun more often, improve Lineage Support chances and unlock the Grasping Orchid.",
    {48183,16962,52868,63809,57514,63846,53394,21252,29245,53248,36793})
local ritual=pool("Ritual",18887,36,"Map near Caer Tarth and defeat the Ritual pinnacle boss.",
    {[39561]=1,[20223]=1})
goal(ritual,"Favour shopping",
    "See more offers, reroll cheaply and reduce the cost of deferring valuable Favours.",
    {62548,15208,50899,62860,20223,57558,27588,33554,58867,39561,64959,17452})
goal(ritual,"Audience with the King",
    "Turn spent Tribute into Audience progress. Build Tribute with extra packs and spirit-influenced monsters.",
    {50796,64959,17452,57558,33554,41045,27588,26375,62548,15208,50899,20223})
goal(ritual,"Unique rewards",
    "Extend the Rite of the Nameless and unlock rare unique offers. Stronger altar skills buy more choices.",
    {62996,58461,60870,58867,39561,62548,62860,20223,50899,15208},{[20223]=2})
local temple=pool("Atziri's Temple",14255,36,"Run maps near the Vaal Ruins and defeat Atziri.",{[6151]=3})
goal(temple,"Currency and chests",
    "Improve Restricted Room rewards and duplicate Temple currency. Add Medallions to sustain the layout.",
    {40651,13222,50623,6151,56804,48293,9471,1126,14731,62606,2270,32210})
goal(temple,"Room upgrades and stability",
    "Unlock tier 4 rooms, protect Restricted Rooms and improve room modifiers on connected layouts.",
    {9471,48293,56804,50623,1126,14731,62606,2270,32210,40651,13222},{[6151]=2})
goal(temple,"Atziri and uniques",
    "Raise the Temple area level, target extra Atziri uniques and add unique monsters to Beacon encounters.",
    {63159,6151,20973,20160,20479,1126,18154,16211,14731,40651,13222},{[6151]=4})

function planner.new(p)
    return {pool=p,total=math.min(20,p.cap),goal=1,owned={},blocked={},open={}}
end
function planner.choice(s,id)
    local n=nodes[id]
    if n.options then
        local g=s.pool.goals[s.goal]
        return n.options[g.options[id] or s.pool.defaults[id] or 1]
    end
end
function planner.lock(s,id)
    local k=nodes[id].gate
    if k and not s.open[k] then return s.pool.gates[k][1] end
end
function planner.spent(s)
    local n=0
    for id in pairs(s.owned) do
        if nodes[id].kind~="free" then n=n+1 end
    end
    return n
end
-- Search backwards from a target. All placed nodes are valid endpoints.
-- Unlocked zero-cost unique map rewards are leaves and never serve as shortcuts.
local function path(s,target,placed)
    if placed[target] then return {} end
    if s.blocked[target] or planner.lock(s,target) then return nil end
    local rank=s.pool.goals[s.goal].rank
    local parent,queue={[target]=0},{target}
    for _,id in ipairs(queue) do
        local nextIds={}
        for _,j in ipairs(nodes[id].links) do
            if placed[j] then
                local out={}
                while id~=0 do
                    out[#out+1]=id
                    id=parent[id]
                end
                return out
            end
            if not parent[j] and not s.blocked[j] and not planner.lock(s,j) and nodes[j].kind~="free" then
                parent[j]=id
                nextIds[#nextIds+1]=j
            end
        end
        table.sort(nextIds,function(a,b) return (rank[a] or 100+a)<(rank[b] or 100+b) end)
        for _,j in ipairs(nextIds) do queue[#queue+1]=j end
    end
end
function planner.path(s,id)
    local placed={[s.pool.root]=true}
    for j in pairs(s.owned) do placed[j]=true end
    return path(s,id,placed)
end
-- Preserve existing allocations. A correction may not detach another marked point.
function planner.valid(s)
    local p=s.pool
    if planner.spent(s)>s.total then return false end
    local seen={[p.root]=true}
    local q={p.root}
    for _,i in ipairs(q) do
        for _,id in ipairs(nodes[i].links) do
            if not seen[id] and s.owned[id] and not s.blocked[id] and not planner.lock(s,id) then
                q[#q+1]=id
                seen[id]=true
            end
        end
    end
    for id in pairs(s.owned) do if not seen[id] then return false end end
    return true
end
function planner.mark(s,id)
    if not nodes[id] or nodes[id].pool~=s.pool or id==s.pool.root then return false,"Choose a passive." end
    if s.owned[id] then
        s.owned[id]=nil
        if not planner.valid(s) then
            s.owned[id]=true
            return false,"Unmark the outer points first to keep your path connected."
        end
    else
        local steps=planner.path(s,id)
        if not steps then return false,"That path is locked or excluded." end
        local cost=#steps-(nodes[id].kind=="free" and 1 or 0)
        if planner.spent(s)+cost>s.total then return false,"Set total points high enough to include this path." end
        for _,j in ipairs(steps) do s.owned[j]=true end
        if s.target and s.owned[s.target] then s.target=nil end
    end
    return true
end
function planner.route(s)
    local p=s.pool
    local goal=p.goals[s.goal]
    local r={steps={},index={},toward={},spent=planner.spent(s),reachable={}}
    local seen,queue={[p.root]=true},{p.root}
    for _,j in ipairs(queue) do
        for _,k in ipairs(nodes[j].links) do
            if not seen[k] and not s.blocked[k] and not planner.lock(s,k) then
                seen[k]=true
                queue[#queue+1]=k
            end
        end
    end
    r.reachable=seen
    local placed={[p.root]=true}
    for id in pairs(s.owned) do placed[id]=true end
    local function take(id)
        if not id or placed[id] or not seen[id] or nodes[id].kind=="free" then return end
        local steps=path(s,id,placed)
        if not steps then return end
        for _,j in ipairs(steps) do
            r.steps[#r.steps+1]=j
            r.index[j]=#r.steps
            r.toward[j]=id
            placed[j]=true
        end
    end
    -- Compute the whole route once. A bigger point budget always extends its prefix.
    take(s.target)
    for _,id in ipairs(goal.order) do take(id) end
    for _,id in ipairs(p.goals[1].order) do take(id) end
    for _,id in ipairs(p.ids) do if nodes[id].kind~="travel" then take(id) end end
    for _,id in ipairs(p.ids) do take(id) end
    r.count=math.min(#r.steps,s.total-r.spent)
    r.unused=s.total-r.spent-r.count
    r.nextId=r.steps[r.count+1]
    return r
end

-- Save only planner fields. Never execute clipboard or settings content.
local prefix="CompassAtlas1"
function planner.fresh()
    local book={index=1}
    for k,p in ipairs(pools) do book[k]=planner.new(p) end
    return book
end
function planner.encode(book)
    local parts={prefix.."/"..book.index}
    for k,p in ipairs(pools) do
        local s=book[k]
        local flags={}
        for _,id in ipairs(p.ids) do
            flags[#flags+1]=s.owned[id] and 1 or s.blocked[id] and 2 or 0
        end
        for i in ipairs(p.gates) do flags[#flags+1]=s.open[i] and 1 or 0 end
        parts[#parts+1]=table.concat({s.goal,s.total,s.target or 0,table.concat(flags)},",")
    end
    return table.concat(parts,"/")
end
function planner.decode(txt)
    if type(txt)~="string" or #txt>16384 then return end
    local body=txt:match("("..prefix.."/[%d/,]+)%s*$")
    if not body or #body>600 then return end
    local idx=tonumber(body:match("^"..prefix.."/(%d)/"))
    if not pools[idx] then return end
    local book=planner.fresh()
    book.index=idx
    local k=0
    for goalNum,total,pin,flags in body:gmatch("/(%d+),(%d+),(%d+),([012]+)") do
        k=k+1
        local s,p=book[k],pools[k]
        if not s or #flags~=#p.ids+#p.gates then return end
        s.goal,s.total,pin=tonumber(goalNum),tonumber(total),tonumber(pin)
        if not p.goals[s.goal] or s.total>p.cap then return end
        for i,id in ipairs(p.ids) do
            local v=flags:sub(i,i)
            if v~="0" and id==p.root then return end
            if v=="1" then s.owned[id]=true elseif v=="2" then s.blocked[id]=true end
        end
        for i in ipairs(p.gates) do
            s.open[i]=flags:sub(#p.ids+i,#p.ids+i)=="1" or nil
        end
        if not planner.valid(s) then return end
        if pin~=0 then
            local n=nodes[pin]
            if not n or n.pool~=p or n.kind=="start" or n.kind=="free" or s.owned[pin] or not planner.path(s,pin) then return end
            s.target=pin
        end
    end
    if k==#pools and planner.encode(book)==body then return book end
end
function planner.share(book,shoppingList)
    local s=book[book.index]
    local p=s.pool
    local r=planner.route(s)
    local g=p.goals[s.goal]
    local lines={"PoE 2 Atlas / "..p.name.." / "..g.name,
        r.spent.." owned + "..r.count.." planned / "..s.total.." earned",g.why}
    for i=1,r.count do
        local id=r.steps[i]
        local value=planner.choice(s,id)
        local target=r.toward[id]
        local extra=value and " -> "..value or id~=target and " (toward "..nodes[target].name..")" or ""
        lines[#lines+1]=i..". "..nodes[id].name..extra
    end
    if r.nextId then lines[#lines+1]="Next point: "..nodes[r.nextId].name end
    if shoppingList then lines[#lines+1]="\n"..shoppingList.."\n" end
    lines[#lines+1]="Paste in Compass Atlas to load all seven pools:"
    lines[#lines+1]=planner.encode(book)
    return table.concat(lines,"\n")
end
return planner
