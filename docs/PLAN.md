# Atoms 3d Converter: the plan

**Goal.** Give the page a picture; get back a file of laser dots that is ready to engrave inside crystal and keeps the
machine's safe dot spacing at any size. A few key settings; everything else automatic. Runs on the user's own computer.
Background and sources: [RESEARCH.md](RESEARCH.md).

## 1. What the user sees
One screen. The crystal fills it; controls sit around it.

1. **Drop a picture.** The app cuts out the subject and builds the shape (relief: seconds; full 3D: minutes).
2. **Look.** The dots glow inside a glass block that can be turned.
3. **Adjust**, if wanted: Size, Depth, Crystal, Light direction, Brightness (four more under "More"). Or tell the director:
   "make the face brighter", "fit a 50 x 80 block".
4. **Engrave file.** The app checks every dot, shows the result, and only then writes the file and a setup sheet.

Behind a "Machine" button, set once: smallest safe gap across and along the beam, wall margin, how the crystal lies,
work area, zero point. Nobody needs it on a normal day.

## 2. Vendor steps and who does them now
| Vendor step | Here |
|---|---|
| Cut out the background | automatic (BiRefNet) |
| Turn the picture into 3D | automatic: *Photo relief* (Depth Anything 3) or *Full 3D* (Pixal3D) |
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
- Gap across = smallest safe gap + 10 % (0.09 -> 0.10 mm, the operators' usual value); along the beam the same way
  (0.27 -> 0.30 mm).
- Small model: gaps stay at that value, so there are simply fewer dots. Below about 25 mm the app says that fine
  features (eyes, letters) will be lost.
- Large model: the dot count grows with the area. When it passes the Detail budget, layers go down to 3 first, then the
  gaps widen. Gaps are never made smaller to gain brightness; a larger share of the dots is lit instead.
- Full 3D: thin parts (ears, fingers) take fewer shells, so no dot falls outside the body.
- Full 3D: dots hidden from the front by other parts are thinned ("Fade the back"), or the far side shows through the near one.
- Block: the smallest usual block that keeps the wall margin (4 mm or 5 % of the side, whichever is more), or the
  user's own block, which then limits the size.

## 5. The director
A small folder, `director/`: `GUIDE.md` (what makes a good crystal) and one provider at a time:
| Provider | How | Cost |
|---|---|---|
| Built-in | rules from the picture's light | free, offline, instant |
| Local model | any OpenAI-style server with vision on this computer (Ollama, LM Studio, llama.cpp) | free, offline |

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
- **The limit is from one laboratory glass and laser.** Another machine or pulse energy can need more. The Machine page
  writes a test crystal (six patches, 0.07 to 0.14 mm) to find the machine's own limit.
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
| Ten controls | five shown, four under "More" |
| Leave full 3D out | kept, as an optional install: it was asked for, and runs separately |
