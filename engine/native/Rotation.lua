-- Estimate repeatable main-skill output without modifying PoB's own calculations.
-- Hit and trigger data come from a PoB comparison. Automatic rates describe
-- a repeatable sequence, not an observation of game play.
local model={}
local min,max,ceil,fmt=math.min,math.max,math.ceil,string.format
local types={"Power","Frenzy","Endurance"}
local function num(v)
    if type(v)=="number" and v==v and math.abs(v)<1e9 then return v end
    return 0
end
local function tag(ge,key)
    return ge and ge.skillTypes and ge.skillTypes[SkillType[key]]
end
local function effect(x)
    return x and (x.gemData and x.gemData.grantedEffect or x.grantedEffect)
end
local function active(g)
    local skill=g and (g.displaySkillList or {})[g.mainActiveSkill or 1]
    return skill and skill.activeEffect and skill.activeEffect.grantedEffect or effect(g and g.gemList[1])
end
-- The selector in PoB is a wrapper. Its nested statSet contains the
-- actual stats of the selected hit, e.g. Falling Thunder's Projectile.
function model.part(b)
    local g=b.skillsTab.socketGroupList[b.mainSocketGroup]
    local skill=g and (g.displaySkillList or {})[g.mainActiveSkill or 1]
    local ae=skill and skill.activeEffect
    local ss=ae and ae.statSet
    if not ss then return end
    return ss.statSet or (ae.grantedEffect.statSets or {})[ss.index] or ss
end
local function needsPower(part)
    for _,key in ipairs(part and part.stats or {}) do
        if key=="zero_projectiles_if_no_power_charges" then return true end
    end
    return false
end
local function noProjectiles(part,o)
    if needsPower(part) and (num(o.PowerCharges)<=num(o.PowerChargesMin) or o.ProjectileCount==0) then
        return "No projectiles. Enable usable Power Charges in Configuration or select Melee."
    end
end
function model.selection(b)
    local part=model.part(b)
    return part and part.label,noProjectiles(part,b.calcsTab.mainOutput)
end
local function onSet(g,set)
    if not g or g.enabled==false then return false end
    if g.set1==nil and g.set2==nil and g.set3==nil then return true end
    return g["set"..set]==true
end
-- PoB exports both constant stats and level-indexed values. Use the real keys
-- rather than inferring Combo costs from gem names or from the tooltip.
local function readStats(x,put)
    local ge=effect(x)
    local ss=ge and ge.statSets and ge.statSets[1]
    if not ss or x.enabled==false then return end
    for _,pair in ipairs(ss.constantStats or {}) do put(pair[1],num(pair[2]),ge) end
    local lev=ss.levels and ss.levels[x.level or 1] or {}
    for i,k in ipairs(ss.stats or {}) do put(k,num(lev[i]),ge) end
    -- PoB exposes per-quality-point values. Only use the rotation stats
    -- here. Damage and ordinary resource changes already come from PoB.
    for _,p in ipairs(ge.qualityStats or {}) do
        local k=p[1]
        if k:find("charge") or k:find("combo") or k=="energy_generated_+%" then
            local value=num(p[2])*num(x.quality)
            if value~=0 then put(k,value<0 and ceil(value) or math.floor(value),ge) end
        end
    end
end
local function stats(g)
    local keys={}
    local function add(k,v)
        keys[k]=(keys[k] or 0)+v
    end
    for _,x in ipairs(g.gemList) do readStats(x,add) end
    return keys
end
local function uses(o)
    local rate=num(o.Speed)/max(1,num(o.Repeats))
    if rate<=0 and num(o.Time)>0 then rate=1/o.Time end
    return rate
end
local function netCost(o,key,rate)
    local cost=num(o[key.."Cost"])
    local perSecond=num(o[key.."PerSecondCost"])
    local paid=perSecond>0 and perSecond/max(rate,.0001) or cost
    local leech=max(0,num(o[key.."LeechGainRate"]))
    local onHit=max(0,num(o[key.."OnHit"]))*min(1,num(o.HitChance)/100)
    return max(0,paid-leech/max(rate,.0001)-onHit)
end
local function available(o,key)
    local pool=o[key.."CostPayablePool"] or o[key.."Unreserved"] or o[key]
    if pool==nil then return math.huge end
    return max(0,num(pool)-(key=="Life" and 1 or 0))
