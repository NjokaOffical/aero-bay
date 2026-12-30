# Aero Bay

A music-reactive Frutiger Aero wallpaper for [Lively Wallpaper](https://www.rocksdanister.com/lively/), where the world itself is the visualizer.

![Aero Bay by day and by night](wallpaper/preview.gif)

## What reacts to the music

| In the scene | What drives it |
| --- | --- |
| **Skyline** | An equalizer. Seventeen towers, one frequency band each, bass on the left and treble on the right. They rise out of the trees and their windows light up. |
| **Night lines** | Jagged neon spectrum lines behind the skyline. You choose when they show and how strong they are. |
| **Water** | A waveform rolling out from the orb. Kicks punch it down and throw drops. |
| **Glass orb** | Holds the album cover of the current song, or the Earth when nothing is playing. The ring around it is a second spectrum, tinted from the cover. |
| **Sun, tree, flowers, moon** | Bass |
| **Glow and light rays** | Pulse with the bass and the kick |
| **Sparkles** | Hi-hats |
| **Gulls, fish, bubbles** | Speed up with the energy of the song |

It follows your clock: day, sunset, then a moonlit night with northern lights and city lights. The bubbles really bend what is behind them, and you can pop them. Dragging the mouse through the water makes waves.

## Bloom

The **Bloom** slider goes from crisp (0) to a dreamy, golden, blown-out glow (100). It starts at 35.

![The same moment with bloom at 0, 50 and 100](docs/bloom.jpg)

## Install

1. Get [Lively Wallpaper](https://www.rocksdanister.com/lively/) (free).
2. Download **[aero-bay.zip](https://github.com/NjokaOffical/aero-bay/raw/main/aero-bay.zip)**. Do not unzip it.
3. Drag the zip onto Lively's window, then click Aero Bay in your library.

Play some music. That is it.

Updating from an older version? Remove the old Aero Bay from your library first, then drop in the new zip, so the new settings show up.

## Settings

Right-click the wallpaper in Lively and choose **Customise**:

- **Scene:** time of day, creatures, mouse movement
- **Light:** bloom, light rays
- **Music:** sensitivity, skyline movement, wave height, bubbles, light ring, song panel, beat prediction
- **Equalizer lines:** off, at night, at sunset and night, or always, plus their opacity
- **Performance:** sharpness and frame rate

## Reaction time

Lively reports the sound about 18 times a second and averages each report with the one before, which makes wallpapers lag behind the music. Aero Bay undoes that averaging, and once it has locked onto a steady beat it fires the next kick on time instead of waiting to hear it. If the beat is irregular, or the PC is so busy that the reports come in late, it goes back to plain listening. You can turn this off with **Predict steady beats**.

Measured through Lively on one PC with a steady 124 BPM test beat and nothing else going on (middle value, compared with when the beat is heard):

| | Before | Now |
| --- | --- | --- |
| Kick effects, once locked on | 37 ms late | 17 ms early |
| Sound bars, half way up | 95 ms | 45 ms |
| Towers, half way up | 181 ms | 75 ms |

## Try it in a browser

Serve the `wallpaper` folder and open it with fake music:

```
py -3 -m http.server 8791 --bind 127.0.0.1 --directory wallpaper
```

Then open `http://localhost:8791/?demo=1&track=1`. Add `&tod=day`, `&tod=dusk` or `&tod=night` to pick the time, and `&bloom=0` to `&bloom=100` for the glow.

## How it is built

Plain WebGL2 and JavaScript, no libraries, nothing loaded from the internet.

- `wallpaper/aero.js`: the scene, the water simulation, the creatures and the Lively hooks
- `wallpaper/shaders.js`: all shaders
- `wallpaper/audio.js`: turns Lively's 128-value spectrum into levelled bands, kicks and hats, and predicts steady beats
- `wallpaper/assets.js`: the textures, generated from `cutouts/`
- `cutouts/`: every piece of the scene as a transparent PNG

To change a piece, edit its PNG and rebuild (needs Python with Pillow):

```
python tools/pack.py
python tools/zip.py
```

`tools/cut.mjs` is the script that cut the pieces out of the source pictures. You only need it to cut them again.

## About the pictures

The clouds, towers, tree, grass, flowers, animals and water edge are cut out of Frutiger Aero pictures from an online archive. I did not make those pictures and do not know who owns each one. If one is yours and you want it credited or removed, open an issue. The world map, sky, globe, orb, bubbles and all lighting are made in code.
