# AI Chat

**AI Chat** at the lower left opens a window with two ways to a finer figure:

- **Quick enhance** needs no AI and takes a few seconds. It gives every part of the figure body, so that nothing is a hole, with the picture's own fades and its fine lines as rows of dots.
- **An AI of your choice** looks at the picture and the crystal side by side, and reworks the crystal place by place. Type a wish ("make the eyes clearer"), or press **Enhance everything**
  (two to three minutes). You see each step, can stop at any time, and one **Undo** takes back all of it.

The AI can also **add a part or repair one**: "add an antenna", "longer whiskers", "one arm is missing", "a hat". No button is needed, just say it. See [Adding and repairing](#adding-and-repairing).

**Plain conversion** takes away all retouching; parts that were added stay (say "take the hat off", or use Undo). The sliders, Erase and Add dots work on an enhanced figure like on any other. A saved project keeps it.

## Connect an AI
The app starts an AI program that is on your computer; it has none of its own. Any program will do that takes a message, can use tools over **MCP** (HTTP), can see
pictures, and prints its answer. Write its command into `~/.atoms3d/ai.json`:
```json
{
  "name": "My AI",
  "command": ["my-ai", "--print", "--system-prompt-file", "{guide}", "--mcp-config", "{tools}"]
}
```
The app fills in:

| In the command | Becomes |
|---|---|
| `{guide}` | the file with the guide for the AI ([atoms/skill/SKILL.md](../atoms/skill/SKILL.md)) |
| `{tools}` | a file `{"mcpServers": {"crystal": {"type": "http", "url": ...}}}`, new for each message |
| `{url}` | only that address, for programs that want it by itself |

The message comes in through standard input. What the program prints at its end is shown as the answer. Then open the window again: it names your AI.

**Take everything else away from it.** Use the program's options to turn off files, commands and other tools, so that it can only use the tools below.

**What leaves your computer.** The app itself sends nothing. Your AI program may: then your words, the name and measures of the figure, and pictures of it (your original, and what the crystal shows) go to
its maker. The window says so under the text field. Quick enhance stays on your computer.

AI Chat with an AI works on pages of this computer: the app's own, and a copy of the website at `atoms-3d-converter.localhost`. On the public website only Quick enhance works.

## The tools
Places are given on a sheet of 1000 x 1000 over the figure, with rulers in the pictures the AI gets. For building there is a third number, the depth.

| Tool | What it does |
|---|---|
| `look` | your original in colour, the light the tools start from, and the crystal, side by side; all of it or a part close up, from front or back. With numbers for how full it is, how much of it is empty, and how alike fades and lines are |
| `view` | the figure from any side, as a surface (at once) or as dots, all of it or what lies in a box |
| `retouch` | a place or the whole figure: `body` (fills holes, dense and thin side by side), `invert` (a dark or clear body glows, its bright lines stay), lighter, more contrast, more small detail, folds, softer, finer lines, raise or lower, remove. Only light, only dark parts or only lines, if wanted |
| `draw_line` | a fine bright or dark line, such as a whisker or a lid; it finds the nearest line of the picture by itself |
| `settings` | size, dot count, contrast, lamp, brightness, layers, depth, width, turn, fade the back |
| `add` | new parts: tubes along a curve (also cones, horns, whiskers), balls, rings, and plates with any outline |
| `copy` | copies a piece of the figure or a part; mirrors, turns, scales and moves the copy: a missing arm is the other one, mirrored |
| `bend` | moves, turns or scales a piece where it is; the surface beside it follows |
| `cut` | takes a piece or a part away |
| `ask_for_picture` | says no to a whole object by hand, and shows you a button to add a picture of it instead |
| `undo` | takes back its last changes |

The AI never places a dot. It says what the light should be, where the lines are and which shapes are added; the engine does the rest, the same way for every change:

1. **Paint.** The picture's light, retouched, is the light that is wanted. A dark part would be a hole through which the far side shows, so `body` first brings every part near one level and spreads its own light and
   dark around that; beside bright lines it leaves room, so that they do not drown. In a relief, steps between a near and a far part are closed, so no black crack runs along a nose or a cheek.
2. **Rows.** Fine bright lines are found and get dots along them first, one safe gap apart. A hair becomes a line, not a scatter.
3. **Lay.** All other dots are laid around the rows by the usual rule.
4. **Choose.** Which of the safe dots show is chosen so that their soft average, as the eye sees it, comes as near as possible to the light that is wanted. This is what makes the fades.
5. **Check.** The independent check measures every dot again. Step 4 only picks among dots that are safe already, and the file is saved only if all gaps hold.

## Adding and repairing
Every part is a closed body. Figure and parts together are one new shape, which gets its dots like any other, with the same check of every gap. Dots deep inside a joint, where one part goes through another, are
left out. The numbers on the rulers stay the same whatever is added, and so do your strokes of Erase and Add dots.

| Works well, in about half a minute to three minutes | Not by hand: add a picture |
|---|---|
| Antenna, whiskers, horns, a hat, a shield, bubbles, more tentacles | Animals, people, a second character |
| A missing or broken part, taken from the other side of the figure | Vehicles, buildings, detailed plants, scenes |
| Something thicker, longer, moved a little; one limb turned | A completely new pose, other clothes, another face |

**Whole objects are declined.** Drawn by hand they take very long and look poor. A picture gives a far better one: add it with the plus button, let the app turn it into an object of its own, place it beside the figure,
and go on from there, in AI Chat too. The limits hold for each message, whatever the AI tries: 60 new shapes; after five and a half minutes nothing more can be added, after ten it is stopped.

- The crystal does not grow. A part that reaches far out makes the whole figure smaller, and the window says by how much. A larger crystal gives the size back.
- A photo relief is a front without a back: parts can be added to it, but the figure itself cannot be copied, bent or cut.
- Building the shape again (another picture, relief or full 3D) starts without the added parts.

## What it gains
How alike crystal and picture are, 0 to 100, seen from the front at 42 mm. Before: the plain conversion. After: Quick enhance.

| Figure | Fades | Fine lines | Dots closer than is safe |
|---|---|---|---|
| Portrait, relief | 91 → 92 | 72 → 82 | 0 |
| Soldier, relief | 88 → 91 | 83 → 89 | 0 |
| Cat, relief | 82 → 90 | 77 → 87 | 0 |
| Knight, full 3D | 42 → 58 | 53 → 66 | 0 |
| Robot, full 3D | 59 → 65 | 62 → 66 | 0 |

`body` gives up some of the likeness in broad shade on purpose: without it the fades reach 97, but with a third fewer dots, and dark or clear parts become holes.

An AI then works on what numbers do not show: eyes, lips, whiskers, parts lost in the dark. Measured on the screen; no enhanced crystal has been engraved yet.

**Limits.** About 20 dots fit into 1 mm, so a larger figure shows more: at 42 mm the eye of a half figure is some 2 mm wide. A full 3D figure can only be as fine as its model, and its far side
shines through. A new shape (another picture, relief or full 3D) starts as a plain conversion again.

## In the code
`web/engine/detail.js` paint, rows, choice · `web/engine/look.js` and `view.js` what the AI sees · `web/engine/build.js` parts and repairs · `web/chat.js` the window and the tools · `atoms/chat.py` starts the program and passes messages on ·
`atoms/skill/` guide and tools. An enhanced object keeps its list of retouches in `touch`; without one everything is as it was.

The server lets only the program it has started reach the tools: by a secret address that is new for each message, from this computer only, never from a web page.
