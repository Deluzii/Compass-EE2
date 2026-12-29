-- Automatic charge and Combo planning for Compass. Evaluate each independent
-- builder once per working build. Competing attacks do not run in parallel.
local api=...
local active,tag,stats,effect=api.active,api.tag,api.stats,api.effect
local num,uses,available,netCost=api.num,api.uses,api.available,api.netCost
local types=api.types
local min,max,ceil=math.min,math.max,math.ceil
local flow={}
local function chance(n) return min(1,max(0,num(n)/100)) end
local function assigned(g,set)
    if api.onSet(g,set) then return set end
    for i=1,3 do if api.onSet(g,i) then return i end end
end
local function enabled(g)
    return g.enabled~=false and (not g.gemList[1] or g.gemList[1].enabled~=false)
end
local function unconditional(keys,ge)
    for _,flag in ipairs({"UsedByProxy","Minion","Triggered","Persistent","ConsumesCharges","RequiresCharges","HasUsageCondition","RequiresReadiedStance"}) do
        if tag(ge,flag) then return false end
    end
    if api.gate(keys)>0 or keys.active_skill_requires_X_glory or keys.skill_cannot_be_used_unless_stationary_for_X_ms then return false end
    for key in pairs(keys) do
        if key:match("consume_[a-z]+_charge_to_") or key:match("active_skill_requires_X_[a-z]+_charges")
           or key=="support_rageforged_consumes_X_rage_to_enrage_skill_use" then return false end
    end
    return true
end

-- The same modifier can be present in both imported and parsed line lists.
-- inspectBuild has already deduplicated them per slot.
local function equipment(ctx,set)
    local e={crit={},hit={},kill={},extra={},extraAll=0,parry=false,combo=0,map={}}
    for _,entry in ipairs(ctx.lines) do
        if not entry.set or entry.set==set then
            local s=entry.line:lower()
            local into,from=entry.line:match("Gain (%a+) Charges instead of (%a+) Charges")
            if from and into then e.map[from]=into end
            local bonus=tonumber(s:match("^(%d+)%% chance to build an additional combo on hit$"))
            if bonus then e.combo=e.combo+bonus/100 end
            if s:find("when you gain combo, gain 1 additional combo",1,true) then e.combo=e.combo+1 end
            if entry.slot and entry.slot:match("^Weapon 1") and s:find("all hits count as consuming the parried",1,true) then e.parry=true end
            local pct=tonumber(s:match("^([%d%.]+)%% chance"))
            local p=pct and chance(pct) or 1
            if s:find("gain an additional charge",1,true) and s:find("when you gain a charge",1,true) then
                e.extraAll=e.extraAll+p
            end
            for _,t in ipairs(types) do
                local k=t:lower().." charge"
                if s:find(k,1,true) and not s:find("instead of",1,true) and not s:find("cannot gain",1,true) then
                    if s:find("gain an additional "..k,1,true) and s:find("when you gain",1,true) then
                        e.extra[t]=(e.extra[t] or 0)+p
                    elseif s:find("gain a "..k,1,true) or s:find("gain 1 "..k,1,true) then
                        local dest
                        if s:match("on critical hits?$") or s:match("on crit$") then dest=e.crit
                        elseif s:match("on hits?$") then dest=e.hit
                        elseif s:match("on kill$") or s:match("when you kill an enemy$") then dest=e.kill end
                        if dest then dest[t]=min(1,(dest[t] or 0)+p) end
                    end
                end
            end
        end
    end
    return e
end

local function yieldPerGain(a,t)
    local k=a.keys
    local bonus=num(k["chance_to_gain_1_more_charge_%"])+num(k["chance_to_gain_1_more_"..t:lower().."_charge_%"])
    local extra=a.equip.extraAll+num(a.equip.extra[t])
    -- The random additional charge has one matching outcome out of three.
    return 1+min(1,extra+chance(bonus))+chance(k["chance_to_gain_1_more_random_charge_%"])/3
end