end
local function gate(stats)
    return max(num(stats.support_combo_finisher_required_number_of_combo_stacks),
        num(stats.active_skill_required_number_of_combo_stacks))
end
local function usableStrike(ge,keys)
    if not tag(ge,"Strike") or not tag(ge,"Melee") or not tag(ge,"Hit") then return false end
    for _,t in ipairs({"Triggered","UsedByProxy","Minion","Persistent","ConsumesCharges","RequiresCharges","HasUsageCondition","RequiresReadiedStance"}) do
        if tag(ge,t) then return false end
    end
    return gate(keys)==0 and not keys.active_skill_requires_X_glory and not keys.skill_cannot_be_used_unless_stationary_for_X_ms
end
local function label(t,k,v)
    local s=t[k]
    if not s then t[k]=v
    elseif not s:find(v,1,true) then t[k]=s..", "..v end
end
local function plain(value)
    return (value or ""):gsub("%[[^%[%]|]+|([^%]]+)%]","%1"):gsub("[%[%]]","")
end
-- Include conditional effects which PoB leaves unparsed (e.g. Voll's
-- Protector). They can matter to the rotation even with no stat delta.
local function itemLines(item,record)
    if not item then return end
    local seen={}
    for _,list in ipairs({item.implicitModLines or {},item.explicitModLines or {},item.runeModLines or {},
            item.enchantModLines or {},item.modList or {}}) do
        for _,m in ipairs(list) do
            if type(m)=="table" and m.line and not m.disabled and not seen[m.line] and not m.line:find("Bonded:",1,true) then
                seen[m.line]=true
                record(m.line)
            end
        end
    end
end
local function weaponSet(key)
    if not key or not key:match("^Weapon [12]") then return end
    return key:find("Swap",1,true) and 2 or tonumber(key:match("Set (%d+)")) or 1
