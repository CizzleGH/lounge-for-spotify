# Lounge for Spotify

A controller-friendly Windows client for the [Spotify web player](https://open.spotify.com/), inspired by [Spotify's big-screen interface](https://newsroom.spotify.com/2023-11-09/find-your-favorite-audio-more-easily-with-the-redesigned-spotify-on-tv-experience/).

**Preview build.** Download the Windows x64 executable from [Releases](https://github.com/CizzleGH/lounge-for-spotify/releases) and run it from a writable folder. It requires an internet connection and [Microsoft Edge WebView2](https://developer.microsoft.com/microsoft-edge/webview2/).

## Listening from your couch

Browse shelves of real Spotify recommendations or use Search to enter a name with your controller. When Spotify exposes the current track, select Now Playing for larger artwork and playback controls. Choose Dim screen to reduce visual distraction. Up next and Lyrics use the website's own controls when available.

| Action | Standard gamepad | Keyboard |
| --- | --- | --- |
| Move | D-pad or left stick | Arrow keys |
| Select | A | Enter |
| Go back | B | Escape |
| Now Playing | X | N |
| Search | Y | / |
| Previous or next | LB / RB | On-screen controls |
| Play or pause | View | Space |
| Settings | Menu | F10 |
| Fullscreen | Settings → Toggle fullscreen | F11 |

Use **Settings → Spotify web player** for account management or other website features. Return with **F10 → Return to Lounge**. Hardware acceleration changes apply on restart.

## Account and limitations

Spotify handles sign-in through its own pages. Lounge has no separate account server. Sign in with your regular Spotify account. Your subscription, ads, streaming rights and playback restrictions still apply. Profile data and session cookies are stored locally by WebView2 under `%LOCALAPPDATA%\LoungeForSpotify`.

Only guest browsing and search UI have been tested. Account sign-in, playback, queue and lyrics have not been verified on a signed-in account. Spotify may require a supported browser for protected playback or third-party sign-in. Use **Open in browser** if needed. Some pages fall back to the native website and may require a mouse or keyboard. Spotify can change the page structure, which may affect the controls.

This project is independent and unaffiliated with Spotify.

## Building

Install current stable Rust for Windows MSVC, Visual Studio C++ build tools and a Windows SDK. Run `./Build.ps1` from PowerShell. For tests use `cargo test --locked --features github-updates` and `node --test`.

Builds compiled with `-GitHubUpdates` check this repository's latest stable release at startup. The updater checks the EXE size and SHA-256 digest before replacement. Restart Lounge to apply an update. Prereleases are excluded from the stable channel. Set `LOUNGE_DISABLE_UPDATES=1` before launch to disable checks.