local function actor(ctx,g,i,set,ge,k,o)
    local speed=uses(o)
    if speed<=0 or num(o.ManaCost)>available(o,"Mana") or num(o.LifeCost)>available(o,"Life") then return end
    local cd=max(num(o.Cooldown),num(k.support_hourglass_display_cooldown_time_ms)/1000)
    local hit=chance(o.HitChance or o.AccuracyHitChance or 100)
    local rate=cd>0 and min(speed,1/cd) or speed
    local a={id=i,ge=ge,name=ge.name,set=set,keys=k,equip=ctx.equipment[set],speed=rate,hit=hit,
        hits=rate*hit,crit=chance(o.CritChance),shock=chance(o.ShockChance),
        mana=netCost(o,"Mana",speed),life=netCost(o,"Life",speed),swap=num(o.WeaponSwapSpeed)/1000,
        duration=num(o.Duration),cd=cd,primary=effect(g.gemList[1]),melee=tag(ge,"Melee")}
    local sustained=rate
    for _,unit in ipairs({"Mana","Life"}) do
        local cost=a[unit:lower()]
        local rec=ctx.opts[unit] or o[unit.."RegenRecovery"] or o[unit.."Regen"]
        if ctx.opts[unit]~=nil then
            cost=num(o[unit.."Cost"])
            a[unit:lower()]=cost
        end
        if rec~=nil and cost>0 then sustained=min(sustained,max(0,rec)/cost) end
    end
    a.sustain=sustained*hit
    a.buildup={}
    for _,kind in ipairs({"Freeze","Electrocute","Pin","HeavyStun"}) do
        local pct=num(o[kind.."BuildupAvg"])
        if pct>0 then
            local duration=num(ctx.constants[kind.."Duration"])*num(o[kind.."DurationMod"] or 1)
            a.buildup[kind]=ceil(100/pct-1e-9)/max(a.hits,.00001)+duration
        end
    end
    return a
end

