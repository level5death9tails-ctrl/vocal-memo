declare namespace NodeJS {
  interface EventEmitter {}
}

interface Buffer extends Uint8Array {}

interface BufferConstructor {
  from(data: string | ArrayBuffer | ArrayLike<number>, encoding?: string): Buffer;
}

declare var Buffer: BufferConstructor;

declare module "node:events" {
  export class EventEmitter {}
}

declare module "node:http" {
  export interface OutgoingHttpHeaders {
    [header: string]: string | string[] | undefined;
  }
  export interface ServerOptions {}
  export interface ClientRequestArgs {}
  export class IncomingMessage {
    url?: string;
  }
  export class ClientRequest {}
  export class Agent {}
  export class Server {}
  export class ServerResponse {}
}

declare module "node:http2" {
  export class Http2SecureServer {}
}

declare module "node:https" {
  export interface ServerOptions {}
  export interface HttpsServerOptions {}
  export class Server {}
}

declare module "node:fs" {
  export interface Stats {}
  export interface FSWatcher {}
  export interface PathLike {}
  export class ReadStream {}
  export class WriteStream {}
  export class FileHandle {}
}

declare module "node:net" {
  export class Server {}
  export class Socket {}
}

declare module "node:url" {
  export class URL {
    constructor(url: string, base?: string | URL);
  }
  export type Url = URL;
}

declare module "node:stream" {
  export class Stream {}
  export class Duplex extends Stream {}
  export interface DuplexOptions {}
}

declare module "node:tls" {
  export interface SecureContextOptions {}
}

declare module "node:zlib" {
  export interface ZlibOptions {}
}
