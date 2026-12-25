# Atoms 3d Converter: the plan

**Goal.** Give the page a picture; get back a file of laser dots that is ready to engrave inside crystal and keeps the
machine's safe dot spacing at any size. A few key settings; everything else automatic. Runs on the user's own computer.
Background and sources: [RESEARCH.md](RESEARCH.md).

## 1. What the user sees
One screen. The crystal fills it; controls sit around it.

1. **Drop a picture.** The app cuts out the subject and builds the shape (relief: seconds; full 3D: minutes).
2. **Look.** The dots glow inside a glass block that can be turned.
3. **Adjust**, if wanted: Size, Width, Depth, Crystal, Light direction, Brightness, Contrast, Lamp strength, Detail. Or tell the director:
   "make the face brighter", "fit a 50 x 80 block".
4. **Engrave file.** The app checks every dot, shows the result, and only then writes the file and a setup sheet.

Behind a "Machine" button, set once: older green or newer UV laser, smallest gap across and along the beam, wall margin, how the crystal lies,
work area, zero point. Nobody needs it on a normal day.

## 2. Vendor steps and who does them now
| Vendor step | Here |
|---|---|
| Cut out the background | automatic (BiRefNet) |
| Turn the picture into 3D | automatic: *Photo relief* (Depth Anything 3) or *Full 3D* (Pixal3D) |
| Views of one subject | automatic: a sheet with front, side and back is split, and full 3D uses all of them |
| Convert to a point cloud | automatic and live (dot engine) |
| Resize without cracking | automatic: dots are **laid again in millimetres**, never scaled |
| Light, brightness, contrast | director or auto first, then three controls |
| Pick layers and spacing | automatic from size, detail and the machine's limits |
| Fit the block, keep the margin | automatic |
| Check and export | automatic check, then PLY / XYZ / DXF and a setup sheet |

## 3. Architecture
```
 browser (web/)                                         this computer (atoms/, Python)
 ┌──────────────────────────────────────┐  picture     ┌──────────────────────────────────┐
 │ app.js      state, controls          │ ───────────► │ server.py    127.0.0.1 only, jobs │
 │ stage.js    crystal view (Three.js)  │ ◄─────────── │ pictures.py  cut out, relief      │
 │                                      │              │ views.py     front, side, back    │
 │ engine/     no page, no server:      │  shape       │ solid.py     full 3D (ComfyUI)    │
 │   shape.js  grid or mesh -> mm       │              │ director.py  a local model or  │
 │   auto.js   size -> gaps, layers     │ ◄──────────► │              | built-in rules     │
 │   dots.js   surface -> safe dots     │  settings    └──────────────────────────────────┘
 │   tone.js   light -> which dots show │                director/GUIDE.md: what the director knows
 │   files.js  dots -> PLY, XYZ, DXF    │
 └──────────────────────────────────────┘
```
Rules that keep it sound:
- **The engine is pure.** Same input and seed, same dots. It runs in a worker in the page and in Node tests. What is shown
  is what is exported; there is no second implementation on the server.
- **Safety does not depend on the AI, the light or the user.** It is in the dot engine, and an independent checker
  verifies the final file.
- **The AI proposes settings, never dots.** Its answer is a small JSON object, limited to allowed ranges by the server.
- **Everything works with no language model at all**: built-in rules choose the settings.
- Each AI part can be swapped without touching the others: a cut-out, a depth map, a mesh or a settings object.

### True proportions (`pictures.proportions`)
The depth model answers with nearness, 1 / distance. Used directly, that stretched whatever is closest to the camera: noses and
toes. Measured on 32 pictures of 16 3D models whose true depth is known, error as a share of the subject's size:

| | First version | Now |
|---|---|---|
| Length of the nose, true = 1 (8 pictures of heads) | 1.24 to 1.61 | 0.79 to 0.92 |
| Standing people (4) | 6.2 % | 1.9 % |
| All 32 | 7.4 % | 6.2 % |

What changed:
1. Nearness is turned into real distance.
2. The size of a nose comes from the reading of the whole picture; the zoomed tiles add only finer shape.
3. The starting depth is read from the picture: the more the distance changes, the deeper the subject (a clock 0.14 of its size, a bust
   about 0.35). It stops at 0.45, because deeper reliefs need much larger crystals, so a bird flying at the camera stays too flat.
