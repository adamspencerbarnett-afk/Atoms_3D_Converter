# Atoms 3d Converter

**A picture in, a checked file of laser dots out, for engraving inside crystal and glass.**

| The picture | The crystal |
|:---:|:---:|
| <img src="web/example/portrait.jpg" width="300" alt="Portrait of a woman with dark wavy hair"> | <a href="https://adamspencerbarnett-afk.github.io/Atoms_3D_Converter/"><img src="home/portrait-turning.webp" width="360" alt="The same portrait as laser dots in a turning crystal"></a> |

**[Turn it yourself in the live demo](https://adamspencerbarnett-afk.github.io/Atoms_3D_Converter/)** · [Test it on your laser](docs/ENGRAVE.md) · [Licences](THIRD-PARTY.md)

Each laser pulse makes one tiny crack in the glass. If you shrink a finished set of dots they move closer together, the cracks
join, and the crystal breaks. This app never shrinks dots: **for every size it lays them again in millimetres**, then measures
every dot before it lets you save.

## What it does
- Cuts out the subject and builds the shape: **Photo relief** (about 12 s) or **Full 3D** (about 4 min, optional)
- Picks spacing, layers and crystal size for you
- Light, brightness and contrast, live on screen. They only hide or show safe dots
- Saves PLY, XYZ or DXF with a setup sheet
- Runs on your own computer. Your pictures stay there

## Prompts for your picture
Any photo works. If you make one with AI, change the words in [brackets].

**Person or pet, for Photo relief**
```
Realistic portrait photo of [a golden retriever], head and chest, turned slightly to one side. One subject only, centred, nothing cut off, with empty space all around it. Plain mid-grey background, no floor, no props, no text. Soft studio light from the upper left, clear highlights and gentle shadows, no pure black areas. Sharp focus, crisp detail in the eyes and face. Portrait format 4:5, 2048 x 2560 pixels.
```

**Object, for Full 3D**
```
Realistic product photo of [a vintage toy car], one complete solid object, seen from the front corner and slightly above. The whole object is visible, centred, nothing cut off, with empty space all around it. Plain light-grey background, no table, no props, no text, no reflections. Soft even studio light, matte surface in light to mid tones, no thin wires or see-through parts. Sharp focus. Square format, 2048 x 2048 pixels.
```

| A photo of an object | Full 3D |
|:---:|:---:|
| <img src="home/cup.jpg" width="330" alt="Red coffee cup on a saucer"> | <img src="home/cup-turning.webp" width="330" alt="The cup as laser dots in a turning crystal"> |

Full 3D guesses the sides the photo does not show. Here it added a foot under the saucer. Use Photo relief for faces.

**A good picture** has one clear subject with nothing cut off, a plain background, soft light from one side, and 1500 pixels or
more on the long side. Black areas stay almost empty. Avoid hair-thin parts, small text and crowds.

## Install
For Linux, with [uv](https://docs.astral.sh/uv/getting-started/installation/). An NVIDIA card makes it quick; without one it is slower.
```
git clone https://github.com/adamspencerbarnett-afk/Atoms_3D_Converter.git
cd Atoms_3D_Converter
./setup.sh             # once, about 5 GB
./run.sh               # opens http://127.0.0.1:8353
```
Full 3D, about 18 GB more and an NVIDIA card with 24 GB: `./setup.sh --full3d`

The web demo has the same dot engine but no picture models, so it works on the examples only.

## Engrave it
Engrave the **test crystal** first (**Machine**, then **Save test crystal**), find your laser's safe gap, then save your picture.
Do not resize the dots in the laser software. [The full guide](docs/ENGRAVE.md) has the steps, with a part for xTool.

The default limits (0.09 mm across, 0.27 mm along the beam) come from one laboratory study. The files have not been tried on a
real machine by the developer yet. Reports are welcome in the [issues](https://github.com/adamspencerbarnett-afk/Atoms_3D_Converter/issues).

## How it is built
| Folder | What is in it |
|---|---|
| `web/engine/` | the dot engine: spacing, light, checks, files. No outside code |
| `web/` | the app's page and the crystal view |
| `atoms/` | the local server and the picture models (Python) |
| `index.html`, `home/` | the home page |
| `tests/` | `node --test tests/*.test.mjs` and `.venv/bin/python -m pytest -q tests` |

More: [the design](docs/PLAN.md) and [the research behind it](docs/RESEARCH.md).

## Licence
Developed by **Adam S. Barnett**. [MIT License](LICENSE): free for anyone to use, change and sell, also commercially. The models
and libraries it uses [keep their own licences](THIRD-PARTY.md). Full 3D is Built with DINOv3.
