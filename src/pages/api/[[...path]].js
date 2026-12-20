// Serves the whole REST API (server/app.js, an Express app) from inside the
// Next.js app, so the website, the staff dashboard and the API share one
// address: https://your-site/api/...  Locally `npm run dev` runs everything,
// and on Vercel the API becomes a serverless function.
import app from '../../../server/app';

export const config = {
  api: {
    bodyParser: false, // Express reads the JSON body itself
    externalResolver: true, // Express sends the response, not Next.js
    responseLimit: false,
  },
};

export default function handler(req, res) {
  // Next.js attaches its own req.query, req.body and res.status/json/send/
  // redirect. Remove them so Express's versions (with its query parsing and
  // chaining) are used instead.
  delete req.query;
  delete req.body;
  for (const key of ['status', 'json', 'send', 'redirect']) delete res[key];
  return app(req, res);
}
