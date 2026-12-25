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

**Uncertain:** sources disagree on layer distance (the manual goes down to 0.15 mm, the paper stops at 0.27 mm). For green lasers the
app uses the paper's stricter value.

## Older and newer lasers
Read 2026-12-24. Older crystal machines use a green laser (532 nm). Newer desktop ones use an ultraviolet laser (355 nm), such as the
xTool F2 Ultra UV and the ComMarker Omni X. Their dots are smaller, so they are run closer together.

| Newer UV laser | Across | Between layers | Source |
|---|---|---|---|
| ComMarker, official 3D glass guide | 0.06 mm | 0.06 mm | [ComMarker](https://blog.commarker.com/archives/55343) |
| Cockpit 3D on an xTool F2 Ultra UV | 0.07 mm best; 0.04 mm showed problems and took far longer | 0.07 mm | [FauxHammer](https://www.fauxhammer.com/tutorials/cockpit-3d-how-to-make-and-sell-professional-3d-crystal-portraits-from-photos/) |
| One photo at 0.03, 0.04, 0.05 and 0.06 mm, same machine | 0.06 mm best; 0.03 mm washed out and "a bit burnt" | 0.04 mm | [L3D Accessories](https://www.l3daccessories.com/blogs/learn/crystal-inner-engraving-xtool-f2-ultra-uv) |
| Maker of a point cloud converter | 0.06 - 0.07 mm; never under 0.05 mm | never under 0.10 mm along the beam | [Photo2Crystal](https://photo2crystal.com/blog/point-spacing-layers-k9-crystal/) |
| Patent: dots of 0.035 mm split the glass between them below | 0.07 mm | | [US 6,333,486](https://patents.google.com/patent/US6333486B1/en) |

| Safe limit in the app | Across | Along the beam | To the glass | Rests on |
|---|---|---|---|---|
| Older, green | 0.09 mm | 0.27 mm | 4 mm | the laboratory paper above |
| Newer, UV | 0.07 mm | 0.14 mm | 3 mm | the reports in this table |

- **No laboratory test of UV spacing was found.** 0.07 mm is the widest of the usual values, so the careful one. 0.14 mm is this app's own
  choice: twice the gap across, because a dot is longer along the beam. It is wider than what UV users run.
- 3 mm to the glass is Photo2Crystal's figure. xTool asks for [1 - 2 mm on irregular glass](https://support.xtool.com/article/2713).
- xTool's own tool starts at 0.03 mm and lets the user go [from 0.02 to 2](https://support.xtool.com/article/3007). A default is not a
  safe limit: xTool also says that [too small a point spacing cracks and yellows crystal](https://support.xtool.com/article/4197).
- Layer height in xTool Studio: FauxHammer sets it equal to the file's layer distance. Whether Studio cuts a point cloud into its own
  layers is not documented.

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
