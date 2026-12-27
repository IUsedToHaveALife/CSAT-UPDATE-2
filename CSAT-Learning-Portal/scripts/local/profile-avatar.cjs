// Local Supabase Storage subset for the profile editor. Included in the QA checkpoint.
async function avatar({ req, res, url, db, send, service, saveClasses }) {
  const route = url.pathname;
  const storage = '/storage/v1/object/';
  const bucket = 'tutor-avatars';
  const publicRead = route.startsWith(storage + 'public/' + bucket + '/') && req.method === 'GET';
  const path = publicRead
    ? route.slice((storage + 'public/' + bucket + '/').length)
    : route.slice((storage + bucket + '/').length);
  await db.exec('reset role');
  if (publicRead) {
    const row = (
      await db.query(
        "select content from csat_internal.local_avatars join tutor_avatar_assets using(path) where path=$1 and state='attached'",
        [path],
      )
    ).rows[0];
    if (!row) return send(res, {}, 404);
    res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' });
    return res.end(Buffer.from(row.content));
  }
  if (req.headers.authorization !== 'Bearer ' + process.env.SUPABASE_SERVICE_ROLE_KEY)
    return send(res, {}, 403);
  const chunks = [];
  let size = 0;
  for await (const buf of req) {
    size += buf.length;
    if (size > 210000) return send(res, {}, 413);
    chunks.push(buf);
  }
  if (route.startsWith(storage + bucket + '/') && req.method === 'POST') {
    const bytes = Buffer.concat(chunks);
    if (bytes.toString('ascii', 8, 12) !== 'WEBP') return send(res, {}, 422);
    await db.query('insert into csat_internal.local_avatars values($1,$2)', [path, bytes]);
    return send(res, { Key: bucket + '/' + path });
  }
  const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
  if (route === storage + bucket && req.method === 'DELETE') {
    await db.query(
      "delete from csat_internal.local_avatars where path=$1 and exists(select from tutor_avatar_assets where path=$1 and state='deleting')",
      [body.prefixes[0]],
    );
    return send(res, []);
  }
  await service(db);
  if (route === '/rest/v1/rpc/claim_tutor_avatar_cleanup')
    return send(res, (await db.query('select claim_tutor_avatar_cleanup($1) ok', [body.p_path])).rows[0].ok);
  if (route !== '/rest/v1/tutor_avatar_assets') return send(res, {}, 404);
  const key = url.searchParams.get('path')?.slice(3);
  if (req.method === 'POST')
    await db.query('insert into tutor_avatar_assets(path,tutor_id) values($1,$2)', [
      body.path,
      body.tutor_id,
    ]);
  else if (req.method === 'PATCH')
    return send(
      res,
      (
        await db.query(
          "update tutor_avatar_assets set state='ready' where path=$1 and state='pending' returning path",
          [key],
        )
      ).rows[0] || null,
    );
  else if (req.method === 'DELETE') {
    await db.query("delete from tutor_avatar_assets where path=$1 and state='deleting'", [key]);
    await saveClasses(db);
  } else return send(res, {}, 403);
  send(res, []);
}
module.exports = { avatar };
