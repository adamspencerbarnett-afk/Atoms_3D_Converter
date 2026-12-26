# Atoms 3d Converter: the plan

**Goal.** Give the page a picture; get back a file of laser dots that is ready to engrave inside crystal and keeps the
machine's safe dot spacing at any size. A few key settings; everything else automatic. Runs on the user's own computer.
Background and sources: [RESEARCH.md](RESEARCH.md).

## 1. What the user sees
One screen. The crystal fills it; controls sit around it.

1. **Drop a picture.** The app cuts out the subject and builds the shape (relief: seconds; full 3D: minutes).
2. **Look.** The dots glow inside a glass block that can be turned.
3. **Say how big the glass is.** It starts at 50 x 50 x 50 mm; click a number and type.
4. **Add more objects** with **+**, then move, resize, stretch and turn each by its box (section 10).
5. **Adjust**, if wanted: Size, Width, Depth, Turn, Near/far, Dot count, Contrast, Light and shadow. Under **Advanced settings**: Skin thickness,
   Sharpness, Clothing and texture, Folds and edges, Brightness, Dark parts, Bright parts, Fade the back. Each says in a few words what it does.
   **Erase** and **Add dots** change single places of the figure by hand. **AI Chat** makes fades and fine lines follow the picture, and adds or repairs parts: [AI.md](AI.md).
6. **Engrave file.** The app checks every dot, shows the result, and only then writes the file and a setup sheet. **Save** and **Load** keep the crystal
   itself as a project.

Behind a "Machine" button, set once: newer UV or older green laser, smallest gap across and along the beam, clear distance to the glass, the safe limits,
Dot strength and the test crystal. The browser remembers them. Its window is not modal and can be moved, because Dot strength and the gaps are judged by looking at the
crystal. What the crystal is, is said on the main screen only: a work area, a zero point and a position of the crystal in the
machine were taken out, because they could contradict it. The crystal always lies on its back and zero is its middle; the setup sheet says so.

## 2. Vendor steps and who does them now
| Vendor step | Here |
|---|---|
| Cut out the background | automatic (BiRefNet); **Background Remover: Off** under the plus button keeps the full image |
| Turn the picture into 3D | automatic: *Photo relief* (Depth Anything 3) or *Full 3D* (Pixal3D) |
| Views of one subject | automatic: a sheet with front, side and back is split, and full 3D uses all of them |
| Convert to a point cloud | automatic and live (dot engine) |
| Resize without cracking | automatic: dots are **laid again in millimetres**, never scaled |
| Light, brightness, contrast | automatic start from the picture, then controls named after what they do |
| Pick layers and spacing | automatic from size, dot count and the machine's limits; skin thickness by hand if wanted |
| Fit the block, keep the margin | the user types the crystal; objects cannot leave the clear distance to its walls |
| Check and export | automatic check, then PLY, STL dots, DXF dots or XYZ, and a setup sheet |

## 3. Architecture
```
 browser (web/)                                         this computer (atoms/, Python)
 ┌──────────────────────────────────────┐  picture     ┌──────────────────────────────────┐
 │ app.js      state, controls          │ ───────────► │ server.py    127.0.0.1 only, jobs │
 │ stage.js    crystal view (Three.js)  │ ◄─────────── │ pictures.py  cut out, relief      │
 │ box.js      an object's box          │              │ views.py     front, side, back    │
 │ engine/     no page, no server:      │  shape       │ solid.py     full 3D (ComfyUI)    │
 │   shape.js  grid or mesh -> mm       │              │ models.py    picture models      │
 │   marks.js  sharp, texture, folds    │              └──────────────────────────────────┘
 │   auto.js   size -> gaps, layers     │
 │   dots.js   surface -> safe dots     │
 │   tone.js   light -> which dots show │
 │   scene.js  several objects as one   │
 │   files.js  dots -> PLY STL DXF XYZ  │
 └──────────────────────────────────────┘
```
Rules that keep it sound:
- **The engine is pure.** Same input and seed, same dots. It runs in a worker in the page and in Node tests. What is shown
  is what is exported; there is no second implementation on the server.
- **Safety does not depend on the AI, the light or the user.** It is in the dot engine, and an independent checker
  verifies the final file.
- **No language model.** The start settings come from the picture's own light and depth; the rest is controls.
- Each AI part can be swapped without touching the others: a cut-out, a depth map or a mesh.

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
2. `layDots` fills the surface (and the layers of the skin behind it) with a dense set that obeys the rule, coarse to fine, so
   the first N dots are evenly spread for every N. A dot's place in that order is its **rank**.
