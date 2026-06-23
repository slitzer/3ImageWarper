# Three Image Warper

A lightweight Three.js app for uploading a JPG/PNG, warping it by dragging preview corners, adding local control points, aligning it against a reference background image, and exporting a clean transparent PNG.

## What changed in this build

This updated build adds the extra alignment workflow features that were missing:

- corrected image colour handling so imports do not appear unnaturally dark
- image brightness slider for quick visual correction if needed
- manual warp points for local deformation
- optional background/reference image that is visible in preview only and excluded from export

Still no black magic, sadly, but much less nonsense.

## Features

- JPG/PNG upload
- Drag-and-drop image loading
- Click and drag the four preview corners to warp the image
- Add extra manual control points for local warping
- Drag the image body to reposition it
- Width and height stretch controls
- Rotation and preview zoom controls
- Image brightness control
- Background/reference image upload
- Background opacity and scale controls
- Warp grid, outline, handle, and background toggles
- Shift-drag a handle to lock movement to one axis
- Clean PNG export with editor handles/grid and reference background hidden

## Run it

### Easiest

Open `index.html` in your browser.

The app still loads Three.js from a CDN, so you need internet access unless you vendor Three.js locally.

### Local web server option

```bash
cd three-image-warper
python -m http.server 5173
```

Open:

```text
http://localhost:5173
```

## Files

```text
three-image-warper/
├─ index.html
├─ README.md
└─ src/
   ├─ main.js
   └─ styles.css
```

## Notes

- Export uses the preview canvas size. Increase the browser window size before exporting if you want a larger output.
- Export background is transparent; the checker pattern is only the editor background.
- The reference/background image is preview only and is intentionally excluded from export.
- The warping is done with a subdivided Three.js mesh, so the texture bends smoothly between the dragged corners and additional manual points.
- The preview header will say `Ready. Upload or drop a JPG/PNG image.` when the JavaScript has loaded correctly.
