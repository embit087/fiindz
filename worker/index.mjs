// The same server in Cloudflare Workers, on storage of its own.
import { server } from '../lib/frame/server.mjs';
import { store } from './store.mjs';

export { Shelf } from './store.mjs';
export default {
  async fetch(request, env) {
    try {
      return await server(request, store(env), {
        from: request.headers.get('cf-connecting-ip') || '',
        first: env.FIRST_INVITATION || null,
        links: env.LINKS === 'anyone' ? 'anyone' : 'members',
        people: +env.PEOPLE || undefined,
      });
    } catch (e) {
      if (env.DEBUG) console.error(e.stack);
      return Response.json({ error: 'something went wrong in the server' }, { status: 500 });
    }
  },
};
