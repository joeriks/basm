declare namespace __AdaptedExports {
  /** Exported memory */
  export const memory: WebAssembly.Memory;
  /**
   * assembly/index/getInBufPtr
   * @returns `usize`
   */
  export function getInBufPtr(): number;
  /**
   * assembly/index/getInBufCap
   * @returns `i32`
   */
  export function getInBufCap(): number;
  /**
   * assembly/index/getOutBufPtr
   * @returns `usize`
   */
  export function getOutBufPtr(): number;
  /**
   * assembly/index/getOutBufLen
   * @returns `i32`
   */
  export function getOutBufLen(): number;
  /**
   * assembly/index/clearOutBuf
   */
  export function clearOutBuf(): void;
  /**
   * assembly/index/init
   */
  export function init(): void;
  /**
   * assembly/index/setSeed
   * @param seed `u32`
   */
  export function setSeed(seed: number): void;
  /**
   * assembly/index/setTerminalSize
   * @param cols `i32`
   * @param rows `i32`
   */
  export function setTerminalSize(cols: number, rows: number): void;
  /**
   * assembly/index/getTerminalCols
   * @returns `i32`
   */
  export function getTerminalCols(): number;
  /**
   * assembly/index/getTerminalRows
   * @returns `i32`
   */
  export function getTerminalRows(): number;
  /**
   * assembly/index/loadProgram
   * @param byteLen `i32`
   * @returns `i32`
   */
  export function loadProgram(byteLen: number): number;
  /**
   * assembly/index/hotReloadProgram
   * @param byteLen `i32`
   * @returns `i32`
   */
  export function hotReloadProgram(byteLen: number): number;
  /**
   * assembly/index/getHotReloadChangedLines
   * @returns `i32`
   */
  export function getHotReloadChangedLines(): number;
  /**
   * assembly/index/evalLine
   * @param byteLen `i32`
   * @returns `i32`
   */
  export function evalLine(byteLen: number): number;
  /**
   * assembly/index/startRun
   * @param startLine `i32`
   * @returns `i32`
   */
  export function startRun(startLine: number): number;
  /**
   * assembly/index/contRun
   * @returns `i32`
   */
  export function contRun(): number;
  /**
   * assembly/index/step
   * @param maxOps `i32`
   * @returns `i32`
   */
  export function step(maxOps: number): number;
  /**
   * assembly/index/provideInput
   * @param byteLen `i32`
   * @returns `i32`
   */
  export function provideInput(byteLen: number): number;
  /**
   * assembly/index/breakExecution
   */
  export function breakExecution(): void;
  /**
   * assembly/index/pushKey
   * @param code `i32`
   */
  export function pushKey(code: number): void;
  /**
   * assembly/index/getStatus
   * @returns `i32`
   */
  export function getStatus(): number;
  /**
   * assembly/index/getSleepMs
   * @returns `i32`
   */
  export function getSleepMs(): number;
  /**
   * assembly/index/getCurrentLine
   * @returns `i32`
   */
  export function getCurrentLine(): number;
  /**
   * assembly/index/getLineCount
   * @returns `i32`
   */
  export function getLineCount(): number;
  /**
   * assembly/index/getScreenClearedFlag
   * @returns `i32`
   */
  export function getScreenClearedFlag(): number;
  /**
   * assembly/index/getGfxWidth
   * @returns `i32`
   */
  export function getGfxWidth(): number;
  /**
   * assembly/index/getGfxHeight
   * @returns `i32`
   */
  export function getGfxHeight(): number;
  /**
   * assembly/index/setGfxResolution
   * @param w `i32`
   * @param h `i32`
   */
  export function setGfxResolution(w: number, h: number): void;
  /**
   * assembly/index/getGfxBufPtr
   * @returns `usize`
   */
  export function getGfxBufPtr(): number;
  /**
   * assembly/index/isGfxDirty
   * @returns `i32`
   */
  export function isGfxDirty(): number;
  /**
   * assembly/index/isGfxActive
   * @returns `i32`
   */
  export function isGfxActive(): number;
  /**
   * assembly/index/clearGfx
   * @param color `i32`
   */
  export function clearGfx(color: number): void;
  /**
   * assembly/index/getPhysActiveCount
   * @returns `i32`
   */
  export function getPhysActiveCount(): number;
  /**
   * assembly/index/getPhysBodyActive
   * @param id `i32`
   * @returns `i32`
   */
  export function getPhysBodyActive(id: number): number;
  /**
   * assembly/index/getPhysBodyX
   * @param id `i32`
   * @returns `f64`
   */
  export function getPhysBodyX(id: number): number;
  /**
   * assembly/index/getPhysBodyY
   * @param id `i32`
   * @returns `f64`
   */
  export function getPhysBodyY(id: number): number;
  /**
   * assembly/index/getPhysBodyAngleDeg
   * @param id `i32`
   * @returns `f64`
   */
  export function getPhysBodyAngleDeg(id: number): number;
  /**
   * assembly/index/exportProgramSource
   * @returns `i32`
   */
  export function exportProgramSource(): number;
  /**
   * assembly/index/getChainTargetLen
   * @returns `i32`
   */
  export function getChainTargetLen(): number;
}
/** Instantiates the compiled WebAssembly module with the given imports. */
export declare function instantiate(module: WebAssembly.Module, imports: {
  env: unknown,
}): Promise<typeof __AdaptedExports>;
