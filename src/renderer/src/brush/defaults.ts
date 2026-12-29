import type { BrushInput } from '../core/brush'

/**
 * Default brush library: content is data. Each set lists BrushInput presets (partial JSON, filled by
 * normalizeBrush). Ids that existed before the library rewrite are kept (soft-airbrush, hard-round,
 * pencil-6b, ink-pen, watercolor-wet, chalk, smudge-*, eraser-*).
 */
export interface DefaultSet {
  id: string
  name: string
  brushes: BrushInput[]
}

const px = (id: string, name: string, o: Omit<BrushInput, 'id' | 'name'>): BrushInput => ({ id, name, ...o })
const smudge = (id: string, name: string, o: Omit<BrushInput, 'id' | 'name'>): BrushInput => ({ id, name, category: 'smudge', ...o })
const eraser = (id: string, name: string, o: Omit<BrushInput, 'id' | 'name'>): BrushInput => ({ id, name, category: 'erase', ...o })

const inkTaper = { pressure: { start: 0.14, end: 0.27, size: 0.91, opacity: 0, tip: 0.35, pressure: 0.3 }, linked: false }
const softTaper = { pressure: { start: 0.09, end: 0.24, size: 0.68, opacity: 0.3, tip: 0.5, pressure: 0.4 }, linked: false }

