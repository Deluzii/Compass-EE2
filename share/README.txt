COMPASS FOR EXILED EXCHANGE 2    |    WINDOWS x64

Start here

1. Install Exiled Exchange 2 for your Windows user, open it once and
   select your league. Quit EE2 from its tray icon.
2. Extract the entire ZIP into a new folder. Run Install.cmd.
3. Reopen EE2. Focus Path of Exile 2 and open the EE2 overlay with
   Shift + Space or your configured key. Choose Compass, then Setup.
4. Pick a build or leave it off. Choose an Atlas goal if you want
   tablet scores. Click Get started. You can change everything in Setup.

This unofficial extension targets English PoE 2 and EE2 1.0.104 on
64-bit Windows. It expects the per-user EE2 installation in
%LOCALAPPDATA%\Programs\Exiled Exchange 2. It includes its own runtime.
No separate Python installation or developer tools are needed.

Playing without a build

  Stash     Open the stash in game first. Run your favorite or pick a
            search under Waystones, Tablets or Dump tab. Set favorite
            search offers 19 presets or a custom line
            of up to 250 characters. F3 is optional. Existing EE2
            shortcuts take priority. The game handles the matching.
  Prices    Use your normal EE2 price check. Comparable listing searches
            and smart filters are optional. League and prices come from
            EE2. Choose a farming goal for matching tablet roll scores.
  Profit    Use + Log on a price check or enter loot and costs directly.
            The filter reminder follows the active local .filter file.
            Configure /reloaditemfilter as an EE2 chat command if desired.
  Display   F6 hides or shows Compass. Setup > On-screen guides has
            route and reward options. The game log provides area and
            level hints. Visits alone cannot confirm quest completion.

High Endgame local filter

This optional filter is for T15+ trade maps. It hides most unidentified
gear below Tier 5, ordinary Waystones below T15 and Tier 5 Uncut
Support Gems. Level 20 uncut skill and spirit gems still show. Leave it off for
leveling. Turn on High Endgame Local in Compass > Setup. The switch
starts off. Choose Compass High Endgame Local in the game's
Options > Game > Item Filter and save. Your selection stays up to you.

While EE2 is running, Compass uses its existing league prices. Priced
currency stacks show at 1 chaos or more. This includes catalysts and
Liquid Emotions. Breach and Simulacrum Splinters always show, including
singles. Omens are priced individually. Unpriced
items, gear and uniques use the bundled rules from PoE2Filter.com.
No browser or account login is needed. Match the EE2 and PoE 2 leagues.
Setup shows the last price check. Missing or stale price data leaves
the current file intact. The online subscription updates separately.

Labels and built-in alerts use the default NeverSink 6 Uber Plus style.
Compass controls which drops show. Splinter alerts change at 2, 4, 8 and
20. No separate sound files or NeverSink subscription are needed.
Style attribution and MIT license are included in uber-plus.cjs.

Changes take effect the next time PoE 2 loads the filter. To refresh
immediately use the reload icon or /reloaditemfilter in chat. You can
bind the command to a key in EE2. Reminders start off. Compass never
sends the reload command automatically.

Turning the switch off leaves the file in Documents under My Games
and Path of Exile 2. Edit a differently named copy for your own rules.
Compass pauses if the managed file is edited. A previous version is
kept at %LOCALAPPDATA%\Compass-EE2\high-endgame.previous.filter.

Using your own plan

Install Path of Building Community (PoE2) and save a build. Open Setup >
Build & Atlas and choose Reload PoB & Atlas. Pin a plan or use Auto to match
the last class from the game log and fall back to the latest save.
Select a different imported save or matching PoB import as the character
to compare. Save changes in PoB to refresh Compass. The separate PoB
Optimizer add-on is optional.

The default PoB application directory is
%APPDATA%\Path of Building Community (PoE2). For a portable installation,
set POB2_DIR to its folder and reopen EE2. Compass looks for XML files in
Documents\Path of Building (PoE2)\Builds and in the PoB Builds folder.
Ordinary saves use their active gear, skills, tree and configuration.
Level checkpoints need parallel tree, gear, skill and config sets in
ascending level order, with tree labels such as L10 and L30.

Optional features and privacy

New profiles start with screen reading off. With a build selected,
passive guidance can check a game frame on P or F7. Mouse gestures have
separate switches. Loot can optionally read visible labels repeatedly
using Windows English OCR. Results are estimates, including drops left
on the ground. Check the game's current third-party tool rules before
enabling any screen reading. You can leave these features off.

Build comparisons, log processing and image analysis run on this PC.
EE2 still handles network requests for trade, exchange data and updates.
Using a trade link sends its target filters to the trade site. No PoB
credentials are required by Compass. No personal profiles are included.

Updates and removal

Get the latest installer at
https://github.com/Deluzii/Compass-EE2/releases/latest/download/Compass-EE2-Windows.zip

Starting with v1.32.1, live notices let Compass check GitHub within seconds
of a release. It also checks on startup, every 10 minutes while connected,
and every 2 minutes when live notices are off or disconnected. Downloads
come from GitHub. Compass verifies the release signature and package before
showing a brief update notice. Most releases need only a small download.

Automatic updates and live notices start on in Compass > Setup > Updates.
You can turn off live notices separately or disable all background checks.
The public relay ntfy.sh sees your IP address and public release information.
Compass sends it no build, account, character or device ID.
See https://docs.ntfy.sh/privacy/ for details.

On v1.32.0 use Setup > Check now once, or wait for the next startup or
six-hour check. When a release is ready, quit EE2 from its tray icon and
give it a few seconds before reopening. Your game can stay open.
An EE2 application update takes priority and may defer Compass to the
following exit. Players on versions before 1.32 need this installer once.

Setup verifies EE2's layout and stores a backup before replacing its
app.asar file. Game binaries and PoB saves stay intact. EE2 updates may
change compatibility. Compass tries to restore itself after a compatible
EE2 update. If necessary, quit EE2 and rerun Install.cmd from this ZIP.
Use only a package you trust. Keep the extracted folder for removal.

To remove the extension, restore any suggested EE2 preferences you chose
in Setup, quit EE2, run Uninstall.cmd and reopen EE2. Local settings,
runtime files and backups remain in %LOCALAPPDATA%\Compass-EE2.
Keep that folder while using the extension. Existing users keep their
saved choices. The install does not publish or sync a profile.

Included software

Python 3.12.10 embeddable distribution for Windows x64
https://www.python.org/downloads/release/python-31210/
See runtime\LICENSE.txt and the included NumPy, SciPy and Pillow
distribution licenses under runtime. See engine\vendor\LICENSE.md for
Path of Building Community attribution. EE2 and PoB are separate installs.
