import { edgeApi, settings, revision } from '../_shared/research.js';
declare const Deno: {
    serve(handler: (request: Request) => Promise<Response>): void;
};
declare const EdgeRuntime: {
    waitUntil(promise: Promise<unknown>): void;
};
Deno.serve(request => edgeApi(request, settings(), revision, promise => EdgeRuntime.waitUntil(promise)));