4. Tall, narrow subjects are set upright, because the model lets them lean back. A potted plant got slightly worse by it (4.2 to 5.1 %).

### Several views (`views.py`)
Three or four figures of one height in one picture are a sheet: front, left, back, right, the subject's own left. The page shows them and lets the user
correct a side. The relief of the front appears first; full 3D follows from all views. Single extra pictures can be added.

## 4. The core idea: safe by construction
1. The rule, as strict as the tested grid: two dots are at least the gap across apart **or** at least the gap along the
   beam apart. (An ellipsoid between the two, the first idea, let long cracks lie side by side at 0.064 mm.)
2. `layDots` fills the surface (and 3-7 shells behind it) with a dense set that obeys the rule, coarse to fine, so
   the first N dots are evenly spread for every N. A dot's place in that order is its **rank**.
3. Light decides how many dots show: a dot shows when its rank is below the brightness wanted at that spot. **Light only
   takes dots away from a safe set, so no light setting can make it unsafe.** It is also just a comparison per dot, so
   the graphics card does it live.
4. A new size or depth lays all dots again. While a slider moves, the picture is only scaled on screen; on release the
   real dots are laid (measured: 3.6 s for 479,000 dots).
5. `checkDots` measures the exported dots again with its own search: closest pair, distance to the glass, dots that
   are not numbers, dots cut off. A failed check blocks the export.

### Automatic spacing (`auto.js`)
- Safe limits (`SAFE`), across / along the beam / to the glass: older green laser 0.09 / 0.27 / 4 mm, newer UV laser 0.07 / 0.14 / 3 mm
  (sources: RESEARCH.md). With "Keep the safe limits" on, no setting goes below them. Off, the user's closer gaps are used and
  still checked, and the page, the save window, the setup sheet and the file name all say that the file is past the safe limits.
