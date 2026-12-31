declare module 'spectral.js' {
  export class Color {
    constructor(hex: string)
    toString(options: { format: 'hex' }): string
  }
  export function mix(...paints: [Color, number][]): Color
}
declare module 'lcms-wasm/dist/lcms.wasm?url&inline' {
  const data: string
  export default data
}
declare module 'lcms-wasm' {
  export const TYPE_RGB_8: number, TYPE_CMYK_8: number
  export function instantiate(options: { wasmBinary: Uint8Array }): Promise<{
    HEAPU8: Uint8Array
    _malloc(size: number): number
    _free(pointer: number): void
    _cmsOpenProfileFromMem(pointer: number, size: number): number
    cmsCreateTransform(
      src: number,
      input: number,
      dest: number,
      output: number,
      intent: number,
      flags: number
    ): number
    cmsDoTransform(handle: number, input: Uint8Array, count: number): Uint8Array
    cmsCloseProfile(handle: number): void
    cmsDeleteTransform(handle: number): void
  }>
}