3. Light decides how many dots show: a dot shows when its rank is below the brightness wanted at that spot. **Light only
   takes dots away from a safe set, so no light setting can make it unsafe.** It is also just a comparison per dot, so
   the graphics card does it live.
4. A new size or depth lays all dots again. While a slider moves, the picture is only scaled on screen; on release the
   real dots are laid.
5. `checkDots` measures the exported dots again with its own search: closest pair, distance to the glass, dots that
   are not numbers, dots cut off. A failed check blocks the export.

### Fast (`dots.js`, `crew.js`, `hand.js`)
- A large surface is cut into up to 24 strips of about the same area. Each pass fills every other strip at the same time, then the strips between
  them, which keep clear of what their neighbours have. The strips depend on the surface alone, so every computer makes the same dots.
- The engine spreads the strips over up to 12 threads. Without them (an old browser, a small computer) it does the work alone, with the same dots.
- A newer wish stops the one being laid. The surface is kept while only the dots or the skin change. The dots are shown while the check still runs.
- Measured on one computer (Xeon E5-2699 v4, Chromium), from a changed size to checked dots:

| Model | Before | Now |
|---|---|---|
| Portrait, 50 mm, 143,000 dots | 2.7 s | 0.8 s |
| Full 3D robot, 50 mm, 162,000 dots | 3.8 s | 0.8 s |
| Full 3D robot, 80 mm, 5 layers, 424,000 dots | 14 s | 2.5 s |

- The new laying gives as many dots as the old one within 0.2 %, the same share in each layer, no pair too close, and no border that shows
  (`tests/strips.test.mjs`). The other formulas give the same numbers to the last bit.

### By hand: Erase and Add dots (`edit.js`, `brush.js`)
- A stroke places no dot. It changes how many of the dots that are laid already show where it passes: Erase takes the set percentage of them away,
  Add dots fills that percentage of the places that are still free. So the gaps hold, added dots are only on the model and in the layers of its skin,
  and nothing can be drawn in the empty glass. Strokes over the same place add up.
- Dragging on the figure, or up to 40 pixels beside it, draws. Farther out it turns the crystal, so no separate button for turning is needed.
- On release every gap is measured again and a small window says so.
- Only the near side of a full 3D figure is touched. Where it is erased, a second stroke reaches the back that is seen through the hole. A relief has
  no far side: the circle takes all of it.
- A stroke remembers the view it was drawn in, so it stays on the same place of the model when size, width, depth or skin change. A new shape starts
  without strokes.

