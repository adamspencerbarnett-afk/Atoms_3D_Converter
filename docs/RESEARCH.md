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

**Uncertain:** sources disagree on layer distance (the manual goes down to 0.15 mm, the paper stops at 0.27 mm). The app
uses the paper's stricter value. A desktop UV laser makes smaller dots and may allow closer spacing, but no source gave a
tested number, so the app does not assume it. The limit is a setting, and a test block file helps to find it.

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
