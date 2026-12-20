declare module "virtual:signal-engine" {
  const code: string;
  export default code;
  /** Why the engine couldn't be built on the last site build, or "" (vite.config.ts). */
  export const buildError: string;
}