### Automatic spacing (`auto.js`)
- Safe limits (`SAFE`), across / along the beam / to the glass: newer UV laser 0.05 / 0.06 / 3 mm, older green laser 0.07 / 0.14 / 4 mm: the closest that
  makers and users report as working ([RESEARCH.md](RESEARCH.md#the-closest-dots-that-work)). With "Keep the safe limits" on, no setting goes below them. Off, the user's closer gaps are used and
  still checked, and the page, the save window, the setup sheet and the file name all say that the file is past the safe limits.
- Gap = smallest gap + 2 % (`SPARE`). It is the least between two dots; the usual one is about a third wider. A dot is put on whole thousandths of a
  millimetre across the beam before its gap is checked, so the numbers in the file keep the gap too.
- Small model: gaps stay at that value, so there are simply fewer dots. Below about 25 mm the app says that fine
  features (eyes, letters) will be lost.
- Large model: the dot count grows with the area. When it passes the budget (`budgetFor`, more with a higher Dot count), the
  gaps widen. Gaps are never made smaller to gain brightness; a larger share of the dots is lit instead.
- The skin is hollow: `LAYERS`, 2 layers (why: [RESEARCH.md](RESEARCH.md#how-many-layers)). A layer is about 0.1 mm deep with a UV laser, 0.2 mm with a green one. In a standing crystal the beam runs along the front, so more and closer shells fill the same depth.
- Full 3D: thin parts (ears, fingers) take fewer shells, so no dot falls outside the body.
- Full 3D: the back gets the lamp's light like the front, and all of it goes into the file. "Fade the back" thins what the front hides.
- The crystal stands on a light base, as it will on a shelf. Its colour and strength are view only. There is one view, as in the glass, with exactly the dots
  of the file. (A "Solid" and a "Slice" view were taken out again: the user needs the normal one only.) How white a number of dots looks, how much it hides (`VEIL`, `SIDE`) and how long a dot is (`LONG`) were
  checked against photographed crystals: [RESEARCH.md](RESEARCH.md#screen-and-print). The glow and the fading of the base's light are estimates.
- Deeper shells do not lie at fixed steps: their depth drifts by up to one step from place to place (`drifts`). At fixed steps they showed
  as rows from the side. The front shell stays exactly on the surface, and the gap rule is unchanged. A test measures the rows.
- Full 3D: deeper shells must lie inside the body (`insideOf`). In sharp folds the surface's direction is unreliable and "straight in" can lead out.
- All dots lie on flat layers 0.04 mm apart along the beam (`PLANE`), the layer height xTool Studio starts with. They are put there before the gap
  check, so the rule still holds. Reasons and file types: [RESEARCH.md](RESEARCH.md#files).
- Block: the user's crystal, 20 to 300 mm a side. The clear distance under Machine is kept exactly, and the largest size follows from it. (An earlier
  version also kept 5 % of the side and chose the block itself: nobody could see that rule, and people already own their glass.)

## 5. The knobs
Brightness in glass is the number of dots and nothing else. So every knob answers one of two questions: how many dots, or where they go.

| Knob | What it does | How |
|---|---|---|
| **Dot count** | whiter or clearer | up to the safe mark it uses more of the safe dots (`fillFor`). Past it, only with the safe limits off, the gaps shrink to half (`pressed`) |
| **Contrast** | light and dark parts further apart, -200 to 500 | the slope of the tone curve. Past 200 contours get clearer still, and the lightest parts lose their fine marks. Near 500 it is almost black and white |
| **Light and shadow** | shapes the figure with a lamp | how much a spot's direction counts. The ball aims the lamp |
| **Skin thickness** | fewer layers: sharper. More: whiter, softer | how many layers of dots, 1 to 10, from the surface in. The gaps stay, so every number is safe |
| **Sharpness** | single hairs, lashes, stitches | the same as Clothing and texture, for the finest lines only |
| **Clothing and texture** | patterns, seams, hair, eyes | is this spot lighter or darker than what is around it **in the picture** |
| **Folds and edges** | creases, collars, fingers | is this spot higher or lower than what is around it **in the shape** |
| **Brightness** | lifts or lowers dark and bright parts together | moves the middle of the curve; its start value comes from the picture |
| **Dark parts** | black hair and cloth fill up, or stay clear | moves only the dark end of the curve |
| **Bright parts** | more shading in light skin and white cloth, or whiter | moves only the light end of the curve |

- Start values: a relief starts at contrast 40 and light 40, because its picture already holds light and shadow; full 3D at 100 and 100 (`START`, `LOOK` in app.js).
- The curve bends softly towards white (`SOFT` in tone.js), so light skin keeps its shape instead of filling up.
- Every setting has one place. **Machine** is about the laser, the sliders about the picture. "Keep the safe limits" stands only under Machine. A Detail slider that turned Sharpness,
  Clothing and texture, and Folds and edges together was taken out: it did nothing of its own. Projects from then keep their look (`tame` in app.js).
- Sharpness, texture and folds are measured once for each shape (`marks.js`) and travel with every dot, so the graphics card can show them live.
- A green mark under each slider is its default. A changed setting gets an arrow back to it, and "Reset all to defaults" brings back everything, the safe limits too.
- Whatever takes longer than a blink shows a bar with what is being done and how far it is.
- Red is only on Dot count, because it is the only slider that can go past the safe limits. Under Machine, a gap below them turns red.
- The fine "ghost" look comes from small dots, close together, on a picture whose shadows were opened first (`tone` in pictures.py). A solid white look is
  Dot count past the red line: past the safe limits, so the page, the setup sheet and the file name say so.
- On screen a dot has the size of a real one (`SPOT`: UV 0.03 mm, green 0.04 mm; `LONG`: 0.11 and 0.2 mm along the beam). It was 0.075 mm at first, which hid the fine lines.
- **Dot strength** (under Machine, 50 to 200 %) matches the page to one laser: power changes a dot's white area up to four times. The test crystal has six grey steps to compare
  with. It changes the view only, never the dots, so it is no step for Undo.
- The dots of a relief are put in an order that looks even from the front, however many of them show (`order.js`). It changes which dots go first, never a place.
- Dot count stops filling the shadows early: a figure with every dot lit is a flat white shape with no face.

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
| 3 | Does the finished page do it? | real browser, screenshots, exported files checked | 0 pairs too close in every file type |

## 8. Risks
- **The limits are near the edge on purpose**: the closest dots that makers and users report as working, not a laboratory's safe distance. Another machine,
  glass or pulse energy can need more. The Machine page writes a test crystal: six patches to find the machine's own limit, six grey steps to match the page to it.
- Spacing is one cause of cracks. Pulse energy, bubbles, heat and handling are the operator's; the setup sheet names them.
- The file is only as safe as the laser software leaves it: scaling, turning or correcting for the glass twice breaks the
  gaps. The sheet gives the outside measures of the dots so that a change is noticed.
- Full 3D invents the back of the subject. For faces, relief is the default and is what operators use.
- Not yet tried on a real machine: no crystal has been engraved from these files.

## 9. What the review changed
| Finding | Decision |
|---|---|
| Diagonal neighbours closer than any test | cylinder rule in the engine and in the checker |
| A picture could leave the computer | nothing is sent out; there is no language model any more |
| Test crystal: wrong zero point, order and advice | same path as real files, widest patch first, "enter the next wider gap" |
| Shells leave thin parts | thickness measured per point |
| Brightness changes with size | sparse sizes light a larger share, dense ones thin out the middle tones; a note when a size looks faint |
| Tall machines unusable standing | first a work area and a standing crystal; both gone again: the crystal always lies on its back, the sheet gives the measures |
| Laser software may change the file | DXF names its unit; sheet lists measures and one-time glass correction |
| STL has no checked dots | meshes are not saved. STL dots came back later as one tiny triangle for each checked dot |
| Broken meshes hang the engine | such spots are skipped; bad numbers and cut-off dots fail the check |
| Uploads could start Ghostscript | fixed list of picture formats; pictures deleted when the app stops |
| Ten controls | the key ones in one column, the rest under Advanced settings, each with a line saying what it does |
| Leave full 3D out | kept, as an optional install: it was asked for, and runs separately |

## 10. Several objects in one crystal
In many shop crystals several things stand at different depths: a couple, a pet beside them, a skyline behind. The makers' tools do it by
**composing**: each object is its own shape, placed in one block, and everything is saved as one set of dots ([sources](RESEARCH.md#layered-scenes)).
So does this app: one picture for each object works best, not one picture with everything in it.

### What the user does
- **+** opens a window with the two kinds of pictures that work best (one picture for a relief; front, side and back for full 3D), each with an example, what
  matters, its prompt to copy and an upload button. Below that: a copy, or an example. A new object goes to a free place on the same floor and gets a size that fits.
- A click on an object, or on its small picture, chooses it: it gets a box, and the panel shows its settings. Drag inside the box: move. A corner: resize.
  An edge: change one measure while the opposite side stays. The round handle: turn. Thin lines show the clear distance to the glass and turn amber where
  the object touches it; it cannot go farther. Guides help to line it up with the middle, another object or its floor.
- Seen from the side, the same drags move an object nearer or farther. **Near/far** does it from the front. Arrow keys move it by 0.5 mm, Delete takes it out.
- Undo and redo take back whole steps, also of the crystal's size.

### How it stays safe (`scene.js`)
1. Every object is laid by itself, around its own middle, with its turn. Its place is a whole number of 0.04 mm steps, so its dots stay on the machine's layers
   and **moving it needs no new dots**.
2. `compose` then puts the objects together in order. A dot closer than the gaps to a dot of an earlier object is left out, whatever the light says, so the gap
   rule also holds between objects and inside each other. The status line says how many went.
3. A dot past the clear distance to the glass is left out too. The box never lets it come to that; this is for a crystal that is made smaller.
4. `checkDots` measures the dots of all objects together, on the screen and again for the file.
5. "Fade what stands behind another object" thins what the front covers, because dots are see-through. It only takes dots away.

A dot therefore has a state: hidden by its own object (1), behind another one (2), left out (4). 1 and 2 are matters of light; 4 is final.

### Projects (`project.js`)
A project file holds the crystal, the shapes, small pictures, places, settings and strokes. Laser settings are not in it: they belong to the computer, and
the browser remembers them. An opened object is a finished shape; to build it another way, its picture must be added again.

### Next
Text (names, dates) as an object; importing 3D files; a see-through outer object (a ship in a bottle); splitting one picture into its objects.

**Open:** no source gives a tested distance between objects, only between dots. The first test block could hold two flat patches at 1, 2, 3 and 5 mm.
