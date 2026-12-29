-- Only runs in the disposable, windowless reward calculator.
-- Read the installed option strings intact, including all secondary lines.
local xml, input = ...
local request = json.decode(input)
importBuild(xml)
b.characterLevelAutoMode = false
local cfg = b.configTab
local groups = {}
for _,q in ipairs((b.data or app.data).questRewards) do
    local id = request.questions[q.Info]
    if id and q.useConfig and q.Options then
        local key = "quest"..q.Description..q.Area..q.Info
        groups[id] = {key=key, options=q.Options}
    end
end

local function snapshot()
    cfg:BuildModList()
    local out = recalc()
    local db = b.calcsTab.mainEnv.player.modDB
    local s = {}
    local function put(k,v)
        if type(v) == "number" and v == v and math.abs(v)<1e99 then s[k]=v end
    end
    for _,key in ipairs({
        "TotalEHP","Life","LifeUnreserved","EnergyShield","ManaUnreserved","ManaCost","Speed",
        "ManaRegenRecovery","ManaRegen","ManaPerSecondCost","ManaDegen","ManaLeechGainRate",
        "LifeFlaskRecovery","ManaFlaskRecovery","LifeFlask1MaxCharges","ManaFlask2MaxCharges",
        "Armour","Evasion","DeflectionRating","StunThreshold","StunAvoidChance","AilmentThreshold",
        "ShockAvoidChance","FreezeAvoidChance","IgniteAvoidChance","ChillAvoidChance",
        "Str","Dex","Int","ReqStr","ReqDex","ReqInt","CharmLimit"
    }) do put(key,out[key]) end
    for _,element in ipairs({"Fire","Cold","Lightning","Physical","Chaos"}) do
        put(element.."Resist",out[element.."Resist"])
        put(element.."ResistTotal",out[element.."ResistTotal"])
        put(element.."MaximumHitTaken",out[element.."MaximumHitTaken"])
    end
    local main = b.skillsTab.socketGroupList[b.mainSocketGroup]
    local skill = main and (main.displaySkillList or {})[main.mainActiveSkill or 1]
    local ignite = skill and skill.activeEffect.grantedEffect.id == "RadiancePlayer"
    local off = out.Minion or out
    put("Damage",ignite and (off.IgniteDPS or 0) or off.CombinedDPS)
    -- The main output can leave per-flask recovery unchanged for an inactive
    -- flask. Read the effective increased modifiers from PoB's player database.
    for _,key in ipairs({"FlaskLifeRecovery","FlaskManaRecovery","CharmDuration","CharmChargesGained"}) do
        put(key,db:Sum("INC",nil,key))
    end
    for _,key in ipairs({"ChaosInoculation","StunImmune","ElementalAilmentImmune"}) do
        s[key] = db:Flag(nil,key) and true or false
    end
    return s
end

-- Only known IDs and verified bonuses enter this worker. Never evaluate
-- character-supplied text as Lua or use arbitrary strings as custom mods.
for id,label in pairs(request.claims) do
    local group = groups[id]
    if group and (not cfg.input[group.key] or cfg.input[group.key]=="None") then
        for _,value in ipairs(group.options) do
            if value:gsub("%s+"," "):lower() == label then
                cfg.input[group.key] = value
                break
            end
        end
    end
end
local result = {level=b.characterLevel, rows={}}
for _,id in ipairs(request.evaluate) do
    local q = groups[id]
    if q then
        local saved = cfg.input[q.key]
        local ok,row = pcall(function()
            cfg.input[q.key] = "None"
            local group = {base=snapshot(), variants={}, saved=saved}
            for _,value in ipairs(q.options) do
                cfg.input[q.key]=value
                table.insert(group.variants,{option=value, stats=snapshot()})
            end
            return group
        end)
        cfg.input[q.key] = saved
        if ok then result.rows[id]=row end
    end
end
return json.encode(result)
