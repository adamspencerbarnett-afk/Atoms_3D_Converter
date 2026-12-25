# From the app to your laser

How to save a file, test it safely, and find the right settings for your own machine.

**You need** a laser made for engraving *inside* glass (a pulsed green or UV laser, also called subsurface or 3D crystal
engraving) and clear optical crystal such as K9 or BK7. A CO2, diode or normal fibre laser cannot do this.

> The limits are the closest dots that [makers and users report as working](RESEARCH.md#the-closest-dots-that-work), so they are near the edge on purpose: that is
> where the fine, ghost-like look comes from. Power, lens and glass move the edge. Files from this app have not been tried on a real machine by the developer
> yet. **Do the test crystal first.**

## 1. Tell the app about your machine
Open **Machine** in the app (or on [the website](https://adamspencerbarnett-afk.github.io/Atoms_3D_Converter/web/)). It holds what your laser can do; the sliders on the page shape
the picture. Drag the window by its top bar to see the crystal while you change something. The browser remembers these settings.
- **Laser:** newer UV (355 nm, such as the xTool F2 Ultra UV), where the app starts, or older green (532 nm). This sets the safe limits:

| Laser | Gap across | Gap along the beam | Clear distance to the glass |
|---|---|---|---|
| Newer, UV | 0.05 mm | 0.06 mm | 3 mm |
| Older, green | 0.07 mm | 0.14 mm | 4 mm |

  An infrared (1064 nm) crystal laser is not covered by these sources. Start with the green limits and the test crystal.
- Careful start for a green laser: a [laboratory test](https://arxiv.org/abs/2512.20506) on BK7 glass found cracks closer than 0.09 mm across and 0.27 mm along
  the beam. If your test crystal cracks, enter those two numbers. Power counts here: in that test a crack grew from about 0.12 mm to 0.23 mm along the beam between
  low and full power. If dots join up along the beam, lower the power first, or enter 0.20 mm along the beam.
- **Keep the safe limits:** on, the app never goes below them. Off, you can enter closer gaps here, or push
  **Dot count** past its red line. The dots can then join up, turn cloudy or break the crystal, so the app marks the page, the setup sheet and
  the file name. Use a spare piece and low power.
- **Clear distance to the glass:** how far every dot stays from the walls. No object in the crystal can be moved or pulled closer. The page draws this
  limit as thin lines in the crystal, and they turn amber when an object reaches it.

## 2. Engrave the test crystal
It is a practice file, not a picture. It answers two questions about your laser: how close its dots can go, and how white they come out.

1. In **Machine**, open **Test crystal** and choose **Save test crystal file**. You get `test-crystal-80x50x50.ply`: six patches, with 1 to 6 marks below each, and above them
   six grey steps.
2. Engrave it in an 80 x 50 x 50 mm block, with the power your maker recommends for inner engraving.
3. Look at the patches in strong side light. Reject any with cracks, joined-up dots or a yellow haze.
4. Find the tightest clean patch. In **Machine**, enter the **next wider** gap. If that is below the safe limit, you have to turn
   **Keep the safe limits** off first; the warnings then stay, because one clean test is no promise for every crystal.

| Marks | Green: across | Green: along the beam | UV: across | UV: along the beam |
|---|---|---|---|---|
| 1 | 0.05 mm | 0.12 mm | 0.03 mm | 0.04 mm |
| 2 | 0.06 mm | 0.12 mm | 0.04 mm | 0.08 mm |
| 3 | 0.07 mm | 0.16 mm | 0.05 mm | 0.08 mm |
| 4 | 0.08 mm | 0.16 mm | 0.06 mm | 0.08 mm |
| 5 | 0.10 mm | 0.20 mm | 0.07 mm | 0.12 mm |
| 6 | 0.12 mm | 0.24 mm | 0.08 mm | 0.12 mm |

The grey steps come first, then the patches from the widest gap to the tightest, so the useful ones are done first if the glass gives way. These gaps go
below the safe limit on purpose: use a spare block and stop if it cracks. If no patch is clean, lower the power and try again.

### Match the screen to your laser
A stronger laser makes bigger dots, and bigger dots make a whiter, flatter picture from the same file. The six grey steps show how your laser does it:

| Step, from the left | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Share of the dots of a usual picture | 5 % | 10 % | 20 % | 35 % | 60 % | 100 % |

1. Stand the crystal up, front towards you, on its light base in a dark room.
2. Open **Machine**. **Dot strength** has the same six steps beside it. Move it until they look like yours. Go by how the steps differ from each other, not by how bright your
   lamp is.
3. Not sure? Hold a page of black print behind step 6 in daylight. At 50 % you see about two thirds of its blackness through the dots, at 100 % about half, at 200 % about a fifth.
4. Look at your picture again. If it is now too white and flat, lower **Dot count** or **Brightness**, or raise **Contrast**. If it is too faint, raise **Dot count**.

Dot strength changes the picture on the page only, never the file. Use the same power for the test crystal and for your pictures: with other power the dots are different.

## 3. Save your picture
1. Enter the **crystal's** width, height and depth as you measured them. Put your objects in and size them: the app lays new dots for every size and
   checks all of them together.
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
- Enter the **real size** of your crystal, measured with a caliper. It must be the size you entered in the app.
- Lay the crystal **on its back**, with the picture's front up to the laser. The gaps are only safe in this position.
- The file's zero point is the **middle of the crystal** in all three directions: put it in the middle of the block and move nothing.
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
5. Keep the engraving inside the middle 70 x 70 mm: the machine reaches no farther. In a larger crystal, compare the outside measures on the setup sheet.
6. Leave the **layer height at 0.04 mm**, where Studio starts. The dots of this app's files lie on those layers.

xTool says its point cloud mode keeps the details while "optimizing data". It does not say how. If the program shows a dot
count, compare it with the setup sheet.

## 5. First real run
1. Clean the glass: a fingerprint on the surface can burn or spoil the beam.
2. Wear laser glasses made for your laser's wavelength.
3. Start small (about 30 mm), with low power, on a spare piece.
4. Too faint: raise **Dot count** in the app, up to the red line, or **Skin thickness** by a layer, before you raise the power.
5. Cracks or milky spots: lower **Dot count**, widen the gaps in **Machine**, or lower the power. Change one thing at a time.

## 6. What to expect
- **From the front** the crystal should look much like the page: the light and dark parts follow measurements on a real crystal ([how](RESEARCH.md#screen-and-print)).
- **From the side** it is whiter and less detailed. The dots are long along the beam, and the page shows that too.
- **In daylight** it is a pale, see-through white. The page shows a dark room with the light base on. Put it on a dark background to see the most.
- **It sparkles** a little when you or the lamp move. The page does not show that.
- The soft glow on the page is an estimate, and so is how far the light of the base reaches up.

## 7. Write this down
It is what is needed to improve the app. Post it as an [issue](https://github.com/adamspencerbarnett-afk/Atoms_3D_Converter/issues):
- Laser (make, wavelength, power setting, pulse rate) and laser software
- Crystal (glass, size)
- Test crystal: the number of marks under the tightest clean patch
- Did the software show the same measures and dot count as the setup sheet?
- Was the picture the right way round, upright and at the right depth?
- A photo of the crystal from the front and from the side, on a dark background, and one of the test crystal's grey steps with your Dot strength
