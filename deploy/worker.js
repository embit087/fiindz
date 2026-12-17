// One address for the site: https://fiindz.com. The files are in site/.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'www.fiindz.com' || (url.hostname === 'fiindz.com' && url.protocol === 'http:')) {
      url.protocol = 'https:'; url.hostname = 'fiindz.com'; url.port = '';
      return Response.redirect(url.href, 301);
    }
    return env.ASSETS.fetch(request);
  },
};
