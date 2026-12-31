![Layn. Every line matters.](docs/brand/hero.png)

<p align="center">A free drawing and frame-by-frame animation app for Windows.</p>

<p align="center"><a href="https://github.com/nowheremarius/layn/releases/download/v1.4.1/Layn-Setup-1.4.1.exe"><img src="docs/brand/Setupen.svg" height="46" alt="Download Layn"></a> &nbsp; <a href="https://github.com/nowheremarius/layn/releases/download/v1.4.1/Layn-Portable-1.4.1.exe"><img src="docs/brand/Portableen.svg" height="46" alt="Portable"></a></p>

<p align="center"><a href="https://github.com/nowheremarius/layn/releases/tag/v1.4.1">v1.4.1</a> &nbsp; · &nbsp; Windows 10 / 11 x64 &nbsp; · &nbsp; English &nbsp; / &nbsp; <a href="README.ru.md">Русский</a></p>

![Vector layers in Layn](docs/brand/flow-en.png)

## Working with strokes

**Brushes.** Adjust pen pressure and taper. StreamLine smooths the stroke as you draw. Hold the pen still at the end to refine a shape with QuickShape.

**Vectors.** On a vector layer, you can reshape a line after lifting the pen. Move a node, adjust pressure at one point or change the brush for the entire stroke.

**Colour.** Sample a palette from an image, mix paints or explore harmonies on the OKLCH wheel. Export a CMYK TIFF with your printer’s ICC profile.

## Guide

<details>
<summary><b>Installation and updates</b></summary>

Layn checks for updates at startup. Choose **Update** to save your work and restart with the new version, or **Cancel** to keep drawing.

Portable runs without installation. Both downloads are unsigned, so Windows may display a warning. Layn keeps its gallery in a separate profile. To open existing BWK files, use Import in the gallery.

</details>

<details>
<summary><b>Canvas, tabs and gallery</b></summary>

Open a second drawing to see tabs above the brush controls. Use `Ctrl+Tab` and `Ctrl+Shift+Tab` to switch drawings. Press `Ctrl+W` to close the current one. Each open drawing keeps its own undo history, canvas position and zoom. Layn reopens the last active project on startup.

Choose a workspace for drawing, line art, tattoos, painting or animation from the list above the canvas. Drag, collapse or detach the brush, layer and colour panels. Animation and page controls sit below the canvas.

Pin drawings, mark favourites or switch from thumbnails to a list in the gallery. Before trying a different composition or colour scheme, create a version in the saving preferences. You can open that version as a separate copy.

Open the gallery with `Ctrl+Alt+G` to create a canvas, import files, duplicate a drawing or organise related work into stacks. Layn saves your work in the gallery automatically. Save a separate BWK file to take a project to another computer.

For a fixed canvas, set the width, height, resolution and colour profile. You can crop, rotate, flip or resize it later. An infinite canvas lets you draw in any direction. If you lose track of a sketch, return to the origin or fit all your marks on screen.

A frame sets the area for export and time-lapse recording. Press `Ctrl+Shift+F` to toggle it. Choose a preset such as 9:16 for vertical video, 1:1 for a square image or A4 for print, or set your own dimensions. Work outside the frame stays in the project. On an infinite canvas, animation and pages require a frame.

Use a square or isometric grid, perspective guides or symmetry to lay out a drawing. Turn on snapping to follow a guide. A floating reference window can display a source image or show the whole canvas while you work on a detail.

</details>

<details>
<summary><b>Brushes, pressure and StreamLine</b></summary>

The library has 110 presets, including smudge tools and erasers. The Tattoo set contains Fine Liner, Bold Liner, Soft Shading and Dotwork.

In Brush Studio you can change the shape and spacing of individual stamps, import textures, adjust grain and control how much paint the brush deposits and mixes. Pen movement can affect size, opacity and colour. Set the taper at each end of the stroke separately or combine two brushes into one.

StreamLine steadies the stroke as you draw. Its setting also affects the final smoothing pass when you lift the pen. To straighten a line or refine an arc or circle, hold the pen in place at the end of the stroke. QuickShape recognises the shape and lets you adjust it.

Organise brushes into sets, mark favourites and export a single brush or a whole set. The import preview flags duplicates and settings that could not be transferred. The Actions menu lets you back up and restore the brush library locally.

### Pen and touch

Layn reads tablet input through Windows Ink. Use Settings to check pen pressure, edit the pressure curve and assign actions to pen buttons. Tilt, barrel rotation, hover and the eraser end depend on the tablet and driver.

Use two fingers to pan, zoom or rotate the canvas. Tap with two fingers to undo and three to redo. You can change gestures, keyboard shortcuts and the quick menu, move the sidebar to the other side or hide the interface. Display options include light and dark themes, higher contrast, larger text and reduced motion. Built-in lessons use a practice canvas.

</details>

<details>
<summary><b>Layn Color, palettes and print</b></summary>

Open **Actions > Layn Color** or click ◉ in the colour panel. Drag the header to keep the window next to your drawing.

