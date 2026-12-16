import "server-only";
import { connect } from "node:http2";

// APNs requires HTTP/2. A normal Node fetch may negotiate HTTP/1.1.
export function postToApple(
  url: string,
  options: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal },
) {
  const target = new URL(url);
  return new Promise<{ status: number; ok: boolean }>((resolve, reject) => {
    const session = connect(target.origin);
    const abort = () => fail(new Error("APNs timeout"));
    function fail(error: Error) {
      options.signal.removeEventListener("abort", abort);
      session.destroy();
      reject(error);
    }
    session.once("error", fail);
    options.signal.addEventListener("abort", abort, { once: true });
    const stream = session.request({ ":method": "POST", ":path": target.pathname, ...options.headers });
    stream.once("error", fail);
    stream.once("response", (headers) => {
      options.signal.removeEventListener("abort", abort);
      const status = Number(headers[":status"]);
      stream.resume();
      session.close();
      resolve({ status, ok: status === 200 });
    });
    stream.end(options.body);
  });
}
