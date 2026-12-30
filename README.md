# Compass for Exiled Exchange 2

[**Download Compass for Windows x64**](https://github.com/Deluzii/Compass-EE2/releases/latest/download/Compass-EE2-Windows.zip) · [Release history](https://github.com/Deluzii/Compass-EE2/releases) · [Setup guide](share/README.txt)

An unofficial Path of Exile 2 overlay for Exiled Exchange 2. Compare a drop with a saved Path of Building plan, follow the campaign, or use the stash and profit tools without a build.

## Install

1. Install [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2) for your Windows user. Launch it once, select your league, then quit EE2 from the tray.
2. Extract **Compass-EE2-Windows.zip** and run **Install.cmd**. The package includes a Python runtime.
3. Reopen EE2. In game, open the overlay with **Shift + Space** or your configured key. Choose **Compass → Setup**.
4. Select your own PoB 2 plan or start without a build. Choose **Get started**.

Tested with English EE2 1.0.104 and Path of Building Community (PoE2) 0.28.1 on 64-bit Windows. The standalone [PoB Optimizer](https://github.com/Deluzii/Compass-PoB2) is optional. This extension modifies EE2's local application archive and keeps a backup. The optional loot filter lives in Documents. Compass leaves PoE 2's installation, filter selection and PoB saves alone.

## What you can do

| Tab | What it does |
| --- | --- |
| Build | Compare a separate character import with a saved plan. Check skills, gear, passives, upcoming unlocks and campaign rewards. |
| Stash | Run your favorite search or browse Waystones, Tablets and Dump tab presets. Edit your search and optionally bind F3. |
| Loot | Follow local filter changes and estimate visible drops. Expand the reader settings or add a missed item when needed. |
| Profit | Check session totals and your last three entries. Expand Earlier entries for the rest. |
| Setup | Choose a build and Atlas goal, opt in to the local filter, or expand On-screen guides, Price checks or Updates. |

**F6** hides or shows Compass. Prices and trade searches use EE2's selected league. Screen reading starts off. Passive checks may use game frames on enabled inputs. Optional loot tracking repeatedly reads visible labels with Windows OCR. Review the current game rules before enabling these options. You can leave them disabled.

## High Endgame local filter

For **T15+ trade maps** only. This strict preset hides ordinary Waystones below T15, most unidentified equipment below Tier 5 and Tier 5 Uncut Support Gems. It highlights boss access items, tablets, Logbooks, high-level trials and level 20 uncut skill and spirit gems.

1. In **Compass → Setup**, turn on **High Endgame Local**. It starts off for new and existing players.
2. In PoE 2, choose **Options → Game → Item Filter → Compass High Endgame Local** once. If the list is stale, check again at the next login.
3. Match the league in EE2 to the league saved in PoE 2. Setup shows the last price check or why an update was skipped.

The bundled snapshot is based on [Compass High Endgame](https://www.pathofexile.com/item-filter/g32O2PFE), generated with [PoE2Filter](https://poe2filter.com/). The local updater uses EE2's existing market feed while EE2 runs. No browser, sign-in, PoB plan, screen reading or extra scheduled task is needed. **Breach and Simulacrum Splinters always show**, even singles. Other supported currencies including catalysts and Liquid Emotions start at **1 chaos for the stack**. Omens are priced individually. Items without a quote use the bundled rules. Gear and unique rules stay fixed between releases. Market prices are estimates.

High Endgame Local uses colors, sizes, built-in sounds, beams and icons from the default [NeverSink 6 Uber Plus](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2) style. Compass controls visibility. Items without an exact style use a matching category or value tier. Splinter alerts change at 2, 4, 8 and 20. The style is bundled and works offline without a NeverSink subscription. The snapshot is credited under the MIT license in [uber-plus.cjs](uber-plus.cjs).

The file changes only when the rules change. The game picks them up on its next filter load. For an immediate reload, use the in-game refresh icon or **/reloaditemfilter**. You can assign that command to a key in EE2 and enable reminders in Setup. [GGG's macro policy](https://www.pathofexile.com/developer/docs) requires a manual input for the command.

Turning the switch off stops local updates and leaves the file in place. For custom edits, make a copy under another name. Compass pauses on conflicting edits and keeps the previous version in `%LOCALAPPDATA%\Compass-EE2\high-endgame.previous.filter`. The separate online subscription keeps its own update schedule.

## Automatic updates

Starting with v1.32.1, an open copy of Compass can hear about a release within seconds of publication. A signed notice triggers a check on GitHub. Compass verifies the GitHub release signature and downloaded package, then briefly shows the ready version in the overlay. Keep playing for as long as you like. The update installs when you quit EE2 from the tray. Wait a few seconds and reopen EE2. Your settings carry over.

**Compass → Setup → Updates** shows your version and connection status. Both automatic updates and live notices are on by default. You can turn off live notices separately. Compass checks GitHub on startup, every 10 minutes while connected, and every 2 minutes while disconnected or with live notices off. Turning off automatic updates stops both background checks and live notices. **Check now** still works.

**Already on v1.32.0?** Use **Check now** once or wait for the next startup or six-hour check. Quit and reopen EE2 after the update is ready. Earlier versions need the current installer once.

Live notices use one public [ntfy.sh channel](https://docs.ntfy.sh/privacy/). The relay sees the connection's IP address and public release information. Compass sends it no build, character, account or device ID. All update downloads come from GitHub.

Builds, imports and logs stay on your PC. GitHub receives ordinary download requests for release metadata and packages. EE2 continues to handle its own network services. Trade links include the selected filters.

## Remove

Quit EE2 from the tray and run **Uninstall.cmd** from the extracted package. It restores the backed-up application archive and retains your local Compass preferences. See [the guide](share/README.txt) for compatibility and recovery.

## Development and releases

Run the JavaScript tests with Node.js using the commands in the [release workflow](.github/workflows/release.yml). To build locally on Windows, install Python 3.12, the Windows SDK and .NET Framework 4.8 developer tools. Run the following from the repository root.

~~~powershell
python -B compile_reader.py --package
python -I -B share/build.py --fetch
~~~

Pinned inputs are checked before packaging. A push to main runs the tests and creates a versioned installer, incremental package and signed manifest. Release signing runs in the stable GitHub environment. Only the public verification key is in this repository. Source and dependency changes should be reviewed before merging into main.

See [Path of Building Community attribution](engine/vendor/LICENSE.md). Runtime and dependency licenses are included in the Windows package.
