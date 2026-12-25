// Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
// Ready prompts for people who make their picture with AI, one for each result. Used by the app and the home page.
export const PROMPTS = {
  relief: 'Realistic portrait photo of [a golden retriever], head and chest, turned slightly to one side. One subject only, centred, nothing cut off, with empty space all around it. Plain mid-grey background, no floor, no props, no text. Soft studio light from the upper left, clear highlights and gentle shadows, no pure black areas. Sharp focus, crisp detail in the eyes and face. Portrait format 4:5, 2048 x 2560 pixels.',
  figure: 'Full-body photo of [a knight in armour], standing upright, seen straight from the front at chest height, arms a little away from the body. The whole figure from head to feet is visible, centred, nothing cut off, with empty space all around it. Plain white background, no floor, no props, no text. Soft even studio light, clear highlights, no pure black areas. Sharp focus from head to feet. Portrait format 2:3, 2048 x 3072 pixels.',
  sheet: 'Character turnaround sheet of [a friendly white robot]: three full views of exactly the same subject side by side in one picture. Left: front view. Middle: exact side view, facing left. Right: back view. Same height, same size, same upright pose and same details in all three, feet on one line, arms a little away from the body, wide empty gaps between the views. Straight-on camera at chest height, no perspective. Plain white background, no floor, no text, no labels. Soft even light, light to mid tones, no pure black areas. Sharp focus. Landscape format 3:2, 3072 x 2048 pixels.',
  solid: 'Realistic product photo of [a vintage toy car], one complete solid object, seen from the front corner and slightly above. The whole object is visible, centred, nothing cut off, with empty space all around it. Plain light-grey background, no table, no props, no text, no reflections. Soft even studio light, matte surface in light to mid tones, no thin wires or see-through parts. Sharp focus. Square format, 2048 x 2048 pixels.',
};
// The two example pictures under the plus button (example/way-*.jpg): which prompt makes one like it, and with what between the brackets.
export const WAYS = {
  relief: ['relief', 'a fantasy princess with long purple hair, in a purple dress with gold trim'],
  solid: ['sheet', 'a young man with short brown hair, in a T-shirt, jeans and sneakers'],
};
// What each one is for, in a line.
export const USES = {
  relief: 'Use with Photo relief. Best for faces and pets.',
  figure: 'Use with Photo relief. The front of a whole person or character.',
  sheet: 'Use with Full 3D. The app finds the three views and builds the subject from all of them.',
  solid: 'Use with Full 3D. One picture: the app guesses the sides it cannot see.',
};