- Pick a hue and chroma on the **OKLCH** wheel, then adjust lightness. Choose one of six harmony schemes and click **Save palette**.
- In **Palettes**, build a set by hand or extract up to 24 colours from an image. **Restrict brush to palette** snaps the brush colour to the closest swatch. Texture, opacity and blending can still produce intermediate colours on the canvas.
- Click **Gradient map** to map the first swatch to shadows and the last to highlights. Adjust the stops before applying the effect.
- Under **Mix**, set the proportions of up to three paints. A spectral model simulates how pigments mix. Click the result to paint with it.
- For print, open **CMYK** and load an ICC or ICM profile from your printer or use Windows SWOP if installed. Adjust ink percentages with the sliders. **CMYK TIFF** embeds the selected profile, flattens layers and fills transparency with white. The canvas stays in RGB.

Pick a colour on the wheel, enter numeric values or sample the canvas with the eyedropper. The Harmony panel suggests colours that go with your selection. Save swatches to a palette or import `.swatches` and `.ase` files.

Drag a colour into an outline and keep the pen down to adjust the fill threshold. To keep inks and colour separate, set the line art as a reference layer and fill on a blank layer underneath.

You can assign a profile to a document or convert its colours to another profile. Layn supports sRGB, Display P3 and ICC profile import.

</details>

<details>
<summary><b>Vector and raster layers</b></summary>

Use **+** for a raster layer or **◇** for a vector layer. Choose **Nodes** to move a point or click the stroke to add one. Open **Properties** to edit pressure and width at the selected point or change the brush, taper, scale and StreamLine for the whole stroke. Vector nibs reproduce brush shape without raster grain.

**Trim** removes the section between intersections. **Join** connects two endpoints. **Close gaps on layer** connects nearby ends in one pass. Save an editable copy in BWK. SVG and PDF include visible vector layers with normal blending and no masks or clipping.

Group, reorder, duplicate, merge or lock layers. Each layer has its own opacity and blend mode. Use a mask to hide part of a drawing, or clip a layer to the shape beneath it. Alpha lock lets you repaint existing marks without changing their edges.

Edit text on the canvas and adjust the font, size, spacing and alignment. You can import fonts. To make several versions of a labelled drawing, keep the shared artwork on ordinary layers and put the labels on a language layer. Switching the language changes the labels.

</details>

<details>
<summary><b>Selection and transforms</b></summary>

Trace a selection freehand, draw a rectangle or ellipse, or select an area by colour. You can add or subtract regions, invert the selection and feather the edges.

Press `W` to pick an object in a photo. The bundled Fast model runs offline. You can download the Precise model separately or refine the edges with a brush.

Copy a selection to a new layer, move it, rotate it, flip it or change its shape with a warp grid. You can lock the aspect ratio while scaling and use snapping to line up objects.

</details>

<details>
<summary><b>Adjustments and effects</b></summary>

Apply an adjustment to the whole layer or brush it onto part of the drawing. Colour adjustments include curves, colour balance, hue, saturation, brightness and gradient mapping.

Gaussian blur softens edges. Motion blur follows a direction you choose. Other effects include sharpening, noise, bloom, halftone, chromatic aberration and glitch. Liquify pushes or twists parts of the image. Clone copies pixels from a point you choose.

</details>

<details>
<summary><b>Frame-by-frame animation</b></summary>

In Animation Assist, each top-level layer or group acts as a frame. Onion skinning shows nearby frames as translucent overlays. Reorder or duplicate frames on the timeline, hold a frame longer or change the playback rate. A shared background and foreground can stay in place throughout the sequence.

For a comic or sketchbook, switch to Page Assist. Each top-level layer or group becomes a page. You can export the pages as a single PDF.

</details>

<details>
<summary><b>Time-lapse recording</b></summary>

Layn records the drawing process. In the time-lapse editor you can hide undone actions, remove pauses, adjust the speed of individual sections and set a target duration. If your drawing has several language versions, you can compare them side by side and export separate videos.

On an infinite canvas the recording follows the visible area unless you set a frame. Set one before drawing if you want the view to stay still.

</details>

<details>
<summary><b>File formats</b></summary>

- **BWK** stores a Layn project with layers and masks. Keep a BWK copy for future edits.
- **PSD** import and export preserve layers. Some blend modes, text and effects may look different in another editor.
- **PNG, JPEG, WebP and TIFF** work for both import and export. Layn also opens BMP, GIF and `.procreate` files. Support for third-party formats is partial.
- **PDF** can contain a single drawing or multiple pages. You can also export layers as separate PNG files.
- **GIF, APNG, MP4, WebM and PNG sequences** are available for frame animation. Time-lapse recordings export to MP4.
- **Brushes** use `.bwbrush` and `.bwbrushset`. Brushes imported from `.brush`, `.brushset` and `.abr` files may look or behave differently from the originals.

</details>

<details>
<summary><b>Build from source</b></summary>

On Windows x64, install Node.js 22.12 or later and npm. Run these commands in the project directory.

```sh
npm ci
npm run dist
```

The first build downloads the object selection model. The installer and portable executable appear in `release`.

</details>

## License

Layn is based on [WinCreative](https://github.com/lifechangee/WinCreative). The source code is available under the [GNU AGPL version 3 or later](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for component licenses.

Copyright © 2026 WinCreative contributors and Layn contributors.
