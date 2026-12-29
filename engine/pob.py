"""Small LuaJIT host for the native Windows PoB 2 runtime."""
import ctypes as c
import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
POB = Path(os.getenv('POB2_DIR') or Path(os.environ["APPDATA"]) / "Path of Building Community (PoE2)")

class Runtime:
    def __init__(self):
        if not (POB / 'lua51.dll').is_file() or not (POB / 'Modules/Calcs.lua').is_file():
            raise RuntimeError("Install Path of Building Community (PoE2) or set POB2_DIR to its installation folder.")
        self.dll_dir = os.add_dll_directory(str(POB))
        os.chdir(POB)
        lib = self.lib = c.CDLL(str(POB / 'lua51.dll'))
        def function(name, restype, *types):
            f = getattr(lib, 'lua' + name)
            f.restype, f.argtypes = restype, types
            return f
        P, S, I = c.c_void_p, c.c_char_p, c.c_int
        self.L = function('L_newstate', P)()
        function('L_openlibs', None, P)(self.L)
        self.load = function('L_loadstring', I, P, S)
        self.call = function('_pcall', I, P, I, I, I)
        self.read = function('_tolstring', S, P, I, P)
        self.pop = function('_settop', None, P, I)
        self.push = function('_pushlstring', S, P, S, c.c_size_t)
        self.close = function('_close', None, P)
        self.run('root = ...; dofile(root.."/host.lua")', HERE.as_posix())

    def run(self, code, *args):
        L = self.L
        try:
            status = self.load(L, code.encode())
            if not status:
                for a in args:
                    b = a.encode('utf-8')
                    self.push(L, b, len(b))
                status = self.call(L, len(args), 1, 0)
            result = (self.read(L, -1, None) or b'').decode('utf-8', 'replace')
            if status:
                raise RuntimeError(result)
            return result
        finally:
            self.pop(L, 0)

    def request(self, req):
        return json.loads(self.run('return dispatch(...)', json.dumps(req, ensure_ascii=False)))

    def monitor(self, callback):
        # Lua's global table is at LUA_GLOBALSINDEX in the installed 5.1 ABI.
        P, I = c.c_void_p, c.c_int
        self.lib.lua_tointeger.argtypes = [P, I]
        self.lib.lua_tointeger.restype = c.c_ssize_t
        self.lib.lua_pushcclosure.argtypes = [P, P, I]
        self.lib.lua_setfield.argtypes = [P, I, c.c_char_p]
        @c.CFUNCTYPE(I, P)
        def report(state):
            callback(self.lib.lua_tointeger(state, 1))
            return 0
        self.report = report
        self.lib.lua_pushcclosure(self.L, report, 0)
        self.lib.lua_setfield(self.L, -10002, b"progress")

    def shutdown(self):
        if self.L:
            self.close(self.L)
            self.L = None
            self.dll_dir.close()

