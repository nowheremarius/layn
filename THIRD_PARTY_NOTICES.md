# Third-party notices

Layn is an independent fork of WinCreative. Both projects use the [GNU Affero General Public License, version 3 or later](LICENSE).

## Runtime components shipped in the application

| Component | Version | License | Link |
|---|---|---|---|
| Electron (incl. Chromium, Node.js, V8, ...) | 44.4.5 | MIT (Electron); Chromium/Node components under their own permissive licenses | https://github.com/electron/electron |
| fflate | 0.8.3 | MIT | https://github.com/101arrowz/fflate |
| ag-psd | 31.0.2 | MIT | https://github.com/Agamnentzar/ag-psd |
| pdf-lib | 1.17.1 | MIT | https://github.com/Hopding/pdf-lib |
| @pdf-lib/standard-fonts (via pdf-lib) | 1.0.0 | MIT | https://github.com/Hopding/pdfkit-standard-fonts |
| @pdf-lib/upng (via pdf-lib) | 1.0.1 | MIT | https://github.com/Hopding/upng |
| UTIF.js (`utif`) | 3.1.0 | MIT | https://github.com/photopea/UTIF.js |
| pako (via pdf-lib, ag-psd, utif) | 2.1.0 | MIT AND Zlib | https://github.com/nodeca/pako |
| base64-js (via ag-psd) | 1.5.1 | MIT | https://github.com/beatgammit/base64-js |
| tslib (via pdf-lib) | 2.8.1 | 0BSD | https://github.com/microsoft/tslib |
| onnxruntime-web (ONNX Runtime Web: WebGPU/WASM runtime, shipped as `ort/*.jsep.{mjs,wasm}`) | 1.30.0 | MIT | https://github.com/microsoft/onnxruntime |
| **MobileSAM** model (ONNX export by Acly: `mobile_sam_image_encoder.onnx`, `sam_mask_decoder_multi.onnx`), bundled | rev 0d3b403 | Apache-2.0 (model); MIT (ONNX export repository) | https://github.com/ChaoningZhang/MobileSAM , https://huggingface.co/Acly/MobileSAM |
| **SAM 2.1 Hiera-Small** ONNX (optional download, not bundled) | rev a7df49d | Apache-2.0 (Meta) | https://github.com/facebookresearch/sam2 , https://huggingface.co/onnx-community/sam2.1-hiera-small-ONNX |
| ffmpeg-static (npm wrapper) | 5.3.0 | GPL-3.0-or-later | https://github.com/eugeneware/ffmpeg-static |
| **FFmpeg 6.1.1 Windows x64 binary** (gyan.dev "essentials" build) | 6.1.1 | **GPL-3.0** (the build enables GPL components such as libx264) | https://www.gyan.dev/ffmpeg/builds/ |

### Smart selection models

* **MobileSAM** (Zhang et al., "Faster Segment Anything: Towards Lightweight SAM for Mobile Applications") is Apache-2.0; the ONNX conversion by Acly is
  MIT-licensed. Files are bundled in `resources/models/fast` (SHA-256 `580f5fb6...760cc749` encoder, `8976b90a...2ffe` decoder, listed in full in
  `src/renderer/src/features/smartselect/models.json`). License text: `resources/licenses/MobileSAM-Apache-2.0.txt`.
* **SAM 2.1** (Meta AI, Apache-2.0) in the ONNX conversion of the `onnx-community` organisation is downloaded **only when the user clicks Download**, from the
  commit-pinned URLs in `models.json`, checked against the listed size and SHA-256 and stored in `<userData>/models`. License text: `resources/licenses/SAM2-Apache-2.0.txt`.
* **ONNX Runtime** (Microsoft, MIT): `resources/licenses/onnxruntime-MIT.txt`.
* No non-commercial-licensed model (e.g. RMBG) is used.

The full license texts of Electron/Chromium are shipped by the installer as `LICENSE.electron.txt` and `LICENSES.chromium.html`
next to the application executable.

### About the bundled FFmpeg

Layn uses FFmpeg only for **video export** (time-lapse and animation to MP4/WebM/GIF). The binary
(`ffmpeg.exe` from `ffmpeg-static`) is **not linked** into Layn; the application starts it as a separate process and
exchanges data over pipes and files. It is distributed alongside the application as an independent program ("mere aggregation").
GPL-3.0 and AGPL-3.0 are mutually compatible (GPL-3.0 section 13 / AGPL-3.0 section 13).

* License text of the binary: `resources/licenses/ffmpeg-GPL-3.0.txt` in the installed application (copied from
  `node_modules/ffmpeg-static/ffmpeg.exe.LICENSE`); build information: `resources/licenses/ffmpeg-README.txt`
  (`ffmpeg.exe.README`).
* **Corresponding source code** for the exact binary: FFmpeg 6.1.1, commit
  [`e38092ef93`](https://github.com/FFmpeg/FFmpeg/commit/e38092ef93), see https://ffmpeg.org/download.html (release 6.1.1
  tarball: https://ffmpeg.org/releases/ffmpeg-6.1.1.tar.xz). Build configuration and the list of third-party libraries are
  in `ffmpeg-README.txt`; the pre-built binary comes from https://www.gyan.dev/ffmpeg/builds/ and was fetched by
  `ffmpeg-static` release `b6.1.1` (https://github.com/eugeneware/ffmpeg-static/releases/tag/b6.1.1).
* You may replace the bundled binary with your own FFmpeg build: place it at `resources/app.asar.unpacked/node_modules/ffmpeg-static/ffmpeg.exe`,
  or put `ffmpeg` on your `PATH` (used as a fallback when the bundled binary is missing).

## Assets

The application icon and all UI artwork were created for this project. No assets from Procreate or Savage Interactive are
included. Brush presets are original parametric definitions. "Procreate" is a trademark of Savage Interactive Pty Ltd;
Layn is not affiliated with or endorsed by it.

## culori

MIT License

Copyright (c) 2018 Dan Burzo

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## spectral.js

MIT License

Copyright (c) 2025 Ronald van Wijnen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## lcms-wasm

The MIT License (MIT)
Copyright (c) 2024 Matt DesLauriers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE
OR OTHER DEALINGS IN THE SOFTWARE.

## Little CMS

MIT License

Copyright (c) 2023 Marti Maria Saguer

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject
to the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
