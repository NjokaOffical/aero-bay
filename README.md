# Aero Bay

A music-reactive Frutiger Aero wallpaper for [Lively Wallpaper](https://www.rocksdanister.com/lively/), where the world itself is the visualizer.

![Aero Bay by day and by night](wallpaper/preview.gif)

## What reacts to the music

| In the scene | What drives it |
| --- | --- |
| **Skyline** | An equalizer. Seventeen towers, one frequency band each, bass on the left and treble on the right. They rise out of the trees and their windows light up. |
| **Water** | A waveform rolling out from the orb. Kicks punch it down and throw drops. |
| **Glass orb** | Holds the album cover of the current song, or the Earth when nothing is playing. The ring around it is a second spectrum, tinted from the cover. |
| **Sun, tree, flowers, moon** | Bass |
| **Sparkles** | Hi-hats |
| **Gulls, fish, bubbles** | Speed up with the energy of the song |

It follows your clock: day, sunset, then a moonlit night with northern lights and city lights. The bubbles really bend what is behind them, and you can pop them. Dragging the mouse through the water makes waves.

## Install

1. Download this repository (**Code > Download ZIP**) and unzip it.
2. In Lively, click **+** (Add Wallpaper), then **Browse**, and pick `wallpaper/index.html`.

Lively reads the audio and song info settings from `LivelyInfo.json`.

## Settings

Right-click the wallpaper in Lively and choose **Customise**: time of day, music sensitivity, skyline movement, wave height, bubbles, creatures, song panel, light ring, mouse movement, sharpness and frame rate.

## Try it in a browser

Serve the `wallpaper` folder and open it with fake music:

```
py -3 -m http.server 8791 --bind 127.0.0.1 --directory wallpaper
```

Then open `http://localhost:8791/?demo=1&track=1`. Add `&tod=day`, `&tod=dusk` or `&tod=night` to pick the time.

## How it is built

Plain WebGL2 and JavaScript, no libraries, nothing loaded from the internet.

- `wallpaper/aero.js`: the scene, the water simulation, the creatures and the Lively hooks
- `wallpaper/shaders.js`: all shaders
- `wallpaper/audio.js`: turns Lively's 128-value spectrum into levelled bands, kicks and hats
- `wallpaper/assets.js`: the textures, generated
- `tools/cut.mjs` and `tools/pack.py`: cut the pieces out of the source pictures and pack them (needs Node, ffmpeg and Python with Pillow)

## About the pictures

The clouds, towers, tree, grass, flowers, animals and water edge are cut out of Frutiger Aero pictures collected online. Their original owners are unknown, so the pictures themselves are not included, and the cutouts are for personal use only. The world map, sky, globe, orb, bubbles, water body and all lighting are made in code.
