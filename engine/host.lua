-- Windowless adapter for the PoB 2 runtime and its SimpleGraphic test interface.
package.path = "./lua/?.lua;./lua/?/init.lua;./?.lua"
package.cpath = "./?.dll"
dofile(root.."/vendor/_SimpleGraphic.def.lua")
__callbackTable__ = {}
arg = {}
function ConPrintf() end
function GetUserPath() return root.."/.isolated" end
function GetScriptPath() return GetUserPath() end
function GetRuntimePath() return GetUserPath() end
local originalRequire = require
function require(name)
    if name == "lcurl.safe" then return end
    return originalRequire(name)
end

-- Keep the native program's file operations read-only during analysis.
local open = io.open
function io.open(file, mode, ...)
    if (mode and mode:find("[wa+]")) or file == "first.run" then return nil end
    return open(file,mode,...)
end
os.remove, os.rename, os.execute, io.popen = nil, nil, nil, nil
dofile("Launch.lua")
function launch:CheckForUpdate() end
function launch:ShowErrMsg(fmt, ...) error(string.format(fmt, ...), 2) end
launch:OnInit()
launch:OnFrame()
app = assert(launch.main)
b = assert(app.modes.BUILD)
json = require("dkjson")

function recalc()
    b.buildFlag = true
    launch:OnFrame()
    assert(b.calcsTab and b.calcsTab.mainOutput, "PoB could not calculate this build.")
    return b.calcsTab.mainOutput
end
function importBuild(text)
    if GlobalCache and GlobalCache.cachedData then wipeGlobalCache() end
    if text:match("^%s*{") then
        local info = assert(json.decode(text))
        info = info.character or info
        app:SetMode("BUILD", false, info.name or "Character")
        launch:OnFrame()
        b.importTab:ImportItemsAndSkills(info)
        b.importTab:ImportPassiveTreeAndJewels(info)
        recalc()
    else
        app:SetMode("BUILD", false, "Optimizer", text)
        launch:OnFrame()
    end
    return recalc()
end


function progress() end
dofile(root.."/engine.lua")