- Gap across = smallest gap + 10 % (0.09 -> 0.10 mm, the operators' usual value); along the beam the same way
  (0.27 -> 0.30 mm).
- Small model: gaps stay at that value, so there are simply fewer dots. Below about 25 mm the app says that fine
  features (eyes, letters) will be lost.
- Large model: the dot count grows with the area. When it passes the Detail budget, layers go down to 3 first (to 1 with the safe limits off), then the
  gaps widen. Gaps are never made smaller to gain brightness; a larger share of the dots is lit instead.
- Full 3D: thin parts (ears, fingers) take fewer shells, so no dot falls outside the body.
- Full 3D: the back gets the lamp's light like the front, and all of it goes into the file. "Fade the back" thins what the front hides.
- The crystal stands on a light base, as it will on a shelf. Its colour and strength, and "In glass" or "Solid" for full 3D, are view only.
  "In glass" shows exactly the dots of the file. How much a dense near side hides the far side (`VEIL`) is an estimate, not measured on a crystal.
- Deeper shells do not lie at fixed steps: their depth drifts by up to one step from place to place (`drifts`). At fixed steps they showed
  as rows from the side. The front shell stays exactly on the surface, and the gap rule is unchanged. A test measures the rows.
- Full 3D: deeper shells must lie inside the body (`insideOf`). In sharp folds the surface's direction is unreliable and "straight in" can lead out.
- Block: the smallest usual block that keeps the wall margin (the laser's own, or 5 % of the side, whichever is more), or the
  user's own block, which then limits the size.

## 5. The director
A small folder, `director/`: `GUIDE.md` (what makes a good crystal) and one provider at a time:
| Provider | How | Cost |
|---|---|---|
| Built-in | rules from the picture's light | free, offline, instant |
| Local model | any OpenAI-style server with vision on this computer (Ollama, LM Studio, llama.cpp) | free, offline |

The page calls it "Change it by typing", and offers a choice only when a local model is running.

It is asked at three moments: **start** (picture -> kind of shape and settings), **review** (picture + screenshot of the
crystal -> corrections, once), **chat** (the user's words -> settings and a short answer). Pictures never leave the computer.

## 6. Look
A dark laser lab with one light source: the crystal. The accent is 532 nm laser green because that is the colour of the
machine's beam. Measurements are drawn like instrument readouts on the block itself. No page of cards.

## 7. Design loops
| Loop | Question | How it was tested | Result |
|---|---|---|---|
| 1a | Can the browser lay enough safe dots fast enough? | prototype on a 50 x 60 mm relief | first version 9.6 s; walking the surface in order: **3.8 s**, 0 pairs too close |
| 1b | Is scaling really the danger? | the same cloud at 60 % size | 1.9 million pairs too close: dots must be laid again |
| 1c | Is the relief good enough with only business-safe models? | four pictures | yes; the non-commercial model was dropped |
| 2 | What did we miss? | independent review of plan and engine, with test scripts | 12 findings, section 9 |
| 3 | Does the finished page do it? | real browser, screenshots, exported files checked | 0 pairs too close in PLY, XYZ and DXF |

## 8. Risks
- **The green limit is from one laboratory glass and laser, the UV limit from what makers and users report.** Another machine or pulse
  energy can need more. The Machine page writes a test crystal (six patches) to find the machine's own limit.
- Spacing is one cause of cracks. Pulse energy, bubbles, heat and handling are the operator's; the setup sheet names them.
- The file is only as safe as the laser software leaves it: scaling, turning or correcting for the glass twice breaks the
  gaps. The sheet gives the outside measures of the dots so that a change is noticed.
- Full 3D invents the back of the subject. For faces, relief is the default and is what operators use.
- Not yet tried on a real machine: no crystal has been engraved from these files.

## 9. What the review changed
| Finding | Decision |
|---|---|
| Diagonal neighbours closer than any test | cylinder rule in the engine and in the checker |
| A picture could leave the computer | local models only; cloud models of Ollama hidden |
| Test crystal: wrong zero point, order and advice | same path as real files, widest patch first, "enter the next wider gap" |
| Shells leave thin parts | thickness measured per point |
| Brightness changes with size | sparse sizes light a larger share, dense ones thin out the middle tones; a note when a size looks faint |
| Tall machines unusable standing | work area in machine axes, turned with the crystal |
| Laser software may change the file | DXF names its unit; sheet lists measures and one-time glass correction |
| STL has no checked dots | removed |
| Broken meshes hang the engine | such spots are skipped; bad numbers and cut-off dots fail the check |
| Uploads could start Ghostscript | fixed list of picture formats; pictures deleted when the app stops |
| Ten controls | all shown, in one column (the user's wish: contrast and lamp strength matter as much as the rest) |
| Leave full 3D out | kept, as an optional install: it was asked for, and runs separately |

## 10. Next: layered scenes
**What it is.** In many shop crystals several things stand at different depths: a name in front of a couple, a heart around them, a
skyline behind. The makers' tools do it by **composing**: each object is its own shape, placed left, right, nearer or farther
in one block, and everything is saved as one set of dots ([sources](RESEARCH.md#layered-scenes)). The AI does not make the
layers; it makes the objects. So one picture per object works best, not one picture with everything in it.

**How this app will do it**
1. **Objects list.** "Add an object": another picture (relief or full 3D), a line of text, or a flat backdrop. Each has size,
   place, turn and brightness. Drag it in the crystal, or say "put the heart behind them".
2. **One set of dots.** All objects go through `layDots` together, so the gap rule also holds between two objects. Nothing new is
   needed for safety, and `checkDots` stays the judge.
3. **Front stays readable.** Dots are see-through, so what is behind shines through. `hiddenDots` ("Fade the back") already thins what the
   front covers; it will work across objects.
4. **Inside another object** (a ship in a bottle, a heart in a chest): the outer one becomes a sparse shell, about a quarter of its dots, the inner one
   stays dense. "See-through" is one switch on the outer object.
5. **Help from AI, later.** Split one picture into its objects with a segmentation model, use the depth reading to place them, and let the director
   suggest the order. The prompt for the user stays simple: the same light and style for each object, one object per picture.

Order of work: 1 to 3 with pictures, then text and backdrop, then see-through shells, then the automatic split.

**Open:** no source gives a tested distance between objects, so the first test block should hold two flat patches at 1, 2, 3 and 5 mm.
