<p align="right">
  <a href="BUILDING.pt-BR.md"><img src="readme/portugues.svg" width="194" height="34" alt="Ler em português"></a>
</p>

# Build the native application

Open a terminal in the repository root, where you’ll find `CMakeLists.txt`. The commands below build YT-Chatterino and run the tests.

## Requirements

- CMake 3.24 or later and Ninja
- A C++20 compiler
- Qt 6.5 or later with Core, Gui, Widgets, Network, Svg, and WebSockets
- Qt Test to run the tests

You can build and run the application without Python.

## Windows

Official Windows releases use unmodified Qt 6.8.3 and MinGW GCC 13.1 x64.

1. Install Qt 6.8.3 for MinGW x64 with SVG, WebSockets, and the image format plugins (`qtimageformats`). Install MinGW 13.1 x64 as well.
2. Add the Qt and MinGW `bin` directories to `PATH`, then open PowerShell in the repository root.
3. Run the commands below. If you installed Qt elsewhere, adjust `CMAKE_PREFIX_PATH` in the first line.

```powershell
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON -DCMAKE_PREFIX_PATH=C:/Qt/6.8.3/mingw_64
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure
windeployqt --release --no-opengl-sw --no-system-d3d-compiler --dir dist/YT-Chatterino build/YT-Chatterino.exe
Copy-Item build/YT-Chatterino.exe dist/YT-Chatterino/
```

Run `dist/YT-Chatterino/YT-Chatterino.exe` to start the app. To use it on another computer, copy the entire folder with the Qt and GCC runtime DLLs and keep the plugins in their original subfolders. The executable includes the app icon and version.

Run the tests with the same Qt and compiler DLLs on `PATH`. In a headless environment, set `$env:QT_QPA_PLATFORM = "offscreen"` in PowerShell before running `ctest`.

## Linux (development build)

The first command installs dependencies on Arch Linux. On other distributions, install the equivalent packages with your package manager. The last line launches the app and requires a graphical session.

```sh
sudo pacman -S --needed base-devel cmake ninja qt6-base qt6-svg qt6-imageformats qt6-websockets libsecret ttf-dejavu
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON -DCMAKE_INSTALL_PREFIX=/usr
cmake --build build --parallel 2
QT_QPA_PLATFORM=offscreen ctest --test-dir build --output-on-failure
./build/yt-chatterino
```

Official Linux releases use Flatpak for both the app and the OBS extension. The manifests are in `packaging/flatpak/`. Before each release, CI builds both packages and checks that they start. See the [Flatpak installation and update guide](FLATPAK-LINUX.en.md).

## Test with an isolated profile

Start the app with `--profile /absolute/directory` to use a separate `.ytchatterino.json` file and a dedicated store for the profile’s encrypted credentials. Test fixtures never require real tokens. Keep private profiles and OAuth JSON files out of Git.

## Code structure

| Module | Purpose |
| --- | --- |
| `core` | Data, parsing, and settings |
| `network` | HTTP requests and images |
| `accounts` | OAuth and secure credential storage |
| `chat` | Chat sources and actions |
| `view` | Virtualized chat display and panes |
| `application` and `settings` | Application and settings windows |
| `updater` | Update verification and installation |

CMake sets `APP_VERSION` from the project version in `CMakeLists.txt`.

## Reproduce the 2.1.0 benchmark

Add `-DBUILD_BENCHMARKS=ON` to the `cmake -S . -B build` command to enable the optional `chatterino_benchmark` target. It uses the production interface and renderer with an isolated profile and no network access. The benchmark executable is excluded from release packages.

Only the scripts in `benchmarks/` that compare results with version 1.3.0 require Python with Tk. Version 2.1.0 uses C++ and Qt. See the [1.3.0 and 2.1.0 benchmark report (in Portuguese)](BENCHMARK-1.3.0-2.1.0.md) for the method, limitations, and commands.