local function add(ctx,t,a,rate,reason,perSecMana,perSecLife,shared,delay)
    if not a or rate<=0 or rate~=rate then return end
    local actual=a.equip.map[t] or t
    if not ctx.choices[actual] then return end
    if a.keys["skill_cannot_generate_"..t:lower().."_charges"] then return end
    local gross=rate*yieldPerGain(a,t)
    if gross<=0 then return end
    local swap=(a.set~=ctx.set and 2*a.swap or 0)
    if a.set~=ctx.set then reason=reason.." (set "..a.set.." first)" end
    if t~=actual then reason=reason.." via Resonance" end
    local path={name=reason,gross=gross,swap=swap,delay=delay or 0,
        mana=perSecMana or a.mana*a.speed,life=perSecLife or a.life*a.speed,
        shared=shared or a.id,set=a.set}
    local list=ctx.choices[actual]
    list[#list+1]=path
end

-- Count normal kills only in a mapping scenario. An explicitly configured
-- recent kill count bounds supply. One target per successful attack is the
-- mapping assumption if PoB has no count. Boss mode assumes no adds.
local function kills(ctx,a)
    if not ctx.mapping then return 0 end
    return min(ctx.kills or math.huge,a.hits)
end
local function perHit(ctx,a)
    local k=a.keys
    for _,t in ipairs(types) do
        local onCrit=num(a.equip.crit[t])*a.crit
        local onHit=num(a.equip.hit[t])
        local onKill=num(a.equip.kill[t])*kills(ctx,a)
        local rate=(onCrit+onHit)*a.hits+onKill
        if rate>0 then
            local details={}
            if onCrit>0 then details[#details+1]="crits" end
            if onHit>0 then details[#details+1]="hits" end
            if onKill>0 then details[#details+1]="kills" end
            add(ctx,t,a,rate,a.name.." ("..table.concat(details," + ")..")")
        end
    end
    local riposte=num(k.consume_parry_debuff_on_hit_to_gain_X_frenzy_charges)
    if riposte>0 then
        if a.equip.parry then
            add(ctx,"Frenzy",a,riposte*a.hits,a.name.." + Greentusk + Frenzied Riposte")
        elseif ctx.input.conditionParriedRecently and ctx.parry then
            local cycle=1/a.hits+1/ctx.parry.speed
            add(ctx,"Frenzy",a,riposte/cycle,"Parry then "..a.name,
                (ctx.parry.mana+a.mana/a.hit)/cycle,(ctx.parry.life+a.life/a.hit)/cycle,0)
        end
    end
    local stun=a.buildup.HeavyStun
    if stun then
        -- Enduring Impact can exceed 100% against a unique target.
        local power=ctx.mapping and 1 or 20
        local impact=power*num(k["surpassing_chance_x%_to_gain_endurance_charge_per_monster_power_on_heavy_stun"])/100
        local stunCharge=num(k.skill_grant_X_endurance_charges_against_normal_and_magic_monsters)
        if not ctx.mapping then
            stunCharge=num(k.skill_grant_X_endurance_charges_against_unique_monsters)
        end
        if impact>0 or stunCharge>0 then
            add(ctx,"Endurance",a,(impact+stunCharge)/stun,a.name.." heavy stuns ("..power.." monster power)")
        end
        add(ctx,"Power",a,chance(k["wing_blast_chance_to_gain_power_charge_on_stun_%"])/stun,a.name.." stuns")
    end
    for _,t in ipairs({"Power","Frenzy"}) do
        local reward=num(k["skill_grant_X_"..t:lower().."_charges_against_normal_and_magic_monsters"])
        if reward>0 then add(ctx,t,a,reward*kills(ctx,a),a.name.." (normal kills)") end
    end
end

local function comboSource(ctx,a)
    if not a.keys["chance_%_to_gain_a_power_charge_per_combo_spent"] then return end
    -- In the 1.0 data the stat key still says "per combo" but the gem
    -- grants one charge on expending Combo, irrespective of the amount.
    local n=max(api.gate(a.keys),min(num(ctx.input.multiplierCombo),num(a.keys.skill_maximum_number_of_combo_stacks)))
    if n==0 and num(a.keys.skill_maximum_number_of_combo_stacks)>0 then n=1 end
    if n<=0 then return end
    for _,builder in ipairs(ctx.builders) do
        if builder.id~=a.id and (builder.set==a.set or ctx.crossSet) then
            local cycle=1/a.speed+n/builder.rate
            add(ctx,"Power",a,1/cycle,builder.name.." then "..a.name.." + Ailith's Chimes",
                (a.mana+builder.mana*n)/cycle,(a.life+builder.life*n)/cycle,0)
        end
    end
end

local function ritual(ctx,a)
    local k=a.keys
    local trigger=num(k.melee_kill_invocation_gain_X_centienergy_per_monster_power_on_melee_kill)
    local meta=a.primary and a.primary~=a.ge and a.primary.name~=a.name
    if meta and trigger==0 then return end -- other meta skills require verified trigger data
    local energy=trigger/100*(1+num(k["energy_generated_+%"])/100)
    local cast=num(a.ge.castTime)
    local cost=cast>0 and cast*100 or 100
    local duration=a.duration>0 and a.duration or num(k.base_skill_effect_duration)/1000
    local maxRate=num(k.ritual_of_power_maximum_number_of_rituals)/max(.001,duration)
    if maxRate<=0 then return end
    local corpses=ctx.opts.Corpses
    if corpses==0 then return end
    if not meta and corpses and corpses>0 then
        local casts=min(maxRate,corpses,a.speed)
        add(ctx,"Power",a,casts,"Profane Ritual (available corpses)",a.mana*casts,a.life*casts,0,duration)
    end
    if not ctx.mapping then return end
    for _,x in ipairs(ctx.hits) do
        local kill=kills(ctx,x)
        if kill>0 and (not meta or x.melee) and x.set==a.set then
            local perActivation=meta and max(1,ceil(cost/max(energy,.001))) or 1
            local cycle=perActivation/kill+(not meta and 1/a.speed or 0)
            local casts=min(1/cycle,corpses or math.huge,maxRate)
            local attacks=perActivation*x.speed/kill
            local source=meta and "Reaper's Invocation + Profane Ritual" or "Profane Ritual"
            add(ctx,"Power",a,casts,x.name.." kills, "..source,
                (a.mana+attacks*x.mana)*casts,(a.life+attacks*x.life)*casts,meta and x.id or 0,duration)
        end
    end
end
local function secondary(ctx,a)
    local k=a.keys
    local combat=num(k.skill_combat_frenzy_x_ms_cooldown)/1000
    if combat>0 then
        for _,x in ipairs(ctx.hits) do
            if a.set==x.set then
                for _,kind in ipairs({"Freeze","Electrocute","Pin"}) do
                    local period=x.buildup[kind]
                    if period then
                        add(ctx,"Frenzy",a,1/max(period,combat),x.name.." "..kind.." + Combat Frenzy",
                            x.mana*x.speed,x.life*x.speed,x.id)
                    end
                end
            end
        end
    end
    if k.ritual_of_power_maximum_number_of_rituals then ritual(ctx,a) end
    if k.base_consume_enemy_shock_on_hit and a.name=="Siphoning Strike" and a.hits>0 then
        for _,x in ipairs(ctx.hits) do
            if x.id~=a.id and x.set==a.set and x.shock>0 then
                local attempts=1/(x.hit*x.shock)
                local time=attempts/x.speed+1/a.hits
                add(ctx,"Power",a,1/time,x.name.." shocks then "..a.name,
                    (x.mana*attempts+a.mana/a.hit)/time,(x.life*attempts+a.life/a.hit)/time,0)
            end
        end
    end
    comboSource(ctx,a)
end

local function selectSources(ctx)
    ctx.auto={}
    for _,t in ipairs(types) do
        local timed=num(ctx.income[t])
        local passive=timed-ctx.drain
        local best={rate=max(0,passive),name=timed>0 and "Timed gain" or nil}
        local bestSpeed=best.rate
        for _,a in ipairs(ctx.choices[t]) do
            local perSecond=a.gross
            for _,resource in ipairs({"Mana","Life"}) do
                local cost=a[resource:lower()]
                local recovery=ctx.opts[resource] or ctx.recovery[resource]
                if recovery~=nil and cost>0 then perSecond=min(perSecond,a.gross*max(0,recovery)/cost) end
            end
            local speed=max(0,perSecond+passive)
            if speed>bestSpeed then
                bestSpeed=speed
                best={rate=speed,name=a.name,work=a,passive=passive}
            end
        end
        ctx.auto[t]=best
    end
    local fastest
    for _,builder in ipairs(ctx.builders) do
        if not fastest or builder.sustained>fastest.sustained then fastest=builder end
    end
    ctx.auto.Combo={rate=fastest and fastest.sustained or 0,name=fastest and fastest.name}
end

function flow.prepare(ctx,b,calc)
    local cfg=ctx.input
    local mode=ctx.opts.scenario
    ctx.mapping=mode=="map" or (mode~="boss" and
        (cfg.enemyIsBoss=="None" or num(cfg.multiplierKilledRecently)>0 or cfg.conditionKilledRecently==true))
    ctx.scenario=ctx.mapping and "Mapping" or "Boss"
    if cfg.multiplierKilledRecently~=nil then ctx.kills=max(0,num(cfg.multiplierKilledRecently)/4) end
    ctx.constants=b.data and b.data.gameConstants or {}
    ctx.choices={Power={},Frenzy={},Endurance={}}
    ctx.hits,ctx.equipment={},{}
    local groups=b.skillsTab.socketGroupList
    local actors={}
    local main=b.calcsTab and b.calcsTab.mainOutput or {}
    ctx.recovery={Mana=main.ManaRegenRecovery or main.ManaRegen,Life=main.LifeRegenRecovery or main.LifeRegen}
    for i,g in ipairs(groups) do
        local ge=active(g)
        local set=assigned(g,ctx.set)
        if ge and enabled(g) and set and i~=ctx.main then
            local k=stats(g)
            local same=set==ctx.set
            local drain=num(k.consume_frenzy_power_and_endurance_charge_every_x_ms)
            if drain>0 and same then ctx.drain=ctx.drain+1000/drain end
            local strike=api.usableStrike(ge,k)
            local independent=unconditional(k,ge) and tag(ge,"Hit") and
                (tag(ge,"Attack") or tag(ge,"Spell") or tag(ge,"Strike"))
            local special=k.skill_combat_frenzy_x_ms_cooldown or k.ritual_of_power_maximum_number_of_rituals
                or k["chance_%_to_gain_a_power_charge_per_combo_spent"] or k.consume_parry_debuff_on_hit_to_gain_X_frenzy_charges
                or k.base_skill_applies_parry or k.base_consume_enemy_shock_on_hit or k.skill_grant_X_power_charges_against_normal_and_magic_monsters
                or k.skill_grant_X_frenzy_charges_against_normal_and_magic_monsters
            if strike or independent or special then
                local ok,o=pcall(calc,{mainSocketGroup=i},false)
                ctx.equipment[set]=ctx.equipment[set] or equipment(ctx,set)
                local a=ok and o and actor(ctx,g,i,set,ge,k,o)
                if a then
                    actors[#actors+1]=a
                    if k.base_skill_applies_parry then ctx.parry=a end
                    if independent and a.hits>0 then ctx.hits[#ctx.hits+1]=a end
                    if strike and unconditional(k,ge) and (same or ctx.crossSet) and a.hits>0 and a.cd<6 then
                        local gain=a.hit*(1+a.equip.combo+chance(k["additional_combo_gain_chance_%"]))
                        local rate=a.speed*gain
                        if rate>1/6 then
                            ctx.builders[#ctx.builders+1]={id=i,set=set,name=a.name,rate=rate,
                                sustained=a.sustain*gain/a.hit,mana=a.mana/gain,life=a.life/gain}
                        end
                    end
                end
            end
        end
    end
    for _,a in ipairs(actors) do
        if a.hits>0 and (tag(a.ge,"Hit") or tag(a.ge,"Strike")) and unconditional(a.keys,a.ge) then perHit(ctx,a) end
        secondary(ctx,a)
    end
    selectSources(ctx)
end
return flow