end
local function inspectBuild(b,ctx)
    local text={}
    ctx.lines=text
    local function record(value,slot,set)
        local s=plain(value)
        if s:lower():find("charge") or s:lower():find("combo") or s:lower():find("parried") then
            text[#text+1]={line=s,slot=slot,set=set}
        end
    end
    for _,n in pairs(b.spec.allocNodes or {}) do
        local set=n.allocMode~=0 and n.allocMode or nil
        for _,s in ipairs(n.sd or {}) do record(s,nil,set) end
    end
    for _,slot in ipairs(b.itemsTab.orderedSlots or {}) do
        local item=b.itemsTab.items[slot.selItemId]
        if item and not slot.inactive and not slot.slotName:match("Flask") and not slot.slotName:match("Charm") then
            itemLines(item,function(s) record(s,slot.slotName,weaponSet(slot.slotName)) end)
        end
    end
    for _,entry in ipairs(text) do
        local s=entry.line
        local into,from=s:match("Gain (%a+) Charges instead of (%a+) Charges")
        if not entry.set or entry.set==ctx.set then
            if from and into then ctx.map[from]=into end
            if s:find("Skills can build and retain Combo regardless of Weapon Set",1,true) then ctx.crossSet=true end
        end
    end
    for _,entry in ipairs(text) do
        local low=entry.line:lower()
        for _,t in ipairs(types) do
            local k=t:lower()
            if low:find(k.." charge") and low:find("gain") and not low:find("instead of") then
                local actual=ctx.map[t] or t
                local n,sec=low:match("^gain (%d+) "..k.." charges? every ([%d%.]+) seconds?$")
                if tonumber(sec) and tonumber(sec)>0 and (not entry.set or entry.set==ctx.set) then
                    ctx.income[actual]=ctx.income[actual]+tonumber(n)/tonumber(sec)
                    label(ctx.sources,actual,"timed gain")
                elseif low:find("gain.-"..k.." charge") and not low:find("additional") and not low:find("cannot gain") then
                    label(ctx.sources,actual,entry.slot and (entry.slot.." (conditional)") or "conditional passive")
                end
            end
        end
    end
end

-- A measured rate is tied to the equipment and conversion passives that
-- generated it. Never quietly reuse it after losing one of those effects.
function model.guard(b)
    local g=b.skillsTab.socketGroupList[b.mainSocketGroup]
    local ge=active(g)
    local needed={}
    for _,t in ipairs(types) do
        if tag(ge,"SkillConsumes"..t.."ChargesOnUse") then needed[t]=true end
    end
    if not next(needed) then return end
    local ctx={map={},sources={},income={Power=0,Frenzy=0,Endurance=0},
        set=g.usingSkillSet or b.itemsTab.activeItemSet.weaponSet or 1}
    inspectBuild(b,ctx)
    local part=model.part(b)
    local function affected(line)
        local s=plain(line)
        local into,from=s:match("Gain (%a+) Charges instead of (%a+) Charges")
        if into and (needed[from] or needed[into]) then return "Changes charge conversion" end
        local low=s:lower()
        if low:find("all hits count as consuming the parried",1,true) and needed[ctx.map.Frenzy or "Frenzy"] then
            return "Removes Frenzied Riposte support from hits"
        end
        if low:find("cannot gain") or not low:find("gain") then return end
        for _,t in ipairs(types) do
            local actual=ctx.map[t] or t
            if needed[actual] and low:find("gain.-"..t:lower().." charge") then
                return "Removes "..actual.." Charge generation"
            end
        end
    end
    local protected={}
    for _,slot in ipairs(b.itemsTab.orderedSlots or {}) do
        local key=slot.slotName
        if not slot.inactive and not key:match("Flask") and not key:match("Charm") then
            itemLines(b.itemsTab.items[slot.selItemId],function(line)
                local reason=affected(line)
                if reason then
                    protected[key]=protected[key] or {}
                    protected[key][plain(line):lower()]=reason.." on "..key
                end
            end)
        end
    end
    local function nodeChange(n,adding)
        for _,s in ipairs(n and n.sd or {}) do
            local reason=affected(s)
            if reason and (not adding or s:find("instead of",1,true)) then return reason.." ("..n.dn..")" end
        end
    end
    return function(action,item,output)
        if output then
            local issue=noProjectiles(part,output)
            if issue then return issue end
        end
        if action.kind=="gear" and protected[action.slot] then
            local kept={}
            itemLines(item,function(line) kept[plain(line):lower()]=true end)
            for line,reason in pairs(protected[action.slot]) do if not kept[line] then return reason end end
        elseif action.kind=="tree" then
            local reason=nodeChange(b.spec.allocNodes[action.refund])
            if reason then return reason end
            for _,id in ipairs(action.path) do
                reason=nodeChange(b.spec.nodes[id],true)
                if reason then return reason end
            end
        end
    end
end

local function findSource(ctx,ge,keys,where)
    if not ge then return end
    local desc=(ge.description or ""):lower()
    for _,t in ipairs(types) do
        local k=t:lower()
        local makes=desc:match("gain.-"..k.." charge") or desc:match("grant.-"..k.." charge")
        if not makes then
            for key in pairs(keys) do
                if not key:find("cannot") and not key:find("chance_to_gain_1_more") and
                    (key:find("gain.-"..k.."_charge") or key:find("grant.-"..k.."_charge")
                    or key:find("grant.-"..k.."charge_every")) then makes=true break end
            end
        end
        if makes and not desc:find("cannot gain "..k.." charge") and not desc:find("on gaining") then
            local actual=ctx.map[t] or t
            local src=ge.name
            if where~=ge.name then src=src.." on "..where end
            if actual~=t then src=src.." ("..t.." via Resonance)" end
            label(ctx.sources,actual,src)
        end
    end
end
local generation=LoadModule("Modules/Compass/CompassGeneration",{
    active=active,tag=tag,stats=stats,effect=effect,num=num,uses=uses,available=available,netCost=netCost,
    types=types,onSet=onSet,gate=gate,usableStrike=usableStrike
})
function model.prepare(b,calc,opt)
    local groups=b.skillsTab.socketGroupList
    local group=groups[b.mainSocketGroup]
    local ge=active(group)
    local set=group and group.usingSkillSet or b.itemsTab.activeItemSet.weaponSet or 1
    local ctx={g=group,ge=ge,set=set,opts=opt or {},input=b.configTab.input,builders={},sources={},
        part=model.part(b),main=b.mainSocketGroup,
        income={Power=0,Frenzy=0,Endurance=0},map={},drain=0}
    if not ge then return ctx end
    inspectBuild(b,ctx)
    for i,g in ipairs(groups) do
        local other=active(g)
        if i~=b.mainSocketGroup and g.enabled~=false and other and g.gemList[1] and g.gemList[1].enabled~=false then
            for _,x in ipairs(g.gemList) do
                if x.enabled~=false then
                    local own={}
                    readStats(x,function(k,v) own[k]=v end)
                    findSource(ctx,effect(x),own,other.name)
                end
            end
        end
    end
    generation.prepare(ctx,b,calc)
    return ctx
end


local function note(r,msg)
    r.notes[#r.notes+1]=msg
end
local function unresolved(r,msg)
    r.issue=r.issue or msg
    note(r,msg)
end
local function requireCondition(r,satisfied,msg)
    if not satisfied then unresolved(r,msg) else note(r,"Assumed from PoB: "..msg) end
end
local function restrict(r,seconds,reason)
    if seconds>r.interval+1e-6 then r.interval,r.limit=seconds,reason end
end
local function checkConditions(r,ctx,keys)
    local cfg=ctx.input
    for k,v in pairs(keys) do
        if k:find("mana_flare_on_cast_if_on_full_mana") then
            requireCondition(r,cfg.conditionFullMana and ctx.opts.Mana and ctx.opts.Mana>0,
                "Mana Burst needs full Mana and verified recovery")
        elseif k:find("mana_flare_on_crit") then
            requireCondition(r,ctx.opts.Mana and ctx.opts.Mana>0,"Mana Flare needs spare Mana after critical hits")
        elseif k:find("on_killing_pinned_enemy") then
            requireCondition(r,cfg.conditionEnemyPinned and cfg.conditionKilledRecently,"Requires killing pinned enemies")
        elseif k:find("on_heavy_stun") then
            requireCondition(r,cfg.conditionEnemyHeavyStunned,"Needs a heavy stun")
        elseif k:find("vs_ignited_enemies") then
            requireCondition(r,cfg.conditionEnemyIgnited,"Needs an ignited target")
        elseif k:find("triggered_on_shatter") then
            requireCondition(r,cfg.conditionEnemyFrozen and cfg.conditionKilledRecently,"Requires repeated shatters")
        elseif k:find("consume_enemy_freeze") or k:find("consume_freeze_on") or k:find("consume_all_freeze") then
            requireCondition(r,cfg.conditionEnemyFrozen,"Requires a frozen target")
        elseif k:find("consume_enemy_fully_broken_armour") or k:find("consume_armour_break") then
            requireCondition(r,cfg.conditionEnemyArmourBroken,"Requires fully broken armour")
        elseif k:find("consume_shock") or k:find("consume_enemy_shock") then
            requireCondition(r,cfg.conditionEnemyShocked or cfg.conditionEnemyElectrocuted,"Needs shock or electrocution")
        elseif k:find("consume_ignite") then
            requireCondition(r,cfg.conditionEnemyIgnited,"Needs an ignited target")
        elseif k:find("consume_parry_debuff") or k:find("consuming_parried") then
            requireCondition(r,cfg.conditionParriedRecently,"Needs a parried target")
        elseif k:find("consume_.*bleed") then
            requireCondition(r,cfg.conditionEnemyBleeding,"Needs a bleeding target")
        elseif k:find("if_ailment_consumed") then
            requireCondition(r,cfg.conditionEnemyIgnited or cfg.conditionEnemyShocked or cfg.conditionEnemyFrozen,
                "Requires a consumable elemental ailment")
        elseif k:find("skill_cannot_be_used_unless_stationary") then
            requireCondition(r,cfg.conditionStationary,fmt("Stand still for %.1f s before use",v/1000))
        elseif k:find("required_count_of_recent_blocks") then
            requireCondition(r,num(cfg.multiplierBlockedRecently)>=v,"Needs "..v.." recent blocks")
        elseif k:find("support_minion_pact_user_life") then
            unresolved(r,"Needs nearby minion life equal to "..v.."% of yours")
        elseif k:find("of_maximum_mana_flask_charges_on_skill_use") then
            unresolved(r,"Needs "..v.."% of maximum Mana Flask charges per use")
        elseif k:find("of_maximum_life_flask_charges_on_skill_use") then
            unresolved(r,"Needs "..v.."% of maximum Life Flask charges per use")
        elseif k:find("support_cadence") or k:find("cadence_") or k=="support_measured_speed_disabled_ms" then
            if not r.cadence then unresolved(r,"Cadence requires pauses between attacks") end
            r.cadence=true
        elseif k:find("if_you_have_a_.*_infusion") then
            unresolved(r,"Requires the matching elemental infusion")
        elseif k:find("support_close_combat_") and k:find("from_distance") then
            requireCondition(r,cfg.enemyDistance~=nil,"Set enemy distance in Configuration")
        end
    end
end
local function charges(r,ctx,o,keys)
    local opt=ctx.opts
    local block=keys.cannot_consume_power_frenzy_endurance_charges
    local save=min(1,max(0,num(keys["charge_skip_consume_chance_%"])/100))
    local either=num(keys.active_skill_requires_X_power_or_endurance_charges)
    local function net(t)
        if opt[t]~=nil then return num(opt[t]) end
        return ctx.auto[t].rate
    end
    local pick
    if either>0 then
        for _,t in ipairs({"Power","Endurance"}) do
            if num(o[t.."ChargesMax"])>=either and (not pick or net(t)>net(pick)) then pick=t end
        end
        if not pick then unresolved(r,"Insufficient Power or Endurance charge capacity") end
    end
    local any=0
    for _,t in ipairs(types) do
        local lower=t:lower()
        local count=num(o[t.."Charges"])
        local capacity=num(o[t.."ChargesMax"])
        any=any+count
        local requirement=num(keys["active_skill_requires_X_"..lower.."_charges"])
        if pick==t then requirement=max(requirement,either) end
        local consumes=tag(ctx.ge,"SkillConsumes"..t.."ChargesOnUse")
        local demand=0
        local gainTrigger=false
        for k,value in pairs(keys) do
            if k:find("consume_[xX]_"..lower.."_charge") or k:find("consume_"..lower.."_charge_to_") then
                demand=max(demand,k:find("consume_[xX]_") and value or 1)
            end
            if k:find("_on_"..lower.."_charge_gain_") then gainTrigger=true end
        end
        if t=="Power" and keys.zero_projectiles_if_no_power_charges then requirement=max(1,requirement) end
        if consumes and not block then
            -- Some attacks consume all configured charges, others only one.
            local description=(ctx.ge.description or ""):lower()
            local single=description:find("consumes a "..lower.." charge",1,true)
            local removable=max(0,count-num(o[t.."ChargesMin"]))
            demand=max(demand,requirement,single and min(1,removable) or removable)
            if demand==0 then
                note(r,t.." charges off in PoB. Only uncharged damage is rated.")
                if keys["chance_%_to_double_effect_of_removing_charges"] or keys["charge_skip_consume_chance_%"] then
                    r.chargeOff=true
                end
            end
        end
        demand=max(demand,requirement)
        if block and (demand>0 or (consumes and count>0)) then
            unresolved(r,"Charge consumption disabled by the support")
        end
        if consumes or demand>0 or gainTrigger or keys["support_charge_inhibitor_damage_+%_final_if_you_have_charge"] then
            local rate=net(t)
            local estimate=ctx.auto[t]
            local work=opt[t]==nil and estimate.work or nil
            local source=opt[t]==nil and estimate.name or ctx.sources[t]
            if source then note(r,t.." source: "..source) end
            if ctx.drain>0 and opt[t]==nil and (consumes or demand>0) then
                note(r,fmt("Charge Regulation uses %.2f %s/s while active.",ctx.drain,t))
            end
            if demand>capacity and o[t.."ChargesMax"]~=nil then
                unresolved(r,t.." charge cap is below "..demand)
            elseif demand>0 then
                if keys["skill_cannot_generate_"..lower.."_charges"] then note(r,"This skill cannot generate "..t.." charges.") end
                if rate<=0 then
                    unresolved(r,opt[t]~=nil and (t.." income set to zero") or ("No reliable "..t.." generation for "..ctx.scenario))
                    if ctx.sources[t] then note(r,"Check the required event, fight type or optional override in Rotation.") end
                else
                    local need=demand*(1-save)
                    r.spent[t]=need
                    local downtime=need/rate
                    if work and need>0 then
                        -- Never attack with two different builders at once. Costs are
                        -- per active second. Recovery time is checked below.
                        local active=need/(work.gross+estimate.passive)
                        local elapsed=active+work.swap+work.delay
                        r.chargeTime=r.chargeTime+elapsed
                        r.setupMana=r.setupMana+work.mana*active
                        r.setupLife=r.setupLife+work.life*active
                        if work.shared and work.shared>0 and (work.set==ctx.set or ctx.crossSet) then
                            r.shared[work.shared]=(r.shared[work.shared] or 0)+active
                        end
                        downtime=max(downtime+work.swap+work.delay,r.chargeTime)+r.action
                        note(r,fmt("%s setup %.2f s before the main attack.",t,downtime-r.action))
                        if work.set~=ctx.set then note(r,"Build charges first, return to the main weapon, then build Combo.") end
                        if ctx.mapping and (work.name:find("kill") or work.name:find("Ritual")) then
                            note(r,ctx.kills and "Kill rate limited by PoB's recent kill count." or "Mapping assumes one normal kill per successful builder hit.")
                        end
                    elseif keys["cannot_gain_"..lower.."_charges_during_skill"] then downtime=downtime+r.action end
                    restrict(r,downtime,t.." charges")
                    note(r,fmt("%s: %.2f spent/use at %.2f/s%s.",t,need,rate,opt[t]~=nil and " measured" or " automatic"))
                    if save>0 then note(r,fmt("%.0f%% preservation reduces spending, not the initial requirement.",100*save)) end
                    if num(o[t.."ChargesDuration"])>0 and 1/rate>num(o[t.."ChargesDuration"]) and demand>1 then
                        unresolved(r,t.." gains are slower than charge expiry")
                    end
                end
            elseif gainTrigger and rate<=0 then
                unresolved(r,"Requires recurring "..t.." charge gains")
            end
        end
    end
    if keys["support_charge_inhibitor_damage_+%_final_if_you_have_charge"] and any==0 then
        unresolved(r,"Charge Inhibitor needs a held charge")
    end
end
local function resources(r,ctx,o,keys,combo)
    local opt=ctx.opts
    local function supply(unit,cost,rate,limit)
        if cost<=0 then return end
        if limit and cost>limit then unresolved(r,"Not enough maximum "..unit) return end
        if num(rate)<=0 then
            unresolved(r,fmt("Needs %.1f %s/use. Set %s/s in Rotation",cost,unit,unit))
        else
            restrict(r,cost/rate,unit)
            note(r,fmt("%s: %.1f/use at %.2f/s",unit,cost,rate))
        end
    end
    supply("Glory",num(keys.active_skill_requires_X_glory)*(1+num(keys["support_glory_required_+%_final"])/100),opt.Glory)
    local rage=num(keys.support_rageforged_consumes_X_rage_to_enrage_skill_use)
    if rage>0 and o.RageMax and rage>o.RageMax then unresolved(r,"Rage cost exceeds maximum Rage") end
    supply("Rage",rage*(1-num(keys["rage_skip_consume_chance_%"])/100),opt.Rage)
    if keys.skill_consume_corpse_within_X_units_on_use or tag(ctx.ge,"RequiresCorpse") then
        supply("Corpses",max(1,num(keys.skill_consume_up_to_X_corpses_on_use)),opt.Corpses)
    end
    local spend={}
    for _,key in ipairs({"Mana","Life"}) do
        if num(o[key.."Cost"])>available(o,key) then unresolved(r,key.." cost exceeds the usable pool") end
        local auto=max(0,num(o[key.."RegenRecovery"] or o[key.."Regen"]))
        spend[key]={rate=opt[key]~=nil and num(opt[key]) or auto,
            cost=opt[key]~=nil and num(o[key.."Cost"]) or netCost(o,key,r.rate)}
    end
    local sacrifice=num(keys["sacrifice_%_life_on_skill_use"])*num(o.Life)/100
    if sacrifice>0 then
        spend.Life.cost=spend.Life.cost+sacrifice
        if sacrifice+num(o.LifeCost)>available(o,"Life") then unresolved(r,"Life sacrifice exceeds the usable pool") end
        note(r,fmt("Sacrifice %.1f Life on use.",sacrifice))
    end
    local function extraTime(builder)
        if not builder then return 0 end
        return max(0,combo/builder.rate-(r.shared[builder.id] or 0))
    end
    local function cycleCost(key,builder)
        local extra=builder and num(builder[key:lower()])*extraTime(builder)*builder.rate or 0
        return spend[key].cost+r["setup"..key]+extra
    end
    local function duration(builder)
        local t=max(r.interval,r.action+r.chargeTime+extraTime(builder))
        for _,key in ipairs({"Mana","Life"}) do
            local x=spend[key]
            local cost=cycleCost(key,builder)
            if cost>0 then t=max(t,x.rate>0 and cost/x.rate or math.huge) end
        end
        return t
    end
    local chosen
    if combo>0 then
        if opt.Combo~=nil then
            if opt.Combo>0 then chosen={name="Measured",rate=opt.Combo} end
        else
            for _,builder in ipairs(ctx.builders) do
                if not chosen or duration(builder)<duration(chosen) or
                    (duration(builder)==duration(chosen) and builder.rate>chosen.rate) then chosen=builder end
            end
        end
        r.combo=combo
        if not chosen or chosen.rate<=1/6 then
            unresolved(r,"Needs "..combo.." Combo. No reliable Strike builder")
        else
            r.builder=chosen.name
            r.comboSeconds=combo/chosen.rate
            restrict(r,r.action+r.chargeTime+extraTime(chosen),"Combo")
            note(r,fmt("%d Combo via %s at %.2f/s: %.2f s to build.",combo,chosen.name,chosen.rate,r.comboSeconds))
            if r.chargeTime>0 then
                note(r,fmt("Additional Combo time after shared hits: %.2f s.",extraTime(chosen)))
            end
            note(r,"Use the same weapon and gain Combo at least every 6 s.")
        end
    end
    for _,key in ipairs({"Mana","Life"}) do
        local x=spend[key]
        local cost=cycleCost(key,chosen)
        if cost>.001 then
            if x.rate<=0 then unresolved(r,key.." sustain unknown. Set "..key.."/s in Rotation")
            else
                restrict(r,cost/x.rate,key)
                note(r,fmt("%s: %.1f per cycle at %.1f/s%s.",key,cost,x.rate,opt[key]~=nil and " measured" or " after on-hit and leech"))
            end
        end
    end
end

local function effectForSwap(ctx,action)
    local list=ctx.g.gemList
    if not action or action.group~=ctx.main or not action.gem then return end
    return effect(list[action.index])
end
function model.assess(ctx,o,raw,full,action)
    local r={notes={},raw=raw,effective=raw,fraction=1,rate=uses(o),auto=ctx.auto,scenario=ctx.scenario,
        chargeTime=0,setupMana=0,setupLife=0,shared={},spent={}}
    if not ctx.ge or not ctx.g then return r end
    local invalid=noProjectiles(ctx.part,o)
    if invalid then
        unresolved(r,invalid)
        r.summary,r.effective,r.fraction=invalid,0,0
        return r
    end
    local keys=stats(ctx.g)
    if r.rate<=0 or o.Minion or tag(ctx.ge,"Persistent") then
        checkConditions(r,ctx,keys)
        if gate(keys)>0 then unresolved(r,"Cannot verify Combo for this activation type") end
        r.summary=r.issue or "PoB output only"
        note(r,"Passive, minion or non-repeating skill. Using PoB output.")
        return r
    end
    if needsPower(ctx.part) then keys.zero_projectiles_if_no_power_charges=1 end
    r.interval=1/r.rate
    local cast=num(o.CastRate)>0 and num(o.CastRate) or r.rate
    r.action=1/cast
    local cooldown=num(o.Cooldown)
    if cooldown<=0 then cooldown=num(keys.support_hourglass_display_cooldown_time_ms)/1000 end
    if cooldown>0 then
        restrict(r,cooldown,"Cooldown")
        note(r,fmt("Cooldown %.2f s, including any cap already in PoB.",cooldown))
    end
    local combo=gate(keys)
    if keys["support_culmination_damage_+%_final_per_combo_stack"] or keys["area_of_effect_+%_per_combo_stack"] then
        local limit=num(keys.skill_maximum_number_of_combo_stacks)
        local assumed=num(ctx.input.multiplierCombo)
        if assumed>limit and limit>0 then unresolved(r,"Configured Combo exceeds the skill cap") end
        combo=max(combo,assumed)
    end
    charges(r,ctx,o,keys)
    local swapped=effectForSwap(ctx,action)
    if swapped then
        local x=ctx.g.gemList[action.index]
        readStats(x,function(key)
            if r.chargeOff and (key=="chance_%_to_double_effect_of_removing_charges" or key=="charge_skip_consume_chance_%") then
                unresolved(r,"No charges spent in the current PoB configuration")
            end
        end)
    end
    checkConditions(r,ctx,keys)
    resources(r,ctx,o,keys,combo)
    if keys.support_trigger_mana_flare_on_cast_if_on_full_mana_and_mana_cost and num(o.ManaCost)<=0 then
        unresolved(r,"Mana Burst needs a Mana cost")
    end
    if keys.support_trigger_mana_flare_on_crit and num(o.CritChance)<=0 then
        unresolved(r,"Mana Flare needs a critical hit")
    end
    if keys.supported_by_inevitable_criticals and num(ctx.input.SecondsSinceInevitableCrit)>r.interval then
        unresolved(r,"Crit buildup exceeds the repeat interval")
        note(r,"PoB assumes "..ctx.input.SecondsSinceInevitableCrit.." seconds. A supported crit resets the bonus.")
    end
    r.fraction=min(1,1/(r.interval*r.rate))
    local part=raw
    if full and r.fraction<.99999 then
        -- Only discount the selected attack's contribution to Full DPS. Never
        -- apply its downtime to minions, other skill groups or independent DoTs.
        part=0
        local n=0
        for _,item in ipairs(o.SkillDPS or {}) do
            if item.name==ctx.ge.name then
                n=n+1
                part=part+num(item.dps)*max(1,num(item.count))
            end
        end
        if ctx.g.includeInFullDPS and (n~=1 or part<=0) then
            unresolved(r,"Cannot isolate main skill. Turn off Full DPS")
        end
        part=min(raw,part)
    end
    r.effective=raw-part*(1-r.fraction)
    if r.issue then
        r.summary=r.issue
    else
        r.summary=fmt("%s  /  %.2f uses/s  /  %.0f%% uptime",r.limit or "PoB speed",1/r.interval,100*r.fraction)
    end
    return r
end

function model.compare(before,after)
    local issue=after.issue
    local review=issue or (before.raw>0 and after.raw>before.raw and after.effective<=before.effective and not before.issue and
        ("Lower sustained damage from "..(after.limit or "use rate"))) or nil
    local function detail(title,x)
        local line=title.."  /  "..(x.summary or "PoB output")
        if not x.issue then line=line..fmt("\nPoB %.0f DPS    Estimated %.0f DPS",x.raw,x.effective) end
        if #x.notes>0 then line=line.."\n"..table.concat(x.notes,"\n") end
        return line
    end
    return {before=before,after=after,issue=issue,review=review,
        summary=review or after.summary,
        details=detail("Proposed",after).."\n\n"..detail("Current",before)..
            "\n\nRepeated use estimate for the selected skill. Builder damage is excluded.\nPassive recovery can overlap Combo buildup. Event rates are estimates."}
end
-- The configuration solver uses the same gem stats and item filters as Rotation.
function model.chargeUses(ctx,t)
    local keys=stats(ctx.g)
    local lower=t:lower()
    local required=num(keys["active_skill_requires_X_"..lower.."_charges"])
    if t=="Power" and needsPower(ctx.part) then required=max(required,1) end
    local consumes=tag(ctx.ge,"SkillConsumes"..t.."ChargesOnUse") or required>0
    for k in pairs(keys) do
        if k:find("consume_[xX]_"..lower.."_charge") or k:find("consume_"..lower.."_charge_to_") then
            consumes=true
        end
    end
    return consumes,required
end
model.itemLines=itemLines
model.onSet=onSet
model.active=active
model.tag=tag
return model
