export enum Kind { Meta = 1, Chunk = 2, FileEnd = 3, Ack = 4, Accept = 5, Cancel = 6, Complete = 7 }

/** Binds each encrypted message to its position: 13 bytes = kind | fileIndex | chunkIndex | totalChunks. */
export function encodeAad(kind: Kind, fileIndex: number, chunkIndex: number, totalChunks: number): Uint8Array {
  const b = new Uint8Array(13);
  const v = new DataView(b.buffer);
  v.setUint8(0, kind);
  v.setUint32(1, fileIndex);
  v.setUint32(5, chunkIndex);
  v.setUint32(9, totalChunks);
  return b;
}
