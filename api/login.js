// Tells the page which Firebase project to log in with. These values only name the project; firestore.rules guards the data.
export function GET() {
  const { FIREBASE_API_KEY: apiKey, FIREBASE_PROJECT: projectId, FIREBASE_APP: appId, FIREBASE_EMULATOR: emulator } = process.env;
  if (!apiKey || !projectId || !appId) return new Response(null, { status: 204 }); // login is not set up on this copy
  return Response.json({ apiKey, projectId, appId, authDomain: `${projectId}.firebaseapp.com`, ...(emulator && { emulator: true }) }, { headers: { 'cache-control': 'public, max-age=300' } });
}
