# Research: how a picture becomes a crystal engraving

Read on 24 December 2026. Numbers marked "measured" were measured here; everything else links to its source.

## What Atomm is
[Atomm](https://www.atomm.com/blog/1955-about-us) is xTool's maker community: projects, templates and AI tools. The part
that matters here is its [AI 3D Model Generator](https://www.atomm.com/creativetools/ai-3d-model-generator):

| Step | What the user does | Choices |
|---|---|---|
| 1 | Uploads a JPG, PNG or WebP (10 MB at most) | Remove Background, Processing Size (mm) |
| 2 | Picks a kind | **3D Photo** (front relief, "2.5D") or **3D Modeling** (all round) |
| 3 | Generates in the cloud, looks at it, downloads | GLB or PLY, then opens it in xTool Studio |

It stops at the model. Dot spacing, light, size safety and block fit are still done by hand in the engraving software.
**That gap is what Atoms 3d Converter fills**, on the user's own computer. (Two Atomm tool pages and its terms could not
be read; prices per generation were not shown.)

## Why the vendor needs a point cloud
The laser does not cut a surface. Each pulse makes one tiny crack at one spot, and that spot is a visible white dot:
["each point corresponds to a single focused laser pulse"](https://www.cockpit3d.com/subsurface-laser-engraving-software).
So the machine needs a list of positions, not a mesh. Brightness has no other control either: **more dots = brighter**.

## Why resizing cracks crystals
The best source found is a [laboratory paper on engraved BK7 glass](https://arxiv.org/abs/2512.20506) (532 nm, 9 ns pulses,
made by a commercial engraving service):
- One crack is about 0.032 x 0.019 mm across and 0.231 mm **long along the beam**.
- The smallest safe spacing was **0.09 x 0.09 mm across and 0.27 mm along the beam**. Closer, "the microcracks would
  merge and lead to major cracks".
- 4 mm was kept clear between the dots and the sides of the glass.

Scaling a finished cloud scales its gaps. Measured here: a safe cloud of 478,869 dots shrunk to 60 % has **1.9 million
pairs closer than the limit**. The dots have to be laid again for each size. Some vendors warn about this as well:
["do not rotate or scale the point cloud in your laser software"](https://lasertools.ai/solutions/subsurface-crystal-engraving).

## What operators use
| Setting | Value | Source |
|---|---|---|
| Spacing across | 0.08 - 0.12 mm, "we use 0.1" | [3DCrystal manual](https://fabacademy.org/2024/labs/inphb/students/koffi-droh/images/week15/manuel.pdf) |
| Layers | 3 - 7, spaced 0.15 - 0.45 mm (0.2 used) | same |
| Model size | 90 % of the crystal | same |
| Faces | front only ("cut back"): clearer than all round | same |
| Dot count | set through brightness, contrast and gamma | same |
| Desktop UV machine | 70 x 70 x 150 mm; STL OBJ AMF 3MF GLB PLY; under 100 MB | [xTool F2 Ultra UV](https://support.xtool.com/article/2708) |
| Too much energy in one place | yellowing, cracks, shattering; widen the spacing | [xTool](https://support.xtool.com/article/4197) |
| Finding the limit of a machine | engrave a small test piece first | [xTool](https://www.xtool.com/blogs/how-to/how-to-3d-laser-engrave-crystal-bubblegram) |

**Uncertain:** sources disagree on layer distance (the manual goes down to 0.15 mm, the paper stops at 0.27 mm).

## Older and newer lasers
Read 2026-12-24. Older crystal machines use a green laser (532 nm). Newer desktop ones use an ultraviolet laser (355 nm), such as the
xTool F2 Ultra UV and the ComMarker Omni X. Their dots are smaller, so they are run closer together.

| Newer UV laser | Across | Between layers | Source |
|---|---|---|---|
| ComMarker, official 3D glass guide | 0.06 mm | 0.06 mm | [ComMarker](https://blog.commarker.com/archives/55343) |
| Cockpit 3D on an xTool F2 Ultra UV | 0.07 mm best; 0.04 mm showed problems and took far longer | 0.07 mm | [FauxHammer](https://www.fauxhammer.com/tutorials/cockpit-3d-how-to-make-and-sell-professional-3d-crystal-portraits-from-photos/) |
| One photo at 0.03, 0.04, 0.05 and 0.06 mm, same machine | 0.06 mm best; 0.03 mm washed out and "a bit burnt" | 0.04 mm | [L3D Accessories](https://www.l3daccessories.com/blogs/learn/crystal-inner-engraving-xtool-f2-ultra-uv) |
| Maker of a point cloud converter | 0.06 - 0.07 mm; never under 0.05 mm | never under 0.10 mm along the beam | [Photo2Crystal](https://photo2crystal.com/blog/point-spacing-layers-k9-crystal/) |
| Lumepoint, a dot program, in its manual | 0.06 - 0.07 mm | 0.06 - 0.07 mm | [Lumepoint](https://lumepoint-website.vercel.app/api/media/file/Lumepoint_User_Manual_v1.3.pdf) |
| Patent: dots of 0.035 mm split the glass between them below | 0.07 mm | | [US 6,333,486](https://patents.google.com/patent/US6333486B1/en) |
| Creality Falcon T1, WeCreat | no safe spacing given | | [Creality](https://wiki.creality.com/en/laser-engraver/falcon-t1/guide-to-parameter-optimization-of-uv-internal-engraving), [WeCreat](https://wecreat.com/blogs/how-to-tutorials/how-to-engrave-glass-and-crystal-with-uv-laser-engraver) |

The first limits of the app were the careful ones: UV 0.07 / 0.14 mm, green 0.09 / 0.27 mm. The next section says why they moved.

- **No laboratory test of UV spacing was found.**
- 3 mm to the glass is Photo2Crystal's figure. xTool asks for [1 - 2 mm on irregular glass](https://support.xtool.com/article/2713).
- xTool's own tool starts at 0.03 mm and lets the user go [from 0.02 to 2](https://support.xtool.com/article/3007). A default is not a
  safe limit: xTool also says that [too small a point spacing cracks and yellows crystal](https://support.xtool.com/article/4197).
- So the limit is known per **kind** of laser, not per model of printer. Power, lens and glass move it. The test crystal finds it for one machine.

## The closest dots that work
Read and measured 2026-12-25. The question: which spacing gives the finest, ghost-like detail just before the glass fails?

**Answer: about 0.05 mm across for UV lasers and 0.07 mm for green ones.** Closer than that, reports turn from "crisp" to "burnt", "washed out" and "cracks".

| UV laser (355 nm) | Across | Along the beam | What happened | Source |
|---|---|---|---|---|
| ComMarker, official guide, 6 W and 12 W | 0.06 | 0.06 | recommended | [ComMarker](https://blog.commarker.com/archives/55343) |
| Cockpit3D's maker, start values for UV | 0.06 | 0.06 | "safe and reliable" from 0.06 to 0.066 | [start values](https://3dcrystal.com/blog/post/how-can-uv-laser-owners-create-high-detail-3d-crystal-engravings-with-texture-using-cockpit3d), [margins](https://3dcrystal.com/blog/post/how-safety-margins-engraving-depth-and-heat-affect-subsurface-laser-engraving) |
| Reviewer, xTool F2 Ultra UV | 0.05 | 0.03 | crisp, at 60 % power | [TechnicalTrendy](https://www.technicaltrendy.com/xtool-f2-ultra-uv-laser-engraver-review/) |
| One photo at 0.03, 0.04, 0.05, 0.06, same machine | 0.06 | 0.04 | 0.06 best; 0.03 "washed out, too detailed, and a bit burnt" | [L3D Accessories](https://www.l3daccessories.com/blogs/learn/crystal-inner-engraving-xtool-f2-ultra-uv) |
| Reviewer, same machine | 0.07 | 0.07 | 0.04 too bright, with streaks | [FauxHammer](https://www.fauxhammer.com/tutorials/cockpit-3d-how-to-make-and-sell-professional-3d-crystal-portraits-from-photos/) |
| Maker of a converter | 0.05 at least | 0.10 at least | below about 0.045 usually too much; its breaks are 0.05 - 0.1 mm in size | [Photo2Crystal](https://photo2crystal.com/blog/point-spacing-layers-k9-crystal/) |

| Green laser (532 nm) | Across | Along the beam | What happened | Source |
|---|---|---|---|---|
| Cockpit3D's maker, start values for green | 0.07 | 0.14 | recommended; its "HD" formula is 0.07 too, and 0.08 / 0.20 is the usual one | [start values](https://3dcrystal.com/blog/post/how-can-uv-laser-owners-create-high-detail-3d-crystal-engravings-with-texture-using-cockpit3d), [HD](https://3dcrystal.com/blog/post/cracking-the-code-how-we-create-hd-3d-crystals) |
| Maker of a converter | 0.08 at least | 0.15 - 0.45 | | [Photo2Crystal](https://photo2crystal.com/blog/point-spacing-layers-k9-crystal/) |
| Patent, dots of 0.035 mm | 0.07 | | closer, the glass between two dots splits | [US 6,333,486](https://patents.google.com/patent/US6333486B1/en) |
| Laboratory, BK7 | 0.09 | 0.27 | closer, cracks join | [paper](https://arxiv.org/abs/2512.20506) |

| Limit in the app | Before | Now |
|---|---|---|
| Newer, UV: across / along the beam / to the glass | 0.07 / 0.14 / 3 mm | **0.05 / 0.06 / 3 mm** |
| Older, green | 0.09 / 0.27 / 4 mm | **0.07 / 0.14 / 4 mm** |
| Size of a dot on screen | 0.075 mm | UV 0.03 mm, green 0.04 mm |

- Dots stand on layers 0.04 mm apart, so the real step along the beam is the next whole layer: 0.08 mm for UV and 0.16 mm for green.
- **How sure:** the green values are the start values of a company that makes these crystals. For UV, 0.06 is well supported, and 0.05 rests on one review that liked it
  and one converter's lowest value. The laboratory's green limit is wider than ours. Nobody published where a given machine fails. The test crystal does that.
- Dot counts agree: shops sell 600,000 to 2.7 million dots a crystal ([DTO Crystals](https://dtocrystals.com/guides/xtool-f2-ultra-crystal-settings),
  [Cockpit3D](https://3dcrystal.com/blog/post/complete-workflow-guide-to-using-cockpit-3d-for-subsurface-laser-engraving), [IntoCrystal](https://www.intocrystal.com/)).

### What a clean preview shows
A 3D photo made on Atomm with its strongest settings was measured dot by dot (1,279,624 dots, 32 x 56 x 20 mm).
- Its dots stand on a 0.02 mm grid. **97 % have another dot nearer than 0.05 / 0.06 mm**, 87 % nearer than 0.03 / 0.04 mm. Thinned to 0.05 / 0.06 mm, 283,000 are left.
- Each dot carries a grey value, and there are also more dots where it is light. A web page can draw the grey; a laser makes every dot the same.
  Drawn that way, the light parts are solid white. So the preview is a picture of the model, not of the finished crystal.
- What does carry over is how the picture was prepared: shadows opened (average light 30 before, 82 to 97 after, of 255), light evened, fine lines sharpened. The app
  now does that by itself (`tone` in `atoms/pictures.py`), with Sharpness, Clothing and texture, Brightness, Dark parts and Bright parts to adjust it.

## Screen and print
Measured 2026-12-25. The question: will the finished crystal look like the picture on the page?

**Answer: from the front, light and dark on the page follow a real crystal closely. How strong one dot comes out depends on your laser's power, so there is a control
to match it (Machine, Dot strength).** No maker or studio was found that publishes such numbers, so they were taken from two sources that show real glass.

**1. A laboratory's microscope pictures** ([paper](https://arxiv.org/abs/2512.20506), Figure S1; green laser, BK7, made by a commercial engraver). A dot is a thin crack,
long along the beam. It grows with the laser's current:

| Current | Length along the beam | Widest part | |
|---|---|---|---|
| 25 A | about 0.12 mm | 0.02 mm | read off the picture |
| 26 A | about 0.16 mm | 0.02 mm | read off the picture |
| 27.5 A | 0.231 mm | 0.032 x 0.019 mm | the paper's own measurement. Beyond it, crystals broke more often |

So a little more power makes a dot twice as long and nearly twice as wide: up to four times the white area. In these samples, dots about 0.06 mm apart across and 0.19 mm along
the beam did not break the glass, but from 26 A on they touch along the beam.

**2. Two crystals with their files** ([Yufeng Zhao, MIT](https://fab.cba.mit.edu/classes/863.25/people/YufengZhao/projects/week-14-glass-engraving-with-uv-laser), xTool F2 Ultra UV,
50 mm K9 cubes): the same picture on a ball, once with 157,634 and once with 630,126 dots, with photos, videos and both files. The camera was worked out from the cube's
corners and the light followed through the glass. (The ball came out at 84 % of the file's size, so its usual gap was about 0.032 mm, in one layer, without a visible crack.) Then the
colour of the wood behind was compared with the number of dots in front of it:

| Dots per mm2 in the line of sight | Of the wood you still see | White, 1 = the whitest part |
|---|---|---|
| 58 | 87 % | 0.21 |
| 163 | 71 % | 0.33 |
| 335 | 25 % | 0.69 |
| 569 | 13 % | 0.78 |
| 975 | 2 % | 0.90 |
| 1256 | none | 0.94 |

- The readings scatter widely, because the back of the ball does not line up exactly in the photo; one group (735 dots: 28 %, 0.65) is out of line.
- Both follow one simple rule: white = 1 - exp(-area x dots). Up to about 300 dots per mm2 twice the dots are nearly twice as white; past 1,000 more dots add nothing.
- The area of one UV dot from the side is about **0.0022 mm2** (this crystal; 0.0035 to 0.006 in a rougher reading of the other one). A dot 0.03 mm wide is then about 0.1 mm long.
- Four times the dots turned a faint picture into a white one with few greys left. The same dog at 0.03, 0.04 and 0.05 mm shows it from the front:
  [0.03 is flat, 0.05 has more depth](https://www.l3daccessories.com/blogs/learn/crystal-inner-engraving-xtool-f2-ultra-uv).

**What the page does.** Patches with a known number of dots were drawn and their light read from the screen, as a share of the patch with 433 (the fullest parts of a usual picture):

| Dots per mm2 | 90 | 180 | 300 | 433 | 600 | 900 |
|---|---|---|---|---|---|---|
| Screen | 0.22 | 0.47 | 0.76 | 1 | 1.23 | 1.51 |
| The rule from the photos | 0.28 | 0.51 | 0.77 | 1 | 1.22 | 1.48 |

- So the start settings stay: a usual picture ends at 433 dots per mm2, where the greys are still well apart.
- Changed: dots are drawn as long as they are (UV 0.11 mm, green 0.2 mm), and from the side they are 1.5 times as strong as from the front. Before, they were round.
- The two files of the crystals above, drawn by the page, show what the photos show: the first faint, the second white with a bright rim.

| Still an estimate | Why |
|---|---|
| A dot's strength seen from the front | both crystals were engraved standing up, so the photos show their dots from the side |
| The soft glow, and how the light of the base fades towards the top | nobody measured it. In the photos the light was nearly even from bottom to top, but room light was on as well |
| Glitter | cracks are small mirrors: a lamp from one side makes parts of a real crystal sparkle, and that changes as you move |
| Your laser | the photos show one machine at one power |

Not usable: the UV pictures in [Creality's guide](https://wiki.creality.com/en/laser-engraver/falcon-t1/guide-to-parameter-optimization-of-uv-internal-engraving) are simulations, as it says itself.

Older notes agree: a dot is much longer along the beam ([US 6,605,797](https://patents.google.com/patent/US6605797B1/en)), more dots in an area look brighter (same), brightness goes with the number of
dots ([US 6,333,486](https://patents.google.com/patent/US6333486B1/en)), and five greys are enough for a face ([US 6,630,644](https://patents.google.com/patent/US6630644B2/en)). The crystal maker Vitro went from 150 to
[400 points per mm2](https://www.vitro.de/en/ueber-uns/) for its "HighDefinition" pictures; the fullest parts of a usual picture here have about 430.

## How many layers
Measured 2026-12-25 at the new UV spacing. Likeness: how well the dots, blurred as an eye does (0.1 mm), match the light that was wanted (R²).

| Layers | Figure 56 mm: front / turned 25° | Dots | Portrait 44 mm: front / turned 25° |
|---|---|---|---|
| 1 | 0.747 / 0.796 | 104,974 | 0.839 / 0.880 |
| **2** | 0.766 / 0.816 | 199,623 | 0.837 / 0.911 |
| 3 | 0.776 / 0.821 | 279,469 | 0.849 / 0.903 |
| 4 | 0.781 / 0.815 | 357,120 | 0.856 / 0.905 |
| 6 | 0.786 / 0.815 | 513,709 | 0.860 / 0.893 |

- **Everything starts at 2 layers.** One looks grainy. The step to 2 is the largest gain when the crystal is turned. More layers add dots, time and white, but hardly any likeness.
- Shops use 8 layers for a very bright look ([Cockpit3D's maker](https://3dcrystal.com/blog/post/cracking-the-code-how-we-create-hd-3d-crystals)). **Skin thickness** goes to 10.
- **Order of the dots.** Light shows the first dots of an order. With several layers, an order that is even in space looks sandy from the front. A relief now uses one that is
  even as seen from the front (`order.js`): smoother skin and sky with the same number of dots, and no dot moves.

**Uncertain:** judged on a screen and by numbers, not on a crystal.

## How very white crystals are made
Read 2026-12-24. White is many dots seen on top of each other. Nothing colours the glass.

| What makes it whiter | Source |
|---|---|
| More dots for each square millimetre. Too far apart looks faint and grainy | [Photo2Crystal](https://photo2crystal.com/blog/point-spacing-layers-k9-crystal/) |
| Several layers of dots under the surface: 3 - 7, or up to 6 | [3DCrystal manual](https://fabacademy.org/2024/labs/inphb/students/koffi-droh/images/week15/manuel.pdf), [Lumepoint](https://lumepoint-website.vercel.app/api/media/file/Lumepoint_User_Manual_v1.3.pdf) |
| Stronger pulses, set on the machine. Too white or yellow is cured with less power | [Creality](https://wiki.creality.com/en/laser-engraver/falcon-t1/guide-to-parameter-optimization-of-uv-internal-engraving) |
| Clear optical glass on a bright light base | the shop pictures looked at |

**The other side.** Too dense, and the dots merge into [fog, streaks and cracks](https://photo2crystal.com/blog/point-spacing-layers-k9-crystal/). Bathsheba Grossman, an
artist who works in laser crystal: ["You can't just pile up points till they look good"](https://bathsheba.com/crystal/process/), because too many too close propagate a big crack.

## Skin or solid: where the dots belong
Read and measured 2026-12-24. The question: is an engraved figure one outer layer, several, or filled?

**Answer: a thin, hollow skin of one to several layers. A filled body is the exception.**

| What it says | Source |
|---|---|
| Full figures: "360-degree points" on the surface. 3 to 5 layers, 0.15 - 0.45 mm apart, "we use 5" and 0.2 mm: a skin about 0.8 mm deep. Faces: front points only | [3DCrystal manual](https://fabacademy.org/2024/labs/inphb/students/koffi-droh/images/week15/manuel.pdf) |
| 2 to 8 layers. "More gives a brighter, more dimensional read; fewer are flatter and faster" | [LaserTools Crystal Studio](https://lasertools.ai/resources/guides/crystal-studio-walkthrough) |
| Two ways: "points on the mesh surface (shell effect)" or "fill the entire volume". Its examples use the surface | [Glass3D](https://github.com/earlynerd/glass3D) |
| Surface: clean, translucent, faster. Solid: denser, more opaque. "Most portraits favour the surface approach" | [Pixel & Beam](https://pixelandbeam.ca/blog/how-does-3d-crystal-laser-engraving-work/) |
| Copies of the surface, each a little deeper. Portraits made all round lose contrast, because the back shows through | [US 6,630,644](https://patents.google.com/patent/US6630644B2/en) |

**What this app did wrong.** It laid 5 layers for everything. Its layers are about 0.32 mm apart, the laboratory's safe distance and wider than the operators' 0.2, so
the skin was 1.6 mm deep, twice theirs. On a man 50 mm tall that filled the arms (3.3 mm thick): only 31 % of the dots there lay on the surface.

**Which number is clearest**, for that man. Likeness: how well the dots, blurred as an eye does from a normal distance, match the ideal picture (1 = the same).

| Layers | Skin | Dots | Front | Turned 40° | Side | Back |
|---|---|---|---|---|---|---|
| 1 | the surface | 25,877 | 0.79 | 0.31 | 0.38 | 0.79 |
| **2** | 0.6 mm | 44,983 | 0.80 | 0.41 | 0.53 | 0.81 |
| 3 | 1.0 mm | 50,066 | 0.81 | 0.48 | 0.58 | 0.80 |
| 5 | 1.6 mm | 56,008 | 0.78 | 0.49 | 0.57 | 0.76 |

- One layer is sharp but grainy: the safe gap leaves too few dots. Five wash out eyes, collar and seams.
- 2 and 3 are close by the numbers. By eye, 2 keeps the face crisper and the arms hollow, so **full 3D starts at 2**.
- A photo relief started at 3 then. With the closer dots of the next day it starts at 2: see [How many layers](#how-many-layers).
- The number of layers never changes the gaps, so every setting is equally safe. More layers mean more dots and more time.

**Uncertain:** one figure, judged on a screen. The likeness counts dots as equally bright from every side. A real crystal decides.

## Files
Which file each program takes. Read 2026-12-24. Mostly from makers' guides; the laser companies publish little about dots.

| File | For | What it must look like | Source |
|---|---|---|---|
| PLY | xTool Studio, *Point Cloud Engraving* | text form: a student's 158,000 and 630,000 dots were engraved from it. No source confirms the binary form | [Photo2Crystal](https://photo2crystal.com/blog/3d-crystal-engraving-file-formats/), [MIT student project](https://fab.cba.mit.edu/classes/863.25/people/YufengZhao/projects/week-14-glass-engraving-with-uv-laser), [xTool](https://support.xtool.com/article/2716) |
| STL dots | ComMarker Omni X, BSL / SeaCAD, RK-CAD | one very small triangle for each dot, scale 1.00. Check that the program does not count three dots for each | [Photo2Crystal](https://photo2crystal.com/blog/commarker-omni-x-3d-crystal-photo/) |
| DXF dots | older crystal machines | R12, points only, nothing else in the file | [Paul Bourke](https://paulbourke.net/miscellaneous/crystalengraving/) |
| XYZ | other programs | text, one dot on each line | |

What the app does for the printer's sake, and why:
- **Dots lie on flat layers 0.04 mm apart**, the layer height xTool Studio starts with. If the layer height in the program differs from the file's,
  [streaks](https://photo2crystal.com/blog/point-spacing-layers-k9-crystal/) are reported. The layers are far thinner than the gap along the beam, so the look does not change.
- **Deepest dots first**, ["so old points don't block the laser"](https://bathsheba.com/crystal/process/). In a layer, short rows back and forth.
- **Millimetres, three decimals, real size, true places in the glass.** The program corrects once for the glass (refractive index); the file must not do it too.
- **Under 100 MB.** Reported limits differ: 30 MB (the student), [100 MB](https://support.xtool.com/article/2708) (xTool), 150 MB (a user). Past 100 MB the app says so.
- **Time.** The one measured speed is about 875 dots a second on an xTool F2 Ultra UV (158,000 in 3 minutes, 630,000 in 12, the student project above). Older machines:
  about 1,000 a second (Paul Bourke). The setup sheet uses the first number and calls it an estimate.
- The app cannot set power, dot time or frequency: none of these files has a place for them. They are set in the laser program.

**Not confirmed:** whether xTool Studio keeps every dot of a point cloud as it is. Compare its dot count with the setup sheet.

## Which AI makes the shape
| Job | Choice | Why |
|---|---|---|
| Cut out the subject | BiRefNet (MIT) | hair and gaps kept, about 1 s |
| Front relief ("3D Photo") | Depth Anything 3 (Apache 2.0), read whole and in zoomed tiles | tried on four pictures: detail down to cloth seams and engraved lettering, 2-5 s |
| *Rejected* | MoGe-2 normals | [weights are CC BY-NC-SA](https://github.com/microsoft/MoGe#%EF%B8%8F-license): not allowed for a business that sells engravings, and not needed |
| All round ("3D Model") | [Pixal3D](https://huggingface.co/TencentARC/Pixal3D) in [ComfyUI](https://blog.comfy.org/p/trellis2-and-pixal3d-are-now-native). Its [several-views version](https://docs.comfy.org/tutorials/3d/pixal3d) takes front, left, back and right | closest to the photo in [its paper](https://arxiv.org/html/2605.10922); fits 24 GB; nothing to compile |

Pixal3D is MIT. A [question about use in the EU](https://github.com/Comfy-Org/ComfyUI/issues/18483) was open when this was
read, so check it before selling full 3D work there (TRELLIS.2, also MIT, is the swap). Its picture encoder is DINOv3, which
has [Meta's own licence](https://ai.meta.com/resources/models-and-libraries/dinov3-license/). ComfyUI is GPL-3 and is therefore kept as a separate program, not part of this app.

## Layered scenes
How crystals get objects in front of, behind or around each other. Read 2026-12-24.
- [Cockpit 3D](https://www.fauxhammer.com/tutorials/cockpit-3d-how-to-make-and-sell-professional-3d-crystal-portraits-from-photos/):
  a composition step where a portrait is moved nearer or farther and several objects, text and flat artwork share one scene.
- [A 3D crystal operator manual](https://fabacademy.org/2024/labs/inphb/students/koffi-droh/images/week15/manuel.pdf): each model and text gets its own dots,
  then the clouds are combined into one file.
- [Lumepoint](https://lumepoint-website.vercel.app/api/media/file/Lumepoint_User_Manual_v1.3.pdf): dots are split by hand into named layers and moved.
- [Beyond Memories](https://beyond-memories.com/pages/occasions): a 3D subject with a flat 2D background behind it.
- [US 6,630,644](https://patents.google.com/patent/US6630644B2/en): gaps between dots let the back show through and mix with the front.

**Not found:** a tested distance between two objects, several files at different heights in xTool Studio, or a guide for one object inside another.
