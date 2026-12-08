import { handle, capabilities } from './app';
import { services, processTask } from './jobs';
import { SupabaseStore } from './store';
import { ApiError, type Env, type Task } from './types';
interface Message {
    body: Task;
    attempts: number;
    ack(): void;
    retry(options: {
        delaySeconds: number;
    }): void;
}
export default {
    async fetch(request: Request, env: Env) {
        const s = capabilities(env).configured ? services(env, new SupabaseStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)) : undefined;
        return handle(request, env, s);
    },
    async queue(batch: {
        messages: Message[];
    }, env: Env) {
        const s = services(env, new SupabaseStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY));
        if (!await s.store.ready()) {
            for (const message of batch.messages)
                message.ack();
            return;
        }
        for (const message of batch.messages) {
            try {
                await processTask(message.body, s);
                message.ack();
            }
            catch (error) {
                const mayRetry = error instanceof ApiError && error.retryable && message.attempts <= 3;
                const retryable = message.body.kind !== 'import' ? mayRetry : await s.store.taskFailed(message.body, error instanceof ApiError ? error.code : 'worker_failed', mayRetry);
                if (retryable) {
                    message.retry({ delaySeconds: 185 });
                }
                else {
                    message.ack();
                }
                console.warn(JSON.stringify({ task: message.body.kind, code: error instanceof ApiError ? error.code : 'worker_failed', attempt: message.attempts }));
            }
        }
    },
    async scheduled(_event: unknown, env: Env) {
        const store = new SupabaseStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
        if (!await store.ready())
            return;
        await store.expire();
        for (const task of await store.recover())
            await (task.kind === 'import' ? env.TASKS : env.AI_TASKS ?? env.TASKS).send(task);
    },
};
