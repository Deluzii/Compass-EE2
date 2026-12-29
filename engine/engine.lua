-- Each native scan owns an isolated PoB comparison build. In the standalone
-- worker the globals come from host.lua and the caller exchanges JSON.
local context = ...
local b = context and context.build or _G.b
local app = context and context.app or _G.app
local recalc = context and context.recalc or _G.recalc
local function array() return setmetatable({}, { __jsontype = "array" }) end
local function number(n)
    if type(n) == "number" and n == n and math.abs(n) < 1e100 then return n end
    return 0
end
local function clean(s)
    return StripEscapes(tostring(s or "")):gsub("%[[^%[%]|]+|([^%]]+)%]", "%1"):gsub("[%[%]]", "")
end
local function mainGroup()
    return b.skillsTab.socketGroupList[b.mainSocketGroup]
end
local function gemLabel(g)
    return g.nameSpec ~= "" and g.nameSpec or (g.grantedEffect and g.grantedEffect.name) or "Granted skill"
end
local function isSupport(g)
    return g.gemData and g.gemData.grantedEffect.support or g.support or false
end
local function label(g)
    if not g then return "No skill" end
    return clean(g.displayLabel or g.label or (g.gemList[1] and gemLabel(g.gemList[1])) or "Skill")
end
local function selectedName()
    local g = mainGroup()
    local skill = g and (g.displaySkillList or {})[g.mainActiveSkill or 1]
    return skill and skill.activeEffect.grantedEffect.id or label(g)
end
local function metrics(out, full)
    local off = out.Minion or out
    -- Follow the PoB gem selector for minions. Full DPS is only for PoB groups marked for inclusion.
    return {
        dps=number(full and out.FullDPS or (context and context.igniteOnly and (off.IgniteDPS or 0)) or off.CombinedDPS), ehp=number(out.TotalEHP),
        life=number(out.Life), es=number(out.EnergyShield), mana=number(out.ManaUnreserved),
        spirit=number(out.SpiritUnreserved), cost=number(out.ManaCost), armour=number(out.Armour),
        evade=number(out.Evasion), hit=number(off.HitChance), crit=number(off.CritChance),
        fire=number(out.FireResist), cold=number(out.ColdResist), lightning=number(out.LightningResist),
        chaos=number(out.ChaosResist), phys=number(out.PhysicalMaximumHitTaken),
        str=number(out.Str), int=number(out.Int), dex=number(out.Dex),
        needStr=number(out.ReqStr), needDex=number(out.ReqDex), needInt=number(out.ReqInt),
        move=number(out.MovementSpeedMod)*100-100, average=number(off.AverageDamage),
        powerMax=number(out.PowerChargesMax),frenzyMax=number(out.FrenzyChargesMax),
        enduranceMax=number(out.EnduranceChargesMax),charmLimit=number(out.CharmLimit)
    }
