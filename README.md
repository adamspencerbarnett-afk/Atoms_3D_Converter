# Atoms 3d Converter

**A picture in, a checked file of laser dots out, for engraving inside crystal and glass.**

| The picture | The crystal |
|:---:|:---:|
| <img src="web/example/portrait.jpg" width="300" alt="Portrait of a woman with dark wavy hair"> | <a href="https://adamspencerbarnett-afk.github.io/Atoms_3D_Converter/"><img src="home/portrait-turning.webp" width="360" alt="The same portrait as laser dots in a turning crystal"></a> |

**[Open the website](https://adamspencerbarnett-afk.github.io/Atoms_3D_Converter/)** · [Test it on your laser](docs/ENGRAVE.md) · [Licences](THIRD-PARTY.md)

Each laser pulse makes one tiny crack in the glass. If you shrink a finished set of dots they move closer together, the cracks
join, and the crystal breaks. This app never shrinks dots: **for every size it lays them again in millimetres**, then measures
every dot before it lets you save.

## What it does
- **Photo relief** (about 12 s): the front of the subject, sculpted from one picture. For faces, pets, whole figures, flat objects
- **Full 3D** (2 to 5 min, optional): the whole subject, all the way round, from front, side and back views or from one picture
- **Your crystal**: starts at 50 x 50 x 50 mm. Click the numbers and type the size of yours
- **Several objects in one crystal**: **+** shows the two kinds of pictures that work best, each with an example and
  its prompt, and adds yours. Click an object to get its box: drag inside it to move the object,
  a corner to resize it, an edge to stretch it, the round handle to turn it. Objects stop at the clear distance to the glass
- All objects are laid as one: every gap also holds where they touch, and what stands behind can be faded
- **Delete** or a right-click takes an object out, also the last one: the crystal is then empty, ready for the next picture. Undo takes back every step
- **Save** and **Load** keep the whole crystal as a project file. A saved project can also be added to the crystal you have open
- Cuts out the subject, reads how deep it is, and picks spacing and layers for you
- Live controls named after what they do: dot count, contrast, light and shadow, and under **Advanced settings** skin thickness, sharpness,
  clothing and texture, folds and edges, brightness, dark parts, bright parts
- **Background Remover: Off / On** when you add a picture with **+**. On, only the subject goes into the crystal; off, the full image does. It can be changed later under the sliders
- **AI Chat**: say what should look better, or press one button. **Quick enhance** gives the figure the picture's own fades and lays hairs and whiskers as fine rows of dots, in seconds and without any AI. With
  [an AI program of yours connected](docs/AI.md), it compares crystal and picture and reworks eyes, lips, fur or armour place by place, adds a part (an antenna, longer whiskers, a hat) or repairs one (a missing arm). For a whole new object, such as an animal,
  it asks for a picture. It never places a dot itself, so the safe gaps always hold
- **Erase** and **Add dots** by hand: zoom in, set the circle's size and how many percent of the dots go or come, and drag over the figure. The safe gaps always hold
- Every slider shows its default and has a way back to it; a red line shows where dot count stops being safe
- Turn, zoom, and move with the right mouse button to look at a face, a hand or a foot up close
- Shows the crystal on a light base, with exactly the dots of the file. Its light and dark follow [measurements on real crystals](docs/RESEARCH.md#screen-and-print), and
  **Dot strength** matches it to your own laser. The base's colour and strength are for looking only
- **Machine** holds what your laser can do: its gaps, the safe limits, Dot strength and the test crystal. The window can be moved, and the crystal shows every change at once
- Limits for newer UV lasers and older green ones, set at the closest dots people report as working, for the finest detail. You can turn them off; the app then warns you
- Opens the shadows of the picture, evens its light and sharpens fine lines before it lays the dots
- Saves PLY (xTool Studio), STL dots (ComMarker, SeaCAD), DXF dots (older machines) or XYZ, each with a setup sheet
- Runs on your own computer. Your pictures stay there, unless you connect an AI that sends them on; the chat window says so

| Front, side and back in one picture | Full 3D |
|:---:|:---:|
| <img src="home/robot.jpg" width="380" alt="A white robot seen from the front, the side and the back"> | <img src="home/robot-turning.webp" width="280" alt="The robot as laser dots in a turning crystal"> |

## Prompts for your picture
Any photo works. If you make one with AI, pick the prompt for the result you want and change the words in [brackets].

| You want | Give the app | Prompt |
|---|---|---|
| A face, a bust, a pet | one picture, turned slightly to one side | 1 |
| A whole person or character from the front | one picture, straight from the front | 2 |
| A figure you can walk around | **front, side and back**: in one wide picture, or as separate pictures chosen together | 3 |
| An object you can walk around, from one picture | one picture from the front corner. The app guesses the rest | 4 |

**1. Portrait, for Photo relief**
```
Realistic portrait photo of [a golden retriever], head and chest, turned slightly to one side. One subject only, centred, nothing cut off, with empty space all around it. Plain mid-grey background, no floor, no props, no text. Soft studio light from the upper left, clear highlights and gentle shadows, no pure black areas. Sharp focus, crisp detail in the eyes and face. Portrait format 4:5, 2048 x 2560 pixels.
```
**2. Whole figure, for Photo relief**
```
Full-body photo of [a knight in armour], standing upright, seen straight from the front at chest height, arms a little away from the body. The whole figure from head to feet is visible, centred, nothing cut off, with empty space all around it. Plain white background, no floor, no props, no text. Soft even studio light, clear highlights, no pure black areas. Sharp focus from head to feet. Portrait format 2:3, 2048 x 3072 pixels.
```
**3. Front, side and back, for Full 3D**
```
Character turnaround sheet of [a friendly white robot]: three full views of exactly the same subject side by side in one picture. Left: front view. Middle: exact side view, facing left. Right: back view. Same height, same size, same upright pose and same details in all three, feet on one line, arms a little away from the body, wide empty gaps between the views. Straight-on camera at chest height, no perspective. Plain white background, no floor, no text, no labels. Soft even light, light to mid tones, no pure black areas. Sharp focus. Landscape format 3:2, 3072 x 2048 pixels.
```
**4. Object, for Full 3D from one picture**
```
Realistic product photo of [a vintage toy car], one complete solid object, seen from the front corner and slightly above. The whole object is visible, centred, nothing cut off, with empty space all around it. Plain light-grey background, no table, no props, no text, no reflections. Soft even studio light, matte surface in light to mid tones, no thin wires or see-through parts. Sharp focus. Square format, 2048 x 2048 pixels.
```

**For full 3D from several views**
- The order is front, side, back. The side view looks to the **left** edge of the picture. A fourth view, the other side, is optional.
- The same subject, the same pose and the same height in every view, with clear gaps between them.
- The app finds the views by itself. If it names a side wrongly, correct it under the pictures in the panel.

**For every picture:** one clear subject with nothing cut off, a plain background, soft light, and 1500 pixels or more on the long
side. Black areas stay almost empty. Avoid hair-thin parts, small text and crowds.

One picture never shows the back, so the app works it out. When you have a side and a back view, use them.

| One picture | Full 3D from that one picture |
|:---:|:---:|
| <img src="home/pics/knight.jpg" width="250" alt="A knight in armour, seen from the front"> | <img src="home/knight-turning.webp" width="280" alt="The knight as laser dots in a turning crystal"> |

## Run it on your computer
This is the full app: it converts your own pictures. For Linux, with [uv](https://docs.astral.sh/uv/getting-started/installation/).
A graphics card with Vulkan and about 9 GB of free memory makes it quick: a photo relief takes 10 to 25 seconds. Without one the processor does it, in
several minutes. It is tested on NVIDIA; AMD and Intel cards should work too, but nobody has tried them yet.
```
git clone https://github.com/adamspencerbarnett-afk/Atoms_3D_Converter.git
cd Atoms_3D_Converter
./setup.sh             # once, about 3 GB
./run.sh               # opens http://127.0.0.1:8353
```
- Full 3D needs about 24 GB more and an NVIDIA card with 24 GB: `./setup.sh --full3d`
- **It stops by itself a few seconds after you close its last browser tab**, and deletes its copies of your pictures. Reloading
  the page is fine. To keep it running: `./run.sh --stay`
- **Let it start by itself:** `./setup.sh --autostart` (Linux with systemd). The app then wakes up when its page or the website needs it, and still stops after the last tab. `./setup.sh --no-autostart` ends that
- Other options: `--port 9000` (the website looks for the app on 8353 only), `--no-browser`
- Only your own computer can reach it, from the app's own page or from [its website](https://adamspencerbarnett-afk.github.io/Atoms_3D_Converter/).

## The website version
The same page also works as a plain website, for example on GitHub Pages. Anyone can turn, light and resize the examples there, and
save their files and the test crystal.

The home page has two shelves of models. **View object** opens one in the converter, **Download** gives its file (`.atoms`).
- **Free models** are files in `models/`, the same for everyone and free for any use ([CC0](models/README.md)).
- **My models** are what a visitor saves in the converter. They stay in that visitor's browser and are never sent to the website, so they take no
  space on it. Clearing the browser's data deletes them, and each browser and each address has its own: **Save**, **A file** keeps a copy anywhere.

**To change the free models of your own copy:** run `touch ~/.atoms3d/owner` once. The app's **Save** then also offers **Home page**, and each free model
gets a button that takes it off. Commit and push the folder `models/` to publish. The picture a model was made from stays out unless you tick it.

**Upload image** on the website works together with the app **on your own computer**: the picture models are too large for a web page.
Start the app, then choose a picture on the website. It finds the app by itself, for photo relief and full 3D. The picture goes to
your own computer only, not to the website. Your browser may ask whether the site may reach apps on your device: allow it. Use
Chrome, Edge or Firefox; if a browser refuses, use the app's own page, http://127.0.0.1:8353.

**On GitHub Pages:** in your copy of this repository open **Settings**, **Pages**. Under **Build and deployment** choose **Deploy from a
branch**, then `main` and `/ (root)`, and **Save**. After a minute or two it is at `https://YOUR-NAME.github.io/YOUR-REPOSITORY/`.

**On your own computer**, with nothing to install but Python:
```
cd Atoms_3D_Converter
python3 -m http.server 8000 --bind 127.0.0.1
```
Open http://127.0.0.1:8000 for the home page or http://127.0.0.1:8000/web/ for the converter. Press Ctrl+C to stop. Opening `index.html`
with a double-click does not work: browsers block a page's scripts when it is opened as a file.

**On any other web host:** upload `index.html`, `home/`, `models/` and `web/`. There is nothing to build.

**With everything, on your own computer:** serve the folder under the name `atoms-3d-converter.localhost`, on any port, and run `./setup.sh --autostart` once. The page there can do all the app can,
full 3D and AI Chat included.

The app answers this project's own website only. To use it with your copy, name that copy when you start the app:
`./run.sh --site https://YOUR-NAME.github.io`

## Engrave it
Engrave the **test crystal** first (**Machine**, then **Test crystal**), find your laser's safe gap, match the screen to it, then save your picture.
Do not resize the dots in the laser software. [The full guide](docs/ENGRAVE.md) has the steps, with a part for xTool.

| Laser | Safe gap across | Along the beam | Rests on |
|---|---|---|---|
| Newer: UV, 355 nm | 0.05 mm | 0.06 mm | the closest that makers and users report as working |
| Older: green, 532 nm | 0.07 mm | 0.14 mm | the same, for green lasers |

[Sources](docs/RESEARCH.md#older-and-newer-lasers). The files have not been tried on a
real machine by the developer yet. Reports are welcome in the [issues](https://github.com/adamspencerbarnett-afk/Atoms_3D_Converter/issues).

## How it is built
| Folder | What is in it |
|---|---|
| `web/engine/` | the dot engine: spacing, light, checks, files. No outside code |
| `web/` | the app's page and the crystal view |
| `atoms/` | the local server and the picture models (Python) |
| `index.html`, `home/` | the home page; the app shows it too, at http://127.0.0.1:8353/home |
| `models/` | the free models |
| `tests/` | `node --test tests/*.test.mjs` and `.venv/bin/python -m pytest -q tests` |

More: [the design](docs/PLAN.md), [AI Chat and its tools](docs/AI.md) and [the research behind it](docs/RESEARCH.md).

## Licence
Developed by **Adam S. Barnett**. [MIT License](LICENSE): free for anyone to use, change and sell, also commercially. The models
and libraries it uses [keep their own licences](THIRD-PARTY.md). Full 3D is Built with DINOv3.
