# Google TV screensaver

A screensaver for a Google TV Streamer (4K) or another Android TV device. It is a system `DreamService`. When the device is idle, Android starts it and it loads the screensaver page that is already running from the Home Assistant add-on, full screen, in a WebView. There is no second viewer and no browser chrome.

The page address is not in the app. The first time you open HA Screensaver, type the same address the tablets use, then select Save. The device keeps that address. A missing `http://` is added. Any other scheme is rejected. `http://<home-assistant-host>:8787/` is the page. Adding `?tablet=` uses a separate saved layout, the same way the page already does.

Landscape and portrait both follow the television. The page chooses its own layout from the window size.

The add-on is unchanged.

## APK

The debug build is [ha-screensaver-debug.apk](ha-screensaver-debug.apk) in this folder.

On GitHub that file is:

https://github.com/jeffchampagne/ha_screensaver/raw/main/tv/ha-screensaver-debug.apk

It is signed with `keystore/debug.keystore` (the usual debug passwords). A later build has to use that same key or the Streamer will refuse the update until this app is uninstalled.

## Install

Developer options have to be on before the Streamer will install an APK from outside the Play Store, and before a computer can select this screensaver.

1. From the home screen, open Settings (the gear at the top right).
2. Select System, then About.
3. Select Android TV OS build seven times, until the television says you are now a developer.

### From a computer

Install [platform-tools](https://developer.android.com/tools/releases/platform-tools) so you have `adb`. On the Streamer, open Settings, System, Developer options, and turn on USB debugging. Note the address under Settings, Network & Internet.

```bash
adb connect <streamer-address>
adb install ha-screensaver-debug.apk
```

Accept the debugging prompt on the television. On Android 14 the Streamer may offer Wireless debugging instead. Open that, choose Pair device with pairing code, then `adb pair <pair-address> <code>` and `adb connect` to the address shown on the Wireless debugging screen.

### From the television

1. Install Downloader by AFTVnews from the Play Store.
2. In Downloader, enter the APK address above and download it.
3. When Android asks about the install, select Settings.
4. On Install unknown apps, set Downloader to Allowed. On some builds that screen is Settings, Apps, Security & restrictions, Install unknown apps.
5. Select Install. If Play Protect blocks it, select Details, then Install anyway.

## Enter the page address

1. From the home screen, open Apps and select HA Screensaver.
2. If it is not on that row: Settings, Apps, See all apps, HA Screensaver, Open.
3. Type the page address. Select Save.

The address stays on the device. Open the app again to change it.

## Set it as the screensaver

### Android TV that still has a screensaver list

Nvidia Shield and older Android TV builds list every installed dream.

1. Settings
2. Device Preferences
3. Screen saver
4. HA Screensaver

You can also open HA Screensaver and select System screensaver settings, which asks Android for that same list. If the device has the list, pick HA Screensaver there.

### Google TV Streamer

Settings, System, Ambient mode, Source only lists Google Photos, Art gallery, and Experimental. A sideloaded dream is not in that list. This has been the case on Google TV since 2023, including the Streamer, and it was still true in late 2026.

The Streamer still runs whichever dream is stored in the system screensaver setting. After the app is installed, from the same `adb` connection:

```bash
adb shell settings put secure screensaver_components com.jeffchampagne.screensaver/.ScreensaverDream
adb shell settings get secure screensaver_components
```

The second command should print:

```text
com.jeffchampagne.screensaver/.ScreensaverDream
```

Leave the television idle. It starts this screensaver on the same wait Ambient mode was already using. A remote button leaves it.

That setting survives a reboot. A system update can put Ambient mode back. Run the command again if that happens.

To restore Ambient mode:

```bash
adb shell settings put secure screensaver_components com.google.android.apps.tv.dreamx/.service.Backdrop
```

If the screensaver never starts, check these and do not set the timeout below six minutes. A shorter timeout is ignored on current Google TV, and the screensaver then never starts.

```bash
adb shell settings get secure screensaver_enabled
adb shell settings get system screen_off_timeout
```

`screensaver_enabled` should be `1`. If it is `0`:

```bash
adb shell settings put secure screensaver_enabled 1
```

`screen_off_timeout` is milliseconds. `360000` is six minutes, which is the shortest value current Google TV will honor.

## Rebuild

From `tv/`, with JDK 17 and an Android SDK that has platform 34 and build-tools 34:

```bash
export ANDROID_HOME=/opt/android-sdk
./gradlew assembleDebug testDebugUnitTest
```

The new APK is `app/build/outputs/apk/debug/app-debug.apk`. Copy it over `ha-screensaver-debug.apk` if you want the copy in this folder to match.
