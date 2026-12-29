# Compass for Exiled Exchange 2

[**Download Compass for Windows x64**](https://github.com/Deluzii/Compass-EE2/releases/latest/download/Compass-EE2-Windows.zip) · [Release history](https://github.com/Deluzii/Compass-EE2/releases) · [Setup guide](share/README.txt)

An unofficial Path of Exile 2 overlay for Exiled Exchange 2. Compare a drop with a saved Path of Building plan, follow the campaign, or use the stash and profit tools without a build.

## Install

1. Install [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2) for your Windows user. Launch it once, select your league, then quit EE2 from the tray.
2. Extract **Compass-EE2-Windows.zip** and run **Install.cmd**. The package includes a Python runtime.
3. Reopen EE2. In game, open the overlay with **Shift + Space** or your configured key. Choose **Compass → Setup**.
4. Select your own PoB 2 plan or start without a build. Choose **Get started**.

Tested with English EE2 1.0.104 and Path of Building Community (PoE2) 0.28.1 on 64-bit Windows. The standalone [PoB Optimizer](https://github.com/Deluzii/Compass-PoB2) is optional. This extension modifies EE2's local application archive and keeps a backup. It leaves game files and PoB saves alone.

## What you can do

| Tab | What it does |
| --- | --- |
| Build | Compare a separate character import with a saved plan. Check skills, gear, passives, upcoming unlocks and campaign rewards. |
| Stash | Search the visible tab with a preset or your own text. Pin a favorite and optionally bind F3. |
| Loot | Follow local filter changes and optionally estimate visible drops. |
| Profit | Log loot and costs separately and compare session totals. |
| Setup | Choose a plan, Atlas goal, price-check behavior, HUD and update preferences. |

**F6** hides or shows Compass. Prices and trade searches use EE2's selected league. Screen reading starts off. Passive checks may use game frames on enabled inputs. Optional loot tracking repeatedly reads visible labels with Windows OCR. Review the current game rules before enabling these options. You can leave them disabled.

## Automatic updates

Starting with v1.32.1, an open copy of Compass can hear about a release within seconds of publication. A signed notice triggers a check on GitHub. Compass verifies the GitHub release signature and downloaded package, then briefly shows the ready version in the overlay. Keep playing for as long as you like. The update installs when you quit EE2 from the tray. Wait a few seconds and reopen EE2. Your settings carry over.

**Compass → Setup** shows your version and connection status. Both automatic updates and live notices are on by default. You can turn off live notices separately. Compass checks GitHub on startup, every 10 minutes while connected, and every 2 minutes while disconnected or with live notices off. Turning off automatic updates stops both background checks and live notices. **Check now** still works.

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
