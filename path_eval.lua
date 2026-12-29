-- Executed only in Compass's separate headless PoB instance. Trial changes
-- are Calculator overrides, never edits to an allocation or the saved plan.
local calc, activeSkill, useIgnite
function loadPlan(xml)
    -- Load the plan's final matched sets and its selected main skill together.
    -- Equipment, jewels, attributes, level and config all stay as saved.
    importBuild(xml)
    b.characterLevelAutoMode=false
    local group=assert(b.skillsTab.socketGroupList[b.mainSocketGroup])
    local skill=assert(group.displaySkillList[group.mainActiveSkill or 1])
    local effect=skill.activeEffect.grantedEffect
    activeSkill=effect.name
    useIgnite=effect.id=="RadiancePlayer"
    recalc()
    calc=b.calcsTab:GetMiscCalculator()
    return ""
end

local function value(x)
    return type(x)=="number" and x>=0 and x<1e20 and x or 0
end
local function measure(out)
    local off=out.Minion or out
    local damage=value(off.CombinedDPS)
    if useIgnite then
        -- Radiance auto-ignites. Avoid hit chance, penetration and weighting
        -- the result by PoB's assumed chance for a normal hit to ignite.
        local duration=value(out.IgniteDuration)
        if duration>0 and value(out.IgniteUnmitigatedDamage)>0 then
            damage=value(out.IgniteUnmitigatedDamage)/duration*value(out.IgniteEffMult or 1)
        else
            damage=value(out.IgniteDPS)
        end
    end
    local r={damage=damage,ehp=value(out.TotalEHP),life=value(out.Life)}
    for _,k in ipairs({"Physical","Fire","Cold","Lightning","Chaos"}) do
        r[k]=value(out[k.."MaximumHitTaken"])
    end
    return r
end

function scorePaths(jsonRequest)
    local q=json.decode(jsonRequest)
    local spec=b.spec
    assert(spec.allocNodes[q.start],"Class mismatch")
    -- Every node under consideration already belongs to the loaded spec.
    -- Temporarily omit unspent nodes. Each trial keeps its proposed path.
    local missing={}
    for _,id in ipairs(q.missing) do
        local n=assert(spec.allocNodes[id],"Node outside selected PoB tree")
        assert(not n.ascendancyName and not n.isProxy and not n.isOnlyImage and id~=q.start)
        missing[id]=n
    end
    local function evaluate(path)
        local keep,remove={},{}
        for _,id in ipairs(path) do
            local n=assert(missing[id],"Point is not available")
            assert(not keep[id])
            local linked=false
            for _,other in ipairs(n.linked or {}) do
                local parent=spec.allocNodes[other.id]
                if parent and (keep[other.id] or not missing[other.id]) and
                   not parent.ascendancyName and (not parent.allocMode or parent.allocMode==0) then
                    linked=true
                    break
                end
            end
            assert(linked,"Disconnected point")
            keep[id]=true
        end
        for id,n in pairs(missing) do
            if not keep[id] then remove[n]=true end
        end
        return measure(calc({removeNodes=remove},false))
    end
    local result={skill=activeSkill,ignite=useIgnite,level=b.characterLevel,base=evaluate({}),scores={}}
    for i,path in ipairs(q.paths) do
        local ok,score=pcall(evaluate,path)
        result.scores[i]=ok and score or false
    end
    return json.encode(result)
end
