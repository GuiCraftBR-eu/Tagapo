<p align="right">
  <a href="README.md"><img src="docs/readme/portugues.svg" width="194" height="34" alt="Ler em português"></a>
</p>

<div align="center">

<h1><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/tagapo.svg">
  <img src="assets/tagapo-light.svg" width="330" alt="Tagapo">
</picture></h1>

**Twitch, YouTube, and Kick in one chat.**

[Download the latest release][latest] · [Getting started](#getting-started) · [Browser extension](#browser-chat) · [OBS Studio](#obs-studio) · [Shortcuts](#keyboard-shortcuts)

</div>

> **Repository move** — Install 3.0.1 in the app and restart OBS after the dock updates. On Linux, rerun the new installer once. [Read the 24-hour migration instructions](https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/tag/v3.0.1).
>
> For a fresh install, use the **Tagapo** downloads below. The files with the old name on the release page let earlier versions update automatically.

Give each channel its own tab, split the window into panes, or combine messages from a creator streaming on several platforms. In a mixed chat, you choose which channel receives your reply.

The desktop app is available in English and Brazilian Portuguese. To replace the chat on a single site, you only need **the browser extension**.

## Download and install

| Platform | [Version 3.0.1][release] | Installation |
| --- | --- | --- |
| Windows 11 · 64-bit | [Portable app][windows] | Extract the entire ZIP. Run `Tagapo.exe` from the extracted folder. |
| Linux · x86_64 | [Flatpak installer][installer] | Install Flatpak and Python 3. In your download folder, run `python3 Tagapo-Flatpak-Install.py --app`. |
| Firefox | [Signed extension][firefox] | Open the `.xpi` file in Firefox and confirm the installation. The extension updates automatically. |
| Chrome or Edge | [Source ZIP][source] | Extract the ZIP. Open your browser’s Extensions page, enable developer mode, choose **Load unpacked**, and select the `browser-extension` folder. |
| OBS Studio 33 or later | [Windows plugin][obs-windows] · [Linux installer][installer] | Follow the [OBS setup instructions](#obs-studio) before opening the dock. |

**Already using the desktop app?** To find the extension folder for Chrome or Edge, open **+ → Browser extension setup… → Extension folder** in the app. Reload the unpacked extension in your browser after each update.

On Windows, click the green arrow in the top bar when an update is available. The [release page][release] lists the downloads and their SHA-256 checksums.

<details>
<summary>Manual installation, updates, and migration on Linux</summary>

Run the installer without `sudo` to enable automatic updates through your user’s systemd service. If you install the [Flatpak package][flatpak] manually, you’ll need to manage updates yourself.

When you switch from the native Linux package, the installer keeps your original profile and copies your settings if you don’t already have a Flatpak profile. Sign in to your accounts again. You need a compatible keyring service to save your sign-ins.

[Linux installation and update guide](docs/FLATPAK-LINUX.en.md)

</details>

## Getting started

1. Press `Ctrl+T` or click **+**. Paste a stream link or choose a platform and enter a channel name. For YouTube, enter a handle such as `@LofiGirl`, or paste a video link to open a specific broadcast.
2. Choose **Separate tabs**, **Side by side**, **Stacked**, or **Mixed feed**. If the app suggests live channels with similar names, check that they belong to the same creator before combining them.
3. To send messages from the desktop app, sign in under **Settings → Accounts**. In a mixed chat, check the channel next to the message box before pressing `Enter`.

> **Each channel keeps its own draft.** Start a reply on Twitch, switch to YouTube, then return to Twitch. Your text, cursor position, and reply target are right where you left them. Both the desktop app and the extension keep drafts and sent messages separate by channel while the pane stays open.

### Everyday controls

- Hover over an **emote or badge** to enlarge it. The app supports native emotes, 7TV, and BetterTTV.
- Click a name to see the user’s **profile and recent messages**. Right-click a message to reply or mention its author.
- Right-click the stream title and select **Recent activity** to see subscriptions, memberships, Bits, and other contributions received while connected. Expand a group of gifted subscriptions to see the recipients when that information is available.
- To **moderate**, hold `Ctrl` and right-click a message. Type `/` and press `Tab` to see available commands. What you can do depends on your channel role and account permissions.
- Right-click the tab, choose **Open on phone**, and scan the QR code. Connect both devices to the same trusted local network.

## Browser chat

Open a live stream or a recording with chat replay and click **Tagapo** in the chat panel. To switch back, choose **Website chat** from the panel menu.

- **Automatic replacement** — Click the extension icon and enable **Automatically replace live chat and VOD replay**.
- **Pause on hover** — Move the pointer over messages to pause scrolling. To change this behavior, open **Appearance** in the chat menu.
- **Sending messages** — The extension uses the account you’re signed in with on the website. You can chat on YouTube in the browser without setting up API access in the desktop app.
- **Replay in the desktop app** — Play the recording in your browser and select it from the app’s **+** menu. Chat follows playback and is read-only.

### Combine channels in the browser

1. In the desktop app, open **+ → Browser extension setup…**. Choose **Pair browser chat…**, then **Generate and copy code**.
2. Click the extension icon in your browser. Expand **Pair desktop for mixed chats**, paste the code, and click **Save pairing code**.
3. Keep the desktop app open. In the stream’s chat menu, select **Mixed chats** if it appears. Open **Live channels** to review the automatic suggestions and click **Link** for each channel you want to include.

To send messages to a linked channel, keep its stream open in a browser tab. Choose **This site only** to return to the current page’s chat.

### Polls and predictions

With the extension installed and the stream open in your browser, you can view pinned messages and vote in Twitch, YouTube, and Kick polls from the desktop app. On Twitch, you can also follow Hype Trains and use Channel Points in predictions. To vote or make a prediction, sign in on the website and complete any confirmations the platform requests.

## OBS Studio

The dock brings your channels’ chats together in OBS Studio 33 or later.

- **Windows** — Close OBS, extract the [plugin ZIP][obs-windows], and place the `yt-chatterino-obs` folder in `%PROGRAMDATA%\obs-studio\plugins`. For portable OBS, use the `plugins` folder inside that installation.
- **Linux** — Install OBS Studio from Flathub. From the folder containing the [installer][installer], run `python3 Tagapo-Flatpak-Install.py --obs`. To install both the app and the plugin, use `--both` instead of `--obs`. The plugin requires the Flatpak edition of OBS.

Open OBS and select **Docks → Tagapo**. Sign in under **Settings → Accounts** inside the dock. The dock and the standalone app store sign-ins separately. YouTube chat appears when your channel is live.

## Keyboard shortcuts

| Desktop app and extension | Action |
| --- | --- |
| `Ctrl+F` | Search the focused chat for text, names, `@usernames`, or emote codes |
| `Enter` / `Shift+Enter` | Go to the next or previous match while the search field has focus |
| `Esc` | Close search |
| `Tab` | Complete emotes or mentions |
| `↑` / `↓` | Recall sent messages for the selected channel and return to your draft. When suggestions are open, the arrows move through the list |

| Desktop app only | Action |
| --- | --- |
| `Ctrl+Shift+F` | Search all chats |
| `Ctrl+Alt+M` | Add channels to a mixed chat |
| `Ctrl+K` | Switch quickly between chats |
| `F5` / `Ctrl+F5` | Reload emotes or reconnect the channels in the current pane |

In the browser, **Search messages** covers the last 250 displayed messages, including replays. The desktop app searches the history retained in the pane.

Click the **funnel** beside the search field or type filters before your search phrase. To find a link Ana shared on Twitch, try `from:ana on:twitch has:link`. To find YouTube alerts that mention members, try `on:youtube is:alert member`. Use an exact username with `from:`, with or without the `@`. The platform options are `on:twitch`, `on:youtube`, and `on:kick`.

## Frequently asked questions

**Do I need an API key to read YouTube chat?**

You can usually read public chat without an account or API key. Sending messages and moderating in the desktop app use the official YouTube API and count against your quota. If Google limits public chat access, enable **Official API fallback (uses quota)** in the channel menu. Reading through the API also counts against your quota.

**Google shows error 403 when I sign in. What can I do?**

If your OAuth project is in testing, add the Google account you’re using to the project’s test users. See the [Google sign-in guide](docs/GOOGLE-LOGIN.en.md).

**Why can’t I see the Tagapo button on the page?**

Open the website’s chat and check that it loads. The button appears only when the site offers a compatible chat or replay. In Chrome and Edge, reload the extension and the page after an update.

**Why is some chat history missing?**

Recent Twitch history depends on an external service. Kick chat uses an unofficial public interface, so changes to the site can interrupt it.

When you [report a problem][issues], include your Tagapo version, operating system, streaming platform, and steps to reproduce the issue. Keep tokens, pairing codes, and credential files private.

## Documentation and licenses

[Build instructions](docs/BUILDING.md) · [Release notes][releases] · [Changelog](CHANGELOG.md) · [Licenses and notices](Licenses/NOTICE.txt)

Tagapo is an independent project inspired by Chatterino. It has no official affiliation with YouTube, Google, Twitch, Amazon, Kick, or the Chatterino team. Third-party trademarks and content belong to their respective owners.

[latest]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/latest
[release]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/tag/v3.0.1
[windows]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.1/Tagapo-Windows11-3.0.1.zip
[installer]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.1/Tagapo-Flatpak-Install.py
[flatpak]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.1/Tagapo-Linux-3.0.1.flatpak
[firefox]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.1/Tagapo-Firefox-3.0.0.xpi
[source]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.1/Tagapo-Cpp-Source-3.0.1.zip
[obs-windows]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/download/v3.0.1/Tagapo-OBS-Windows-3.0.1.zip
[issues]: https://github.com/GuiCraftBR-eu/YT-Chatterino/issues
[releases]: https://github.com/GuiCraftBR-eu/YT-Chatterino/releases
