<p align="right">
  <a href="FLATPAK-LINUX.md"><img src="readme/portugues.svg" width="194" height="34" alt="Ler em português"></a>
</p>

# Install YT-Chatterino on Linux with Flatpak

You’ll need Flatpak, Python 3, and a user session managed by systemd. If you want the OBS plugin, install **OBS Studio 33 or later from Flathub** first. The plugin only works with the Flatpak edition of OBS.

Download `YT-Chatterino-Flatpak-Install.py` from the [latest GitHub release](https://github.com/GuiCraftBR-eu/YT-Chatterino/releases/latest). Open a terminal in the download folder and run **one** of these commands without `sudo`.

```sh
python3 YT-Chatterino-Flatpak-Install.py --app   # Desktop app only
python3 YT-Chatterino-Flatpak-Install.py --obs   # OBS plugin only
python3 YT-Chatterino-Flatpak-Install.py --both  # Desktop app and OBS plugin
```

The installer checks each download against the file size and SHA-256 checksum published on GitHub. It installs the selected components for your user account. YT-Chatterino distributes its Flatpak packages through GitHub. They aren’t available on Flathub.

## Migrate from a native installation

The installer copies any settings you haven’t yet migrated from the native desktop app or OBS dock. It leaves the originals in place and preserves existing Flatpak settings.

Sign in to your accounts again. The Flatpak environment stores credentials separately and needs a compatible keyring service to keep you signed in.

## Manage automatic updates

The installer enables a systemd user timer that checks for updates every six hours. Restart OBS after a plugin update to load the new version. If you install a `.flatpak` file directly, you’ll need to manage updates yourself.

### Check the timer status

```sh
systemctl --user status yt-chatterino-flatpak-update.timer
```

### Stop the timer and disable automatic checks

```sh
systemctl --user disable --now yt-chatterino-flatpak-update.timer
```