end
local function slots()
    local list = {}
    for _,slot in ipairs(b.itemsTab.orderedSlots) do
        local key = slot.slotName
        if not slot.nodeId and not slot.inactive and slot:IsShown() and
            not key:match("Jewel") and not key:match("Flask") and not key:match("Charm") and
            not key:match("^Arm ") and not key:match("^Leg ") then
            list[#list+1] = {key=key,item=b.itemsTab.items[slot.selItemId]}
        end
    end
    return list
end

local function treeMap()
    local map=array()
    for id,n in pairs(b.spec.nodes) do
        if n.x and n.y and not n.ascendancyName and not n.isOnlyImage and not n.isProxy then
            local links=array()
            for _,other in ipairs(n.linked) do links[#links+1]=other.id end
            map[#map+1]={id,math.floor(n.x),math.floor(n.y),n.dn or "",n.type or "",n.alloc or false,links}
        end
    end
    return map
end
local function snapshot()
    local o = b.calcsTab.mainOutput
    local calc,base=b.calcsTab:GetMiscCalculator()
    local points,asc,_,_,w1,w2,w3 = b.spec:CountAllocNodes()
    local used = points - w1 - w2 - w3 + math.max(w1,w2,w3)
    local groups,items = array(),array()
    for i,g in ipairs(b.skillsTab.socketGroupList) do
        local gems,parts = array(),array()
        for _,x in ipairs(g.gemList) do
            gems[#gems+1] = {name=gemLabel(x),level=x.level,quality=x.quality,support=isSupport(x),enabled=x.enabled}
        end
        for _,s in ipairs(g.displaySkillList or {}) do
            parts[#parts+1] = s.activeEffect.grantedEffect.name or label(g)
        end
        local spirit=0
        if not g.source and i~=b.mainSocketGroup then
            local before=g.enabled
            g.enabled=not before
            local ok,out=pcall(calc,nil,false)
            g.enabled=before
            if ok then spirit=(number(out.SpiritUnreserved)-number(base.SpiritUnreserved))*(before and 1 or -1) end
        end
        groups[i] = {index=i,name=label(g),enabled=g.enabled~=false,gems=gems,source=g.source~=nil,spirit=spirit,
            parts=parts,part=g.mainActiveSkill or 1,full=g.includeInFullDPS or false}
    end
    for _,entry in ipairs(slots()) do
        local it = entry.item
        items[#items+1]={slot=entry.key, name=it and it.name or "Empty", raw=it and it.raw, rarity=it and it.rarity}
    end
    local warnings = array()
    for name, msgs in pairs(b.calcsTab.mainEnv.itemWarnings or {}) do
        if type(msgs)~="table" or next(msgs) then
            warnings[#warnings+1] = (name:gsub("(%u)", " %1"))
        end
    end
    local config={}
    for _,name in ipairs({"usePowerCharges","useFrenzyCharges","useEnduranceCharges"}) do
        config[name]=b.configTab.input[name] or false
    end
    return {level=b.characterLevel, class=b.spec.curClassName, ascend=b.spec.curAscendClassName,
        version=launch.versionNumber, tree=b.spec.treeVersion, points=used, ascendPoints=asc,
        maxPoints=b.characterLevel-1+(b.maxWeaponSets or 0)+(o.ExtraPoints or 0),
        group=b.mainSocketGroup, groups=groups, items=items, metrics=metrics(o,false),
        full=number(o.FullDPS), minion=o.Minion~=nil, config=config, warnings=warnings,
        weapon=b.itemsTab.activeItemSet.weaponSet, map=treeMap(), xml=assert(b:SaveDB("Optimized build"))}
end

local function newGem(id)
    local d = assert(b.data.gems[id],"Unknown gem")
    return {gemId=id,gemData=d,nameSpec=d.name,skillId=d.grantedEffectId,enabled=true,
        enableGlobal1=true,enableGlobal2=true,level=d.naturalMaxLevel or 1,count=1,quality=0,corruptLevel=0}
end
local function parseItem(raw)
    local it = new("Item"):Item(raw)
    assert(it and it.base, "PoB could not recognize the base type. Copy the complete item in English.")
    return it
end
local function apply(a)
    if a.kind=="config" then
        local groups=b.skillsTab.socketGroupList
        b.mainSocketGroup=a.group or b.mainSocketGroup
        local g=assert(mainGroup(),"Missing skill group")
        if a.part then g.mainActiveSkill=a.part end
        if a.weapon then b.itemsTab.activeItemSet.weaponSet=a.weapon end
        for _,c in ipairs(a.enabled or {}) do groups[c.index].enabled=c.value end
        for _,key in ipairs({"usePowerCharges","useFrenzyCharges","useEnduranceCharges"}) do
            if a.charges and a.charges[key]~=nil then b.configTab.input[key]=a.charges[key] or nil end
        end
        b.configTab:BuildModList()
    elseif a.kind=="tree" then
        local spec=b.spec
        spec.allocMode=0
        if a.refund then
            local leaf=assert(spec.allocNodes[a.refund],"Refund node missing")
            assert(#leaf.depends==1 and leaf.depends[1]==leaf, "Refund would disconnect other passives")
            spec:DeallocNode(leaf)
        end
        local path={}
        for _,id in ipairs(a.path) do
            local node=assert(spec.nodes[id])
            assert(not node.alloc, "This node is already allocated")
            path[#path+1]=node
        end
        assert(path[1] and path[1].path,"No connected route")
        local prev=spec.attributeIndex
        spec.attributeIndex=a.attr or 1
        spec:AllocNode(path[1],path)
        spec.attributeIndex=prev
        assert(path[1].alloc, "PoB rejected this allocation")
    elseif a.kind=="gem" then
        local g=assert(b.skillsTab.socketGroupList[a.group])
        if a.gem then g.gemList[a.index]=newGem(a.gem) end
        local gem=assert(g.gemList[a.index])
        if a.level then gem.level=a.level end
        if a.quality then gem.quality=a.quality end
        b.skillsTab:ProcessSocketGroup(g)
    elseif a.kind=="gear" then
        local tab=b.itemsTab
        local it=parseItem(a.raw)
        assert(tab:IsItemValidForSlot(it,a.slot),"Item cannot go in this slot")
        tab:AddItem(it,true)
        tab.slots[a.slot]:SetSelItemId(it.id)
        tab:PopulateSlots()
    else error("Unknown change") end
    recalc()
end

local scan = {}
local function evaluate(title,source,note,action,override,details,force)
    scan.count=scan.count+1
    if context then
        if context.progress then context.progress(scan.count) end
    elseif scan.count % 40 == 0 then progress(scan.count) end
    local ok,out=pcall(scan.calc,override,scan.full)
    if not ok or not out then
        scan.failed=scan.failed+1
        scan.error=scan.error or tostring(out)
        return
    end
    local m=metrics(out,scan.full)
    local timing
    if scan.rotation then
        local ctx=scan.rotation
        -- A level/quality change on another skill can change its generation,
        -- attack speed or resource cost. Refresh before scoring the candidate.
        if action.group~=b.mainSocketGroup then
            ctx=context.rotation.prepare(b,scan.calc,ctx.opts)
        end
        local current=context.rotation.assess(ctx,out,m.dps,scan.full,action)
        timing=context.rotation.compare(scan.before,current)
    end
    local changed=false
    for _,k in ipairs({"dps","ehp","phys","life","es","fire","cold","lightning","chaos","mana","spirit","cost","move"}) do
        if math.abs(m[k]-scan.base[k])>0.00001 then changed=true; break end
    end
    if timing and (timing.before.issue~=timing.after.issue or
        math.abs(timing.before.effective-timing.after.effective)>.0001) then changed=true end
    if changed or force then
        local row={title=title,source=source,note=note,action=action,after=m,details=details,rotation=timing}
        if scan.guard then row.dependency=scan.guard(action,override and override.repItem,out) end
        scan.rows[#scan.rows+1]=row
        return row
    end
end

local function desc(n)
    return clean(table.concat(n.sd or {}, " / "))
end
local function passiveScan(opt)
    local spec=b.spec
    spec.allocMode=0
    local leaves,one={},{}
    local attrCache={}
    for id,n in pairs(spec.allocNodes) do
        if not n.ascendancyName and n.allocMode==0 and not n.isMultipleChoiceOption
            and (n.type=="Normal" or n.type=="Notable") and not n.isFreeAllocate
            and not n.containJewelSocket and #n.depends==1 and n.depends[1]==n then
            leaves[#leaves+1]=n
        end
    end
    for _,n in pairs(spec.nodes) do
        if not n.alloc and n.path and #n.path>0 and #n.path<=math.max(1,opt.points) and not n.ascendancyName
            and (n.type=="Normal" or n.type=="Notable" or n.type=="Keystone") then
            local path=spec:GetEffectiveAllocationPath(n)
            if #n.intuitiveLeapLikesAffecting>0 then path={n} end
            local good,attr=path and #path<=math.max(1,opt.points),false
            for _,p in ipairs(path or {}) do
                if p.alloc or p.ascendancyName or p.isMultipleChoiceVariant or p.isMultipleChoiceOption or p.isFreeAllocate then good=false end
                if p.isAttribute then attr=true end
            end
            if good and (not n.pathRoot or n.pathRoot.allocMode==0) then
                for choice=1,(attr and 3 or 1) do
                    local nodes,ids,steps,info={},{},{},{}
                    local target
                    for i,p in ipairs(path) do
                        local x=p
                        if p.isAttribute then
                            local key=p.id.."-"..choice
                            if not attrCache[key] then
                                local prev=spec.hashOverrides[p.id]
                                spec:SwitchAttributeNode(p.id,choice)
                                attrCache[key]=spec.hashOverrides[p.id]
                                spec.hashOverrides[p.id]=prev
                            end
                            x=attrCache[key] or p
                        end
                        if i==1 then target=x end
                        nodes[x]=true
                        ids[i]=p.id
                        table.insert(steps,1,x.dn)
                        table.insert(info,1,x.dn.."  ·  #"..p.id.."\n"..desc(x))
                    end
                    if target then
                        local reason=table.concat(info,"\n\n")
                        local act={kind="tree",path=ids,attr=choice}
                        if opt.points>0 then
                            evaluate(target.dn,n.type,table.concat(steps,"  →  "),act,{addNodes=nodes},reason)
                        end
                        if #ids==1 and (opt.swaps or opt.points==0) then
                            one[#one+1]={n=n,x=target,nodes=nodes,act=act,reason=reason}
                        end
                    end
                end
            end
        end
    end
    -- Only refund an endpoint when the target still has a connected neighbour.
    for _,leaf in ipairs(leaves) do
        for _,step in ipairs(one) do
            local connected=false
            for _,l in ipairs(step.n.linked) do
                if l.alloc and l~=leaf and l.allocMode==0 and not l.ascendancyName and
                    not l.isOnlyImage and not l.isProxy then connected=true end
            end
            if connected and #step.n.intuitiveLeapLikesAffecting==0 then
                local a={kind="tree",path=step.act.path,attr=step.act.attr,refund=leaf.id}
                evaluate(step.x.dn,"Reallocate","Refund "..leaf.dn,a,
                    {addNodes=step.nodes,removeNodes={[leaf]=true}},
                    "Refund "..leaf.dn.."  ·  #"..leaf.id.."\n"..desc(leaf).."\n\nTake "..step.reason)
            end
        end
    end
end



local function gemScan(opt)
    local group=mainGroup()
    local lineage={}
    local limit=b.calcsTab.mainEnv.modDB:Sum("BASE",nil,"MaxLineageCount")
    for i,g in ipairs(b.skillsTab.socketGroupList) do
        for j,x in ipairs(g.gemList) do
            local d=x.gemData
            if d and g~=group and d.grantedEffect.isLineage then lineage[d.name]=(lineage[d.name] or 0)+1 end
            if d and g.enabled and x.enabled and not g.source and not isSupport(x) and not x.corrupted and
                d.grantedEffect and not d.grantedEffect.fromItem and not d.grantedEffect.fromTree then
                local old=x.level
                for l=old+1,d.naturalMaxLevel or old do
                    local data=d.grantedEffect.levels[l]
                    if data and (data.levelRequirement or 0)<=b.characterLevel then
                        x.level=l
                        b.skillsTab:ProcessSocketGroup(g)
                        evaluate(d.name.."  ·  Level "..l,"Gem level", "Level "..old.." → "..l,
                            {kind="gem",group=i,index=j,level=l},nil,"Raise the base gem level in "..label(g)..".")
                    end
                end
                if x.level~=old then x.level=old; b.skillsTab:ProcessSocketGroup(g) end
                if (x.quality or 0)<20 then
                    local quality=x.quality
                    x.quality=20
                    evaluate(d.name.."  ·  20% quality","Quality",(quality or 0).."% → 20% quality",
                        {kind="gem",group=i,index=j,quality=20},nil,"Improve gem quality in "..label(g)..".")
                    x.quality=quality
                end
            end
        end
    end
    if not group or not group.enabled or not group.displaySkillList then return end
    local active=group.displaySkillList[group.mainActiveSkill or 1]
    if not active then return end
    local list=group.gemList
    local positions={}
    local count=0
    for i,x in ipairs(list) do
        if isSupport(x) then
            if x.gemId then positions[#positions+1]=i end
            count=count+1
        end
    end
    if count<opt.sockets then positions[#positions+1]=#list+1 end
    for id,d in pairs(b.data.gems) do
        local ge=d.grantedEffect
        if ge and ge.support and not ge.fromItem and not ge.fromTree and not ge.legacy and not ge.hideFromSideBar
            and (not ge.isLineage or (opt.lineage and (lineage[d.name] or 0)<limit))
            and ge.levels[1] and (ge.levels[1].levelRequirement or 0)<=b.characterLevel
            and calcLib.canGrantedEffectSupportActiveSkill(ge,active) then
            local blocked={}
            for i,x in ipairs(list) do
                if isSupport(x) and x.gemData then
                    local other=x.gemData.grantedEffect
                    if other==ge or d.name==x.gemData.name then blocked[i]=true end
                    for _,fam in ipairs(other.gemFamily or {}) do
                        for _,same in ipairs(ge.gemFamily or {}) do if fam==same then blocked[i]=true end end
                    end
                end
            end
            for _,pos in ipairs(positions) do
                local old=list[pos]
                local ok=not old or old.gemId~=id
                for i in pairs(blocked) do if i~=pos then ok=false end end
                if ok then
                    list[pos]=newGem(id)
                    local what=old and ("Replace "..gemLabel(old)) or ("Add support "..(count+1))
                    local text=label(group).."\n"..what.."\n\n"..clean(ge.description or d.tagString)
                    if not old then text=text.."\n\nRequires an available support socket. Unlock one first if needed." end
                    evaluate(d.name,ge.isLineage and "Lineage" or (old and "Support" or "Add support"),
                        what,{kind="gem",group=b.mainSocketGroup,index=pos,gem=id,add=not old},nil,text)
                    list[pos]=old
                end
            end
        end
    end
end

local function gearScan(opt)
    local tab=b.itemsTab
    local active=slots()
    local inUse,counts={},{}
    for _,entry in ipairs(active) do
        local it=entry.item
        if it then
            inUse[it.id]=true
            for _,name in ipairs(it.runes or {}) do counts[name]=(counts[name] or 0)+1 end
        end
    end
    local function compare(entry,it,source,text,forced)
        local old=entry.item
        if (it.requirements.level or 0)>b.characterLevel and not forced then return false end
        if not tab:IsItemValidForSlot(it,entry.key) then return false end
        -- Preserve the main weapon family and offhand. Cross-family swaps need separate skill planning.
        if entry.key:match("^Weapon 1") and old and
            (it.type~=old.type or (it.base.tags.twohand or false)~=(old.base.tags.twohand or false)
            or (it.base.tags.quarterstaff or false)~=(old.base.tags.quarterstaff or false)) then return false end
        if old and it.raw==old.raw then return false end
        local raw=it:BuildRaw()
        local row=evaluate(text or it.name,source,entry.key.."  ·  "..(old and old.name or "Empty"),
            {kind="gear",slot=entry.key,raw=raw,level=it.requirements.level or 0},
            {repSlotName=entry.key,repItem=it},nil,forced)
        if row then row.manual=forced end
        return true
    end
    local function check(it,source,forced)
        local matched=false
        for _,entry in ipairs(active) do
            if compare(entry,it,source,nil,forced) then matched=true end
        end
        return matched
    end
    for i,raw in ipairs(opt.gear or {}) do
        local ok,matched=pcall(function() return check(parseItem(raw),"Pasted",true) end)
        if not ok or not matched then
            scan.notes[#scan.notes+1]="Item "..i..(ok and " has no compatible change in an active slot." or " could not be parsed by PoB. Copy the entire item.")
        end
    end
    if opt.stored then
        for id,it in pairs(tab.items) do
            if not inUse[id] and it.base and it.type~="Jewel" then check(it,"In build") end
        end
    end
    if opt.library then
        for _,db in ipairs({app.uniqueDB,app.rareDB}) do
            for _,it in pairs(db.list) do
                if it.base and it.type~="Jewel" and not it.legacy then
                    check(it,db==app.uniqueDB and "Unique" or "Rare preset")
                end
            end
        end
    end
    if opt.runes then
        for _,entry in ipairs(active) do
            local old=entry.item
            if old and (old.itemSocketCount or 0)>0 and not old.mirrored then
                local valid=tab:GetValidRunesForItem(old)
                local seen={}
                for pos=1,old.itemSocketCount do
                    local was=old.runes[pos] or "None"
                    if not seen[was] and not tab:IsSocketBoundRune(old,was,valid) then
                        seen[was]=true
                        for _,r in ipairs(valid) do
                            if r.name~="None" and r.name~=was and not r.isSocketBound and (r.req or 0)<=b.characterLevel and
                                (not r.limit or r.limit<=0 or (counts[r.name] or 0)<r.limit) then
                                local it=parseItem(old:BuildRaw())
                                it.runes[pos]=r.name
                                it:UpdateRunes()
                                it:BuildAndParseRaw()
                                if it.runes[pos]==r.name then
                                    local prev=#scan.rows
                                    compare(entry,it,"Socket",r.name)
                                    if #scan.rows>prev then
                                        local row=scan.rows[#scan.rows]
                                        row.note=entry.key.."  ·  "..(was=="None" and "Empty socket" or "Replace "..was)
                                        row.details=clean(table.concat(r.lines,"\n"))
                                    end
                                end
                            end
                        end
                    end
                end
            end
        end
    end
end

local handlers={gear=gearScan,tree=passiveScan,gem=gemScan}
local function profile(options)
    local calc,base=b.calcsTab:GetMiscCalculator()
    local ctx=context.rotation.prepare(b,calc,options.rotation)
    return context.rotation.assess(ctx,base,metrics(base,options.full).dps,options.full)
end
local function analyze(req)
    assert(handlers[req.op],"Invalid analysis")
    local calc,base=b.calcsTab:GetMiscCalculator()
    scan={calc=calc,base=metrics(base,req.full),full=req.full,count=0,failed=0,rows=array(),notes=array()}
    if req.op~="gem" and context and context.rotation then scan.guard=context.rotation.guard(b) end
    if req.op=="gem" and context and context.rotation then
        scan.rotation=context.rotation.prepare(b,calc,req.rotation)
        scan.before=context.rotation.assess(scan.rotation,base,scan.base.dps,req.full)
    end
    handlers[req.op](req)
    local result=scan
    result.calc,result.rotation,result.guard=nil,nil,nil
    scan={}
    return result
end
if context then
    return {analyze=analyze,apply=apply,metrics=metrics,selected=selectedName,clean=clean,profile=profile}
end
function dispatch(input)
    local req=assert(json.decode(input))
    if req.op=="import" then
        importBuild(req.data)
        b.characterLevelAutoMode=false
        return json.encode(snapshot())
    elseif req.op=="apply" then
        local before=selectedName()
        apply(req.action)
        if req.action.kind~="config" then
            assert(before==selectedName(),"This change removes the selected skill. Choose a different upgrade.")
        end
        return json.encode(snapshot())
    end
    return json.encode(analyze(req))
end