export const DEFAULT_SETS: DefaultSet[] = [
  {
    id: 'set-tattoo',
    name: 'Tattoo',
    brushes: [
      px('tattoo-fine', 'Fine Liner', {
        defaultSize: 4, hardness: 1, spacing: 0.035, flow: 1, streamline: 0.45,
        dynamics: { pressureSize: 0.55 }, stab: { streamlinePressure: 0.18 },
        taper: { linked: false, pressure: { start: 0.04, end: 0.15, size: 0.62, tip: 0.4 } }
      }),
      px('tattoo-bold', 'Bold Liner', {
        defaultSize: 13, hardness: 1, spacing: 0.03, flow: 1, streamline: 0.5,
        dynamics: { pressureSize: 0.12 }, stab: { streamlinePressure: 0.3 }
      }),
      px('tattoo-shade', 'Soft Shading', {
        defaultSize: 92, hardness: 0, spacing: 0.04, flow: 0.055, streamline: 0.28,
        dynamics: { pressureSize: 0.28, pressureOpacity: 0.88 }, stab: { streamlinePressure: 0.35 },
        taper: { linked: true, pressure: { start: 0.07, size: 0.12, opacity: 0.7 } }
      }),
      px('tattoo-dot', 'Dotwork', {
        defaultSize: 4, hardness: 1, spacing: 1.95, flow: 1, streamline: 0.22,
        dynamics: { pressureSize: 0.35, pressureOpacity: 0.16 }
      })
    ]
  },
  {
    id: 'set-sketching',
    name: 'Sketching',
    brushes: [
      px('pencil-6b', '6B Pencil', {
        defaultSize: 10, hardness: 0.75, spacing: 0.06, flow: 0.49, streamline: 0.18,
        grain: { texture: 'grain-pencil', scale: 1.2, depth: 0.78, moving: false },
        dynamics: { pressureSize: 0.32, pressureOpacity: 0.84, tiltSize: 1.5, tiltRoundness: 0.5, tiltOpacity: 0.35, tiltGradation: 0.5 },
        shape: { inputStyle: 'azimuth' }
      }),
      px('pencil-hb', 'HB Pencil', {
        defaultSize: 5, hardness: 0.9, spacing: 0.05, flow: 0.64, streamline: 0.24,
        grain: { texture: 'grain-pencil', scale: 1, depth: 0.64 },
        dynamics: { pressureSize: 0.16, pressureOpacity: 0.66, tiltSize: 1, tiltOpacity: 0.3 },
        shape: { inputStyle: 'azimuth' }
      }),
      px('sketch-graphite', 'Soft Graphite', {
        defaultSize: 20, hardness: 0.35, spacing: 0.05, flow: 0.22, streamline: 0.21,
        grain: { texture: 'grain-paper', scale: 1.3, depth: 0.69 },
        dynamics: { pressureSize: 0.38, pressureOpacity: 0.92, tiltSize: 1.4, tiltGradation: 0.8, tiltOpacity: 0.2 }
      }),
      px('sketch-mechanical', 'Mechanical Lead', {
        defaultSize: 3, hardness: 1, spacing: 0.04, flow: 0.96, streamline: 0.28,
        dynamics: { pressureSize: 0.06, pressureOpacity: 0.32 }
      }),
      px('sketch-carpenter', 'Carpenter', {
        defaultSize: 17, hardness: 0.95, roundness: 0.28, angle: 35, spacing: 0.04, flow: 0.61, streamline: 0.19,
        grain: { texture: 'grain-pencil', scale: 1.1, depth: 0.76 },
        dynamics: { pressureSize: 0.26, pressureOpacity: 0.58 }
      }),
      px('sketch-colored', 'Colored Pencil', {
        defaultSize: 9, hardness: 0.8, spacing: 0.05, flow: 0.54, streamline: 0.16,
        grain: { texture: 'grain-rough', scale: 0.9, depth: 0.61 },
        dynamics: { pressureSize: 0.24, pressureOpacity: 0.91 },
        color: { stampJitter: { lightness: 0.06 } }
      }),
      px('sketch-rough', 'Rough Sketch', {
        defaultSize: 13, hardness: 0.7, spacing: 0.09, flow: 0.43, streamline: 0.12,
        grain: { texture: 'grain-charcoal', scale: 1.4, depth: 0.92 },
        path: { lateralJitter: 0.04 },
        dynamics: { pressureSize: 0.41, pressureOpacity: 0.82, sizeJitter: 0.1 }
      })
    ]
  },
  {
    id: 'set-inking',
    name: 'Inking',
    brushes: [
      px('ink-pen', 'Ink Pen', {
        defaultSize: 11, hardness: 1, spacing: 0.03, flow: 1, streamline: 0.48,
        dynamics: { pressureSize: 0.86 }, taper: inkTaper, stab: { streamlinePressure: 0.4 }
      }),
      px('ink-technical', 'Technical Pen', {
        defaultSize: 3, hardness: 1, spacing: 0.03, flow: 1, streamline: 0.42,
        dynamics: { pressureSize: 0 }, stab: { stabilization: 0.35, motionFiltering: 0.25 }
      }),
      px('ink-brushpen', 'Brush Pen', {
        defaultSize: 21, hardness: 0.95, spacing: 0.03, flow: 1, streamline: 0.56,
        dynamics: { pressureSize: 0.94 }, taper: { pressure: { start: 0.3, end: 0.5, size: 1, opacity: 0, tip: 0.2, pressure: 0.5 }, linked: false },
        stab: { streamlinePressure: 0.6 }
      }),
      px('ink-monoline', 'Monoline', {
        defaultSize: 9, hardness: 1, spacing: 0.04, flow: 1, streamline: 0.58,
        dynamics: { pressureSize: 0 }, stab: { stabilization: 0.5, motionFiltering: 0.3 }
      }),
      px('ink-dip', 'Dip Pen', {
        defaultSize: 9, hardness: 1, roundness: 0.7, angle: 20, spacing: 0.03, flow: 1, streamline: 0.44,
        dynamics: { pressureSize: 0.89, speedSize: -0.25 }, taper: softTaper, stab: { streamlinePressure: 0.5 }
      }),
      px('ink-studio', 'Studio Pen', {
        defaultSize: 10, hardness: 0.97, spacing: 0.03, flow: 1, streamline: 0.52,
        dynamics: { pressureSize: 0.68 }, taper: { pressure: { start: 0.1, end: 0.2, size: 0.7, opacity: 0, tip: 0.6, pressure: 0.2 }, linked: false }
      }),
      px('ink-gel', 'Gel Pen', {
        defaultSize: 5, hardness: 0.95, spacing: 0.03, flow: 1, streamline: 0.41,
        dynamics: { pressureSize: 0.36 }, render: { burnt: 0.25 }
      })
    ]
  },
  {
    id: 'set-drawing',
    name: 'Drawing',
    brushes: [
      px('hard-round', 'Hard Round', {
        defaultSize: 24, hardness: 1, spacing: 0.05, flow: 1, streamline: 0.29, dynamics: { pressureSize: 0.6 }
      }),
      px('draw-fineliner', 'Fineliner', {
        defaultSize: 4, hardness: 1, spacing: 0.03, flow: 1, streamline: 0.46, dynamics: { pressureSize: 0.18 }, stab: { motionFiltering: 0.2 }
      }),
      px('draw-marker', 'Marker', {
        defaultSize: 32, hardness: 0.9, roundness: 0.6, angle: 40, spacing: 0.04, flow: 1, streamline: 0.26,
        render: { mode: 'uniformedGlaze' }, opacity: 0.85, dynamics: { pressureSize: 0.06, pressureOpacity: 0 }
      }),
      px('draw-felt', 'Felt Tip', {
        defaultSize: 15, hardness: 0.85, spacing: 0.04, flow: 1, streamline: 0.34,
        render: { mode: 'uniformedGlaze' }, opacity: 0.9, dynamics: { pressureSize: 0.31 },
        grain: { texture: 'grain-noise', scale: 0.8, depth: 0.18 }
      }),
      px('draw-crayon', 'Wax Crayon', {
        defaultSize: 22, tipTexture: 'tip-crayon', spacing: 0.08, flow: 0.68, streamline: 0.14,
        grain: { texture: 'grain-rough', scale: 1, depth: 0.72 },
        dynamics: { pressureSize: 0.39, pressureOpacity: 0.61, angleJitter: 180 }
      }),
      px('draw-pastel', 'Soft Pastel', {
        defaultSize: 46, tipTexture: 'tip-charcoal', spacing: 0.09, flow: 0.42, streamline: 0.18,
        grain: { texture: 'grain-canvas', scale: 1.2, depth: 0.73 },
        dynamics: { pressureSize: 0.42, pressureOpacity: 0.74, angleJitter: 180 }
      })
    ]
  },
  {
    id: 'set-calligraphy',
    name: 'Calligraphy',
    brushes: [
      px('cal-chisel', 'Chisel Nib', {
        defaultSize: 23, hardness: 1, roundness: 0.18, angle: 40, spacing: 0.025, flow: 1, streamline: 0.47, dynamics: { pressureSize: 0.14 }
      }),
      px('cal-broad', 'Broad Edge', {
        defaultSize: 35, hardness: 1, roundness: 0.1, angle: 30, spacing: 0.025, flow: 1, streamline: 0.42, dynamics: { pressureSize: 0.08 }
      }),
      px('cal-lettering', 'Brush Lettering', {
        defaultSize: 25, hardness: 0.98, spacing: 0.026, flow: 1, streamline: 0.62,
        dynamics: { pressureSize: 0.92 }, taper: inkTaper, stab: { streamlinePressure: 0.7 }
      }),
      px('cal-italic', 'Italic Nib', {
        defaultSize: 12, hardness: 1, roundness: 0.3, angle: 45, spacing: 0.025, flow: 1, streamline: 0.48,
        dynamics: { pressureSize: 0.29 }, taper: softTaper
      }),
      px('cal-flex', 'Flex Nib', {
        defaultSize: 19, hardness: 1, roundness: 0.5, angle: 55, spacing: 0.026, flow: 1, streamline: 0.55,
        dynamics: { pressureSize: 0.96, speedSize: -0.3 }, stab: { streamlinePressure: 0.5 }
      })
    ]
  },
  {
    id: 'set-painting',
    name: 'Painting',
    brushes: [
      px('paint-round', 'Round Brush', {
        defaultSize: 44, hardness: 0.8, spacing: 0.05, flow: 0.68, streamline: 0.29,
        dynamics: { pressureSize: 0.64, pressureOpacity: 0.36 }
      }),
      px('paint-flat', 'Flat Brush', {
        defaultSize: 56, tipTexture: 'tip-flat', spacing: 0.045, flow: 0.73, streamline: 0.23, shape: { follow: 1 },
        grain: { texture: 'grain-canvas', scale: 1.1, depth: 0.29 }, dynamics: { pressureSize: 0.24 }
      }),
      px('paint-oil', 'Oil Bristle', {
        defaultSize: 64, tipTexture: 'tip-oil', spacing: 0.055, flow: 0.86, streamline: 0.22, shape: { follow: 1 },
        render: { mode: 'uniformBlending' }, wet: { dilution: 0.15, charge: 0.6, attack: 0.7, pull: 0.55, grade: 0.4, blur: 0.05 },
        dynamics: { pressureSize: 0.41, pressureOpacity: 0.35 }
      }),
      px('paint-gouache', 'Gouache', {
        defaultSize: 46, hardness: 0.75, spacing: 0.05, flow: 0.94, streamline: 0.26,
        render: { mode: 'uniformedGlaze' }, grain: { texture: 'grain-watercolor', scale: 1.2, depth: 0.23 },
        dynamics: { pressureSize: 0.33, pressureOpacity: 0.12 }
      }),
      px('paint-impasto', 'Impasto', {
        defaultSize: 74, tipTexture: 'tip-bristle', spacing: 0.06, flow: 0.96, streamline: 0.21, shape: { follow: 1 },
        render: { mode: 'heavyGlaze', burnt: 0.35 }, grain: { texture: 'grain-canvas', scale: 0.8, depth: 0.58, moving: true, movement: 1 },
        dynamics: { pressureSize: 0.32, pressureOpacity: 0.25 }
      }),
      px('paint-knife', 'Palette Knife', {
        defaultSize: 92, tipTexture: 'tip-square', roundness: 0.3, spacing: 0.04, flow: 1, streamline: 0.24, shape: { follow: 1 },
        render: { mode: 'intenseBlending' }, wet: { dilution: 0.05, charge: 0.4, attack: 0.9, pull: 0.85, grade: 0.15 },
        dynamics: { pressureSize: 0.06 }
      }),
      px('paint-soft', 'Blend Brush', {
        defaultSize: 85, hardness: 0.45, spacing: 0.05, flow: 0.64, streamline: 0.31,
        render: { mode: 'uniformBlending' }, wet: { dilution: 0.4, charge: 0.3, attack: 0.5, pull: 0.7, blur: 0.2 },
        dynamics: { pressureSize: 0.22, pressureOpacity: 0.48 }
      })
    ]
  },
  {
    id: 'set-artistic',
    name: 'Artistic',
    brushes: [
      px('art-dry', 'Dry Brush', {
        defaultSize: 66, tipTexture: 'tip-dry', spacing: 0.09, flow: 0.73, streamline: 0.21, shape: { follow: 1 },
        grain: { texture: 'grain-rough', scale: 1, depth: 0.64 }, dynamics: { pressureSize: 0.39, pressureOpacity: 0.53 }
      }),
      px('art-sponge', 'Sponge', {
        defaultSize: 84, tipTexture: 'tip-sponge', spacing: 0.24, flow: 0.55, streamline: 0.16, shape: { count: 1 },
        dynamics: { pressureSize: 0.24, pressureOpacity: 0.52, angleJitter: 180 }
      }),
      px('art-stipple', 'Stippler', {
        defaultSize: 36, tipTexture: 'tip-stipple', spacing: 0.32, flow: 0.96, streamline: 0.18,
        dynamics: { pressureSize: 0.19, angleJitter: 180, scatter: 0.05 }
      }),
      px('art-leaves', 'Leaf Scatter', {
        defaultSize: 46, tipTexture: 'tip-leaf', spacing: 0.81, flow: 1, streamline: 0.17,
        shape: { count: 2, follow: 0.4 }, dynamics: { pressureSize: 0.42, angleJitter: 180, sizeJitter: 0.4 },
        path: { lateralJitter: 0.7 }, color: { stampJitter: { hue: 0.04, lightness: 0.2, saturation: 0.15 } }
      }),
      px('art-hair', 'Hair Bristle', {
        defaultSize: 44, tipTexture: 'tip-hair', spacing: 0.045, flow: 0.78, streamline: 0.46, shape: { follow: 1 },
        dynamics: { pressureSize: 0.38, pressureOpacity: 0.34 }
      }),
      px('art-splat', 'Ink Splash', {
        defaultSize: 74, tipTexture: 'tip-splash', spacing: 0.64, flow: 1, streamline: 0.08,
        dynamics: { pressureSize: 0.47, angleJitter: 180, sizeJitter: 0.5 }
      })
    ]
  },
  {
    id: 'set-airbrushing',
    name: 'Airbrushing',
    brushes: [
      px('soft-airbrush', 'Soft Airbrush', {
        defaultSize: 104, hardness: 0, spacing: 0.04, flow: 0.06, streamline: 0.24, dynamics: { pressureSize: 0.16, pressureOpacity: 0.77 }
      }),
      px('air-hard', 'Hard Airbrush', {
        defaultSize: 55, hardness: 0.6, spacing: 0.04, flow: 0.1, streamline: 0.26, dynamics: { pressureSize: 0.06, pressureOpacity: 0.68 }
      }),
      px('air-medium', 'Medium Airbrush', {
        defaultSize: 84, hardness: 0.3, spacing: 0.045, flow: 0.09, streamline: 0.25, dynamics: { pressureSize: 0.13, pressureOpacity: 0.71 }
      }),
      px('air-speckle', 'Speckle Spray', {
        defaultSize: 98, tipTexture: 'tip-spray', spacing: 0.16, flow: 0.68, streamline: 0.16,
        dynamics: { pressureSize: 0.26, pressureOpacity: 0.44, angleJitter: 180 }
      }),
      px('air-grain', 'Grainy Airbrush', {
        defaultSize: 96, hardness: 0.1, spacing: 0.05, flow: 0.15, streamline: 0.24,
        grain: { texture: 'grain-noise', scale: 0.7, depth: 0.82 }, dynamics: { pressureSize: 0.18, pressureOpacity: 0.62 }
      }),
      px('air-glow', 'Glow Spray', {
        defaultSize: 148, hardness: 0, spacing: 0.04, flow: 0.04, streamline: 0.27, render: { blendMode: 'screen' },
        dynamics: { pressureSize: 0.14, pressureOpacity: 0.78 }
      })
    ]
  },
  {
    id: 'set-textures',
    name: 'Textures',
    brushes: [
      px('tex-canvas', 'Canvas Texture', {
        defaultSize: 105, hardness: 0.85, spacing: 0.05, flow: 0.66, grain: { texture: 'grain-canvas', scale: 1, depth: 0.86 }, dynamics: { pressureSize: 0.13 }
      }),
      px('tex-paper', 'Paper Grain', {
        defaultSize: 85, hardness: 0.7, spacing: 0.05, flow: 0.58, grain: { texture: 'grain-rough', scale: 1.4, depth: 0.78 }, dynamics: { pressureSize: 0.12 }
      }),
      px('tex-concrete', 'Concrete', {
        defaultSize: 118, hardness: 0.7, spacing: 0.05, flow: 0.76, grain: { texture: 'grain-concrete', scale: 1.5, depth: 0.96 }, dynamics: { pressureSize: 0.21 }
      }),
      px('tex-halftone', 'Halftone Dots', {
        defaultSize: 110, hardness: 0.9, spacing: 0.04, flow: 1, grain: { texture: 'grain-halftone', scale: 0.7, depth: 1, blend: 'subtract' },
        dynamics: { pressureSize: 0.06, pressureOpacity: 0.42 }
      }),
      px('tex-hatch', 'Hatching', {
        defaultSize: 96, hardness: 0.9, spacing: 0.04, flow: 1, grain: { texture: 'grain-hatch', scale: 0.8, depth: 0.94 }, dynamics: { pressureSize: 0.08 }
      }),
      px('tex-linen', 'Linen', {
        defaultSize: 104, hardness: 0.8, spacing: 0.05, flow: 0.76, grain: { texture: 'grain-linen', scale: 1, depth: 0.88 }, dynamics: { pressureSize: 0.11 }
      }),
      px('tex-sand', 'Sandstone', {
        defaultSize: 92, hardness: 0.7, spacing: 0.05, flow: 0.72, grain: { texture: 'grain-sand', scale: 1, depth: 0.91 }, dynamics: { pressureSize: 0.21 }
      }),
      px('tex-wood', 'Wood Grain', {
        defaultSize: 124, hardness: 0.8, spacing: 0.05, flow: 0.82, grain: { texture: 'grain-wood', scale: 1.2, depth: 0.95 }, dynamics: { pressureSize: 0.09 }
      })
    ]
  },
  {
    id: 'set-charcoals',
    name: 'Charcoals',
    brushes: [
      px('char-stick', 'Charcoal Stick', {
        defaultSize: 41, tipTexture: 'tip-charcoal', spacing: 0.08, flow: 0.66, streamline: 0.16,
        grain: { texture: 'grain-charcoal', scale: 1.2, depth: 0.82 }, dynamics: { pressureSize: 0.42, pressureOpacity: 0.74, angleJitter: 180 }
      }),
      px('char-vine', 'Vine Charcoal', {
        defaultSize: 19, tipTexture: 'tip-charcoal', spacing: 0.07, flow: 0.36, streamline: 0.13,
        grain: { texture: 'grain-paper', scale: 1.2, depth: 0.79 }, dynamics: { pressureSize: 0.36, pressureOpacity: 0.91, angleJitter: 180 }
      }),
      px('char-compressed', 'Compressed', {
        defaultSize: 34, tipTexture: 'tip-chalk', spacing: 0.06, flow: 0.94, streamline: 0.17,
        grain: { texture: 'grain-charcoal', scale: 1, depth: 0.68 }, dynamics: { pressureSize: 0.31, pressureOpacity: 0.39, angleJitter: 180 }
      }),
      px('chalk', 'Chalk', {
        defaultSize: 45, tipTexture: 'tip-chalk', spacing: 0.11, flow: 0.76, streamline: 0.16,
        grain: { texture: 'grain-canvas', scale: 1.2, depth: 0.79 }, dynamics: { pressureSize: 0.39, pressureOpacity: 0.48, angleJitter: 180, scatter: 0.06 }
      }),
      px('char-pencil', 'Charcoal Pencil', {
        defaultSize: 9, hardness: 0.7, spacing: 0.05, flow: 0.62, streamline: 0.21,
        grain: { texture: 'grain-charcoal', scale: 1, depth: 0.76 }, dynamics: { pressureSize: 0.31, pressureOpacity: 0.78, tiltSize: 1.5, tiltGradation: 0.5 }
      })
    ]
  },
  {
    id: 'set-water',
    name: 'Water',
    brushes: [
      px('watercolor-wet', 'Watercolor Wet', {
        defaultSize: 85, hardness: 0.35, spacing: 0.07, flow: 0.16, opacity: 0.75, wetEdge: 0.75, streamline: 0.27,
        grain: { texture: 'grain-paper', scale: 1.5, depth: 0.43 },
        dynamics: { pressureSize: 0.42, pressureOpacity: 0.56, sizeJitter: 0.05, opacityJitter: 0.2 }
      }),
      px('water-dry', 'Watercolor Dry', {
        defaultSize: 66, hardness: 0.5, spacing: 0.07, flow: 0.25, opacity: 0.8, wetEdge: 0.4, streamline: 0.21,
        grain: { texture: 'grain-watercolor', scale: 1, depth: 0.83 }, dynamics: { pressureSize: 0.36, pressureOpacity: 0.62 }
      }),
      px('water-wash', 'Wash', {
        defaultSize: 175, hardness: 0.2, spacing: 0.06, flow: 0.08, opacity: 0.6, wetEdge: 0.85, streamline: 0.33,
        grain: { texture: 'grain-watercolor', scale: 1.5, depth: 0.26 }, dynamics: { pressureSize: 0.14, pressureOpacity: 0.49 }
      }),
      px('water-bloom', 'Bloom', {
        defaultSize: 96, tipTexture: 'tip-blot', spacing: 0.12, flow: 0.18, opacity: 0.8, wetEdge: 0.9, streamline: 0.21,
        dynamics: { pressureSize: 0.38, angleJitter: 180, opacityJitter: 0.3, sizeJitter: 0.2 }
      }),
      px('water-ink', 'Ink Wash', {
        defaultSize: 44, hardness: 0.4, spacing: 0.05, flow: 0.32, opacity: 0.85, wetEdge: 0.5, streamline: 0.44,
        dynamics: { pressureSize: 0.63, pressureOpacity: 0.64 }, taper: softTaper
      })
    ]
  },
  {
    id: 'set-elements',
    name: 'Elements',
    brushes: [
      px('el-grass', 'Grass', {
        defaultSize: 72, tipTexture: 'tip-grass', spacing: 0.41, flow: 1, streamline: 0.18, shape: { follow: 0, count: 1 },
        dynamics: { pressureSize: 0.31, sizeJitter: 0.35, angleJitter: 25 }, color: { stampJitter: { lightness: 0.15, hue: 0.03 } }
      }),
      px('el-stars', 'Stars', {
        defaultSize: 26, tipTexture: 'tip-star', spacing: 1.72, flow: 1, streamline: 0.07,
        dynamics: { pressureSize: 0.44, angleJitter: 180, sizeJitter: 0.6 }, path: { lateralJitter: 0.5 }
      }),
      px('el-clouds', 'Clouds', {
        defaultSize: 145, tipTexture: 'tip-blot', spacing: 0.19, flow: 0.16, streamline: 0.25,
        dynamics: { pressureSize: 0.28, angleJitter: 180, sizeJitter: 0.35, opacityJitter: 0.3 }, path: { lateralJitter: 0.25 }
      }),
      px('el-rain', 'Rain', {
        defaultSize: 34, hardness: 1, roundness: 0.06, angle: 75, spacing: 1.84, flow: 0.82, streamline: 0.14,
        dynamics: { pressureSize: 0.18, sizeJitter: 0.4, opacityJitter: 0.5 }, path: { lateralJitter: 4, linearJitter: 1 }
      }),
      px('el-foliage', 'Foliage', {
        defaultSize: 64, tipTexture: 'tip-leaf', spacing: 0.52, flow: 1, streamline: 0.22, shape: { count: 3 },
        dynamics: { angleJitter: 180, sizeJitter: 0.5 }, path: { lateralJitter: 0.9 },
        color: { stampJitter: { lightness: 0.2, saturation: 0.2, hue: 0.05 } }
      })
    ]
  },
  {
    id: 'set-spraypaints',
    name: 'Spraypaints',
    brushes: [
      px('spray-can', 'Spray Can', {
        defaultSize: 84, hardness: 0.1, spacing: 0.04, flow: 0.13, streamline: 0.22,
        grain: { texture: 'grain-noise', scale: 0.6, depth: 0.61, moving: true, movement: 0.3 }, dynamics: { pressureSize: 0.16, pressureOpacity: 0.63 }
      }),
      px('spray-fat', 'Fat Cap', {
        defaultSize: 150, hardness: 0.05, spacing: 0.04, flow: 0.16, streamline: 0.23, dynamics: { pressureSize: 0.18, pressureOpacity: 0.56 },
        render: { mode: 'intenseGlaze' }
      }),
      px('spray-splatter', 'Splatter', {
        defaultSize: 116, tipTexture: 'tip-splatter', spacing: 0.66, flow: 1, streamline: 0.08,
        dynamics: { pressureSize: 0.43, angleJitter: 180, sizeJitter: 0.4 }, path: { lateralJitter: 0.3 }
      }),
      px('spray-fine', 'Fine Mist', {
        defaultSize: 64, tipTexture: 'tip-spray', spacing: 0.12, flow: 0.67, streamline: 0.18,
        dynamics: { pressureSize: 0.24, pressureOpacity: 0.56, angleJitter: 180 }
      })
    ]
  },
  {
    id: 'set-abstract',
    name: 'Abstract',
    brushes: [
      px('abs-rainbow', 'Rainbow Stroke', {
        defaultSize: 46, hardness: 0.7, spacing: 0.04, flow: 0.97, streamline: 0.36,
        color: { strokeJitter: { hue: 1 }, pressure: { hue: 0.2 } }, dynamics: { pressureSize: 0.47 }
      }),
      px('abs-confetti', 'Confetti', {
        defaultSize: 28, tipTexture: 'tip-square', spacing: 1.85, flow: 1, streamline: 0.13,
        dynamics: { pressureSize: 0.46, angleJitter: 180, sizeJitter: 0.5 }, path: { lateralJitter: 1.5 },
        color: { stampJitter: { hue: 1, saturation: 0.1, lightness: 0.1 } }
      }),
      px('abs-scatter', 'Color Scatter', {
        defaultSize: 56, tipTexture: 'tip-blot', spacing: 0.53, flow: 0.83, streamline: 0.16,
        dynamics: { pressureSize: 0.41, angleJitter: 180, sizeJitter: 0.4 }, path: { lateralJitter: 0.6 },
        color: { stampJitter: { hue: 0.15, lightness: 0.25, saturation: 0.3 } }
      }),
      px('abs-dual', 'Textured Blob', {
        defaultSize: 80, hardness: 0.85, spacing: 0.06, flow: 0.83, streamline: 0.26,
        dual: { enabled: true, mode: 'multiply', size: 0.8, brush: { id: 'abs-dual-2', name: 'Grain dab', tipTexture: 'tip-sponge', spacing: 0.25, dynamics: { angleJitter: 180, pressureSize: 0 } } },
        dynamics: { pressureSize: 0.4 }
      }),
      px('abs-gradient', 'Two-tone', {
        defaultSize: 70, hardness: 0.8, spacing: 0.04, flow: 0.82, streamline: 0.38,
        color: { pressure: { secondary: 1 } }, dynamics: { pressureSize: 0.42 }
      })
    ]
  },
  {
    id: 'set-vintage',
    name: 'Vintage',
    brushes: [
      px('vin-typewriter', 'Typewriter Ink', {
        defaultSize: 12, tipTexture: 'tip-sponge', spacing: 0.33, flow: 0.83, streamline: 0.16,
        grain: { texture: 'grain-paper', scale: 1, depth: 0.69 }, dynamics: { pressureSize: 0.13, angleJitter: 180, opacityJitter: 0.3 }
      }),
      px('vin-etching', 'Etching Line', {
        defaultSize: 4, hardness: 1, spacing: 0.04, flow: 0.98, streamline: 0.38, dynamics: { pressureSize: 0.29 },
        grain: { texture: 'grain-linen', scale: 0.7, depth: 0.42 }, stab: { motionFiltering: 0.2 }
      }),
      px('vin-litho', 'Lithograph Crayon', {
        defaultSize: 32, tipTexture: 'tip-crayon', spacing: 0.08, flow: 0.75, streamline: 0.13,
        grain: { texture: 'grain-sand', scale: 1, depth: 0.88, blend: 'subtract' }, dynamics: { pressureSize: 0.39, angleJitter: 180 }
      }),
      px('vin-stamp', 'Rubber Stamp', {
        defaultSize: 72, tipTexture: 'tip-sponge', spacing: 0.4, flow: 1, streamline: 0.15,
        grain: { texture: 'grain-rough', scale: 1, depth: 0.82 }, dynamics: { angleJitter: 180 }
      })
    ]
  },
  {
    id: 'set-luminance',
    name: 'Luminance',
    brushes: [
      px('lum-glow', 'Soft Glow', {
        defaultSize: 144, hardness: 0, spacing: 0.04, flow: 0.05, streamline: 0.24, render: { blendMode: 'screen' },
        dynamics: { pressureSize: 0.16, pressureOpacity: 0.75 }
      }),
      px('lum-light', 'Light Beam', {
        defaultSize: 26, hardness: 0.3, spacing: 0.03, flow: 0.23, streamline: 0.55, render: { blendMode: 'add' },
        dynamics: { pressureSize: 0.38, pressureOpacity: 0.55 }, taper: softTaper
      }),
      px('lum-dodge', 'Dodge', {
        defaultSize: 105, hardness: 0.2, spacing: 0.05, flow: 0.1, streamline: 0.25, render: { blendMode: 'colorDodge' },
        dynamics: { pressureSize: 0.14, pressureOpacity: 0.72 }
      }),
      px('lum-burn', 'Burn', {
        defaultSize: 112, hardness: 0.2, spacing: 0.05, flow: 0.11, streamline: 0.26, render: { blendMode: 'multiply' },
        dynamics: { pressureSize: 0.17, pressureOpacity: 0.74 }
      }),
      px('lum-lightness', 'Lightness Only', {
        defaultSize: 86, hardness: 0.3, spacing: 0.05, flow: 0.21, streamline: 0.24, render: { luminance: true },
        dynamics: { pressureSize: 0.14, pressureOpacity: 0.66 }
      })
    ]
  },
  {
    id: 'set-industrial',
    name: 'Industrial',
    brushes: [
      px('ind-rust', 'Rust', {
        defaultSize: 94, tipTexture: 'tip-sponge', spacing: 0.24, flow: 0.48, streamline: 0.16,
        grain: { texture: 'grain-concrete', scale: 1.2, depth: 0.82 }, dynamics: { angleJitter: 180, pressureOpacity: 0.56 },
        color: { stampJitter: { lightness: 0.2, hue: 0.03 } }
      }),
      px('ind-scratch', 'Scratches', {
        defaultSize: 15, tipTexture: 'tip-hair', spacing: 0.08, flow: 0.92, streamline: 0.27, shape: { follow: 1 },
        dynamics: { pressureSize: 0.31, sizeJitter: 0.3 }
      }),
      px('ind-stencil', 'Stencil Spray', {
        defaultSize: 104, hardness: 0.95, spacing: 0.04, flow: 0.34, streamline: 0.24,
        grain: { texture: 'grain-halftone', scale: 0.6, depth: 0.79 }, dynamics: { pressureSize: 0.06 }
      }),
      px('ind-grime', 'Grime', {
        defaultSize: 116, hardness: 0.3, spacing: 0.07, flow: 0.24, streamline: 0.19,
        grain: { texture: 'grain-concrete', scale: 1.6, depth: 0.89 }, dynamics: { pressureSize: 0.27, pressureOpacity: 0.63 }
      })
    ]
  },
  {
    id: 'set-organic',
    name: 'Organic',
    brushes: [
      px('org-moss', 'Moss', {
        defaultSize: 74, tipTexture: 'tip-sponge', spacing: 0.36, flow: 0.81, streamline: 0.16, shape: { count: 3 },
        path: { lateralJitter: 0.5 }, dynamics: { angleJitter: 180, sizeJitter: 0.4 },
        color: { stampJitter: { lightness: 0.25, hue: 0.06, saturation: 0.2 } }
      }),
      px('org-fur', 'Fur', {
        defaultSize: 35, tipTexture: 'tip-hair', spacing: 0.08, flow: 0.84, streamline: 0.47, shape: { follow: 1 },
        dynamics: { pressureSize: 0.43, sizeJitter: 0.2 }, color: { stampJitter: { lightness: 0.12 } }
      }),
      px('org-bark', 'Bark', {
        defaultSize: 104, hardness: 0.7, spacing: 0.05, flow: 0.82, streamline: 0.23,
        grain: { texture: 'grain-wood', scale: 1.4, depth: 0.96, blend: 'subtract' }, dynamics: { pressureSize: 0.13 }
      }),
      px('org-bubbles', 'Bubbles', {
        defaultSize: 49, hardness: 0.9, spacing: 1.46, flow: 0.41, streamline: 0.15,
        grain: { texture: 'grain-bubbles', scale: 1, depth: 0.43 }, dynamics: { sizeJitter: 0.7 }, path: { lateralJitter: 1 }
      })
    ]
  },
  {
    id: 'set-retro',
    name: 'Retro',
    brushes: [
      px('ret-halftone', 'Comic Halftone', {
        defaultSize: 96, hardness: 1, spacing: 0.04, flow: 1, streamline: 0.24,
        grain: { texture: 'grain-halftone', scale: 0.5, depth: 1, blend: 'subtract' }, render: { alphaThreshold: 0.5 }, dynamics: { pressureSize: 0.06 }
      }),
      px('ret-pixel', 'Pixel Block', {
        defaultSize: 10, tipTexture: 'tip-square', spacing: 0.85, flow: 1, streamline: 0, dynamics: { pressureSize: 0 }, render: { alphaThreshold: 0.3 }
      }),
      px('ret-scanline', 'Scanline', {
        defaultSize: 75, hardness: 1, spacing: 0.04, flow: 1, streamline: 0.25,
        grain: { texture: 'grain-hatch', scale: 0.4, depth: 1, blend: 'linearBurn', rotation: 45 }, dynamics: { pressureSize: 0.04 }
      }),
      px('ret-neon', 'Neon Tube', {
        defaultSize: 16, hardness: 0.5, spacing: 0.03, flow: 0.77, streamline: 0.57, render: { burnt: 0, blendMode: 'normal' },
        dynamics: { pressureSize: 0.23 }, dual: { enabled: true, mode: 'lighten', size: 2.4, opacity: 0.35, flow: 0.5, brush: { id: 'ret-neon-2', name: 'Glow', hardness: 0, spacing: 0.06, dynamics: { pressureSize: 0 } } }
      })
    ]
  },
  {
    id: 'set-touchups',
    name: 'Touchups',
    brushes: [
      smudge('smudge-soft', 'Soft Smudge', { defaultSize: 74, hardness: 0.3, spacing: 0.05, smudgeStrength: 0.6, streamline: 0.24, dynamics: { pressureSize: 0, pressureOpacity: 0.81 } }),
      smudge('smudge-bristle', 'Bristle Smudge', {
        defaultSize: 58, tipTexture: 'tip-bristle', spacing: 0.06, smudgeStrength: 0.75, shape: { follow: 1 }, dynamics: { pressureSize: 0.27, pressureOpacity: 0.58 }
      }),
      smudge('smudge-blur', 'Blur', { defaultSize: 88, hardness: 0.2, spacing: 0.04, smudgeStrength: 0.5, wet: { blur: 0.9 }, dynamics: { pressureSize: 0, pressureOpacity: 0.72 } }),
      smudge('smudge-dry', 'Dry Smear', {
        defaultSize: 69, tipTexture: 'tip-dry', spacing: 0.07, smudgeStrength: 0.85, shape: { follow: 1 }, grain: { texture: 'grain-rough', scale: 1, depth: 0.64 }, dynamics: { pressureOpacity: 0.53 }
      }),
      smudge('smudge-finger', 'Finger', { defaultSize: 36, hardness: 0.7, spacing: 0.04, smudgeStrength: 0.9, dynamics: { pressureSize: 0.37, pressureOpacity: 0.41 } }),
      eraser('eraser-hard', 'Hard Eraser', { defaultSize: 32, hardness: 1, spacing: 0.04, streamline: 0.28, dynamics: { pressureSize: 0.36 } }),
      eraser('eraser-soft', 'Soft Eraser', { defaultSize: 80, hardness: 0.1, spacing: 0.05, flow: 0.27, dynamics: { pressureSize: 0.26, pressureOpacity: 0.74 } }),
      eraser('eraser-pencil', 'Pencil Eraser', {
        defaultSize: 12, hardness: 0.85, spacing: 0.05, flow: 0.48, grain: { texture: 'grain-pencil', scale: 1, depth: 0.59 }, dynamics: { pressureSize: 0.31, pressureOpacity: 0.71 }
      }),
      eraser('eraser-chalk', 'Chalk Eraser', {
        defaultSize: 46, tipTexture: 'tip-chalk', spacing: 0.1, flow: 0.72, grain: { texture: 'grain-canvas', scale: 1.2, depth: 0.68 }, dynamics: { pressureSize: 0.38, angleJitter: 180 }
      })
    ]
  }
]
