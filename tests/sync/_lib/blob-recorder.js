/**
 * Run `fn` and return everything it put into a `Blob`, as one Buffer.
 * Electron 41 never frees the memory of data read from a `Blob`.
 *
 * @param {() => Promise<unknown>} fn
 * @returns {Promise<Buffer>}
 */
export async function recordBlobBytes(fn) {
    const NativeBlob = globalThis.Blob;
    const chunks = [];
    globalThis.Blob = class extends NativeBlob {
        constructor(parts = [], options) {
            super(parts, options);
            chunks.push(...parts.map(part => Buffer.from(part)));
        }
    };
    try {
        await fn();
    } finally {
        globalThis.Blob = NativeBlob;
    }
    return Buffer.concat(chunks);
}
