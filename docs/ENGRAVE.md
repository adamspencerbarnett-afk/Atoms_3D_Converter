# From the app to your laser

How to save a file, test it safely, and find the right settings for your own machine.

**You need** a laser made for engraving *inside* glass (a pulsed green or UV laser, also called subsurface or 3D crystal
engraving) and clear optical crystal such as K9 or BK7. A CO2, diode or normal fibre laser cannot do this.

> The limits for green lasers come from [one laboratory study](https://arxiv.org/abs/2512.20506) on BK7 glass, those for UV lasers from what
> [makers and users report](RESEARCH.md#older-and-newer-lasers). Files from this app have not been tried on a real machine by the developer yet. Do the test crystal first.

## 1. Tell the app about your machine
Open **Machine** in the app (or on [the website](https://adamspencerbarnett-afk.github.io/Atoms_3D_Converter/web/)):
- **Laser:** older green (532 nm) or newer UV (355 nm, such as the xTool F2 Ultra UV). This sets the safe limits:

| Laser | Gap across | Gap along the beam | Clear distance to the glass |
|---|---|---|---|
| Older, green | 0.09 mm | 0.27 mm | 4 mm |
| Newer, UV | 0.07 mm | 0.14 mm | 3 mm |

  An infrared (1064 nm) crystal laser is not covered by these sources. Start with the green limits and the test crystal.
- **Keep the safe limits** (also under **Advanced settings**): on, the app never goes below them. Off, you can enter closer gaps here, or push
  **Dot count** past its red line. The dots can then join up, turn cloudy or break the crystal, so the app marks the page, the setup sheet and
  the file name. Use a spare piece and low power.
- **Work area:** for example 70 x 70 x 150 for the xTool F2 Ultra UV.
- **Crystal in the machine:** lying on its back, or standing upright.
- **Zero point:** the middle of the crystal, or its corner. Use what your laser software uses.

## 2. Engrave the test crystal
1. In **Machine**, choose **Save test crystal**. You get `test-crystal-80x50x50.ply`: six patches, with 1 to 6 marks below each.
2. Engrave it in an 80 x 50 x 50 mm block, with the power your maker recommends for inner engraving.
3. Look at the patches in strong side light. Reject any with cracks, joined-up dots or a yellow haze.
4. Find the tightest clean patch. In **Machine**, enter the **next wider** gap. If that is below the safe limit, you have to turn
   **Keep the safe limits** off first; the warnings then stay, because one clean test is no promise for every crystal.

| Marks | Green: across | Green: along the beam | UV: across | UV: along the beam |
|---|---|---|---|---|
| 1 | 0.07 mm | 0.24 mm | 0.04 mm | 0.08 mm |
| 2 | 0.08 mm | 0.24 mm | 0.05 mm | 0.12 mm |
| 3 | 0.09 mm | 0.28 mm | 0.06 mm | 0.12 mm |
| 4 | 0.10 mm | 0.32 mm | 0.07 mm | 0.16 mm |
| 5 | 0.12 mm | 0.36 mm | 0.08 mm | 0.16 mm |
| 6 | 0.14 mm | 0.44 mm | 0.10 mm | 0.20 mm |

The patches run from the widest gap to the tightest, so the useful ones are done first if the glass gives way. These gaps go
below the safe limit on purpose: use a spare block and stop if it cracks. If no patch is clean, lower the power and try again.

## 3. Save your picture
1. Choose the size. The app lays new dots for every size and checks each one.
2. **Engrave file**, choose the type, **Save file**:

| Type | For |
|---|---|
| PLY | xTool Studio |
| STL dots | ComMarker, SeaCAD, RK-CAD. One tiny triangle for each dot |
| DXF dots | older crystal machines, EzCad |
| XYZ | other programs. Plain text, one dot per line: `x y z` |

3. Keep the **setup sheet** (**Copy sheet**). It names the crystal, how to place it, the layer height, the number of dots,
   their outside measures and about how long the job takes.

Why the files look the way they do: [Files](RESEARCH.md#files).

## 4. Open it in your laser software
- Enter the **real size** of your crystal, measured with a caliper.
- Set the **refractive index** once: about 1.5 for K9. The file holds true positions in the glass, so do not correct twice.
- Set the **layer height to 0.04 mm**. All dots lie on layers that far apart.
- Compare width, depth and height with the setup sheet. If they differ, stop: the file was scaled.
- Compare the number of dots too, if the program shows it. Three times as many from an STL means that it used the corners of the triangles.
- **Do not resize or turn the dots.** Smaller means closer together, and that is what cracks crystal. Change the size in the
  app and save again.

### xTool F2 Ultra UV
From xTool's own help ([setup](https://support.xtool.com/article/2708), [file types](https://support.xtool.com/article/2716)):
1. Connect by USB, choose **Inner Engraving**, and fit the riser.
2. Choose the material **K9, Inner Carved Glass**. The recommended settings load, with a refractive index of 1.5.
3. Enter the crystal's measures and place it with the positioning piece.
4. Import the PLY as a **point cloud**, not as a model to be filled with new dots.
   If it asks about size, choose **Keep Size**.
5. Keep the engraving inside the middle 70 x 70 mm. For a tall 50 x 80 mm crystal, choose **Stands upright** in the app's **Machine**.
6. Leave the **layer height at 0.04 mm**, where Studio starts. The dots of this app's files lie on those layers.

xTool says its point cloud mode keeps the details while "optimizing data". It does not say how. If the program shows a dot
count, compare it with the setup sheet.

## 5. First real run
1. Clean the glass: a fingerprint on the surface can burn or spoil the beam.
2. Wear laser glasses made for your laser's wavelength.
3. Start small (about 30 mm), with low power, on a spare piece.
4. Too faint: raise **Dot count** in the app, up to the red line, or **Skin thickness** by a layer, before you raise the power.
5. Cracks or milky spots: lower **Dot count**, widen the gaps in **Machine**, or lower the power. Change one thing at a time.

## 6. Write this down
It is what is needed to improve the app. Post it as an [issue](https://github.com/adamspencerbarnett-afk/Atoms_3D_Converter/issues):
- Laser (make, wavelength, power setting, pulse rate) and laser software
- Crystal (glass, size)
- Test crystal: the number of marks under the tightest clean patch
- Did the software show the same measures and dot count as the setup sheet?
- Was the picture the right way round, upright and at the right depth?
- A photo of the crystal from the front and from the side, on a dark background
