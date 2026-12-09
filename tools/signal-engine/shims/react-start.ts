// The PC engine never serves pages: server functions and middleware are inert stand-ins.
const chain = (): any =>
  new Proxy(() => {}, {
    get: () => chain(),
    apply: () => chain(),
  });
export const createServerFn = () => chain();
export const createMiddleware = () => chain();
export const getRequest = () => undefined;
export const getRequestHeader = () => undefined;
export const getWebRequest = () => undefined;
