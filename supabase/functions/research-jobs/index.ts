import { edgeJobs, settings } from '../_shared/research.js';
declare const Deno: { serve(handler: (request: Request) => Promise<Response>): void };
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };
Deno.serve(request => edgeJobs(request, settings(), promise => EdgeRuntime.waitUntil(promise)));
