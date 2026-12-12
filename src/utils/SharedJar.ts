export async function shareJar(blob: Blob): Promise<Blob | SharedArrayBuffer> {
    if (!globalThis.crossOriginIsolated || typeof SharedArrayBuffer === "undefined") return blob;

    try {
        const buffer = new SharedArrayBuffer(blob.size);
        const bytes = new Uint8Array(buffer);
        let offset = 0;
        await blob.stream().pipeTo(new WritableStream({
            write(chunk) {
                bytes.set(chunk, offset);
                offset += chunk.length;
            }
        }));
        return buffer;
    } catch (error) {
        console.warn("Unable to share JAR memory, using Blob reads", error);
        return blob;
    }
}
