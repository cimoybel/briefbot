
// Same-origin backend-for-frontend.
// Supabase access/refresh JWTs never enter browser JS.

const AC = '__Host-bb-access';
const RC = '__Host-bb-refresh';
const MAX = 65536;

const cookie = (name, val, age) =>
  name + '=' + encodeURIComponent(val) +
  '; Path=/; Max-Age=' + age +
  '; Secure; HttpOnly; SameSite=Strict';

function readCookies(request) {
  return Object.fromEntries(
    (request.headers.get('cookie') || '')
      .split(';')
      .map(c => {
        const i = c.indexOf('=');
        if (i < 0) return ['', ''];
        try {
          return [
            c.slice(0, i).trim(),
            decodeURIComponent(c.slice(i + 1))
          ];
        } catch {
          return ['', ''];
        }
      })
  );
}

const fail = (status, message) =>
  Object.assign(new Error(message), { status });

function response(body, status = 200, cookies = []) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'"
  });

  for (const c of cookies) {
    headers.append('Set-Cookie', c);
  }

  return new Response(JSON.stringify(body), {
    status,
    headers
  });
}

function config(env) {
  let u;

  try {
    u = new URL(env.SUPABASE_URL);
  } catch {
    throw fail(503, 'Konfigurasi server belum lengkap.');
  }

  if (
    u.protocol !== 'https:' ||
    !/^[a-z0-9]{10,40}\.supabase\.co$/.test(u.hostname) ||
    u.port ||
    u.username ||
    u.password ||
    u.pathname !== '/' ||
    u.search ||
    u.hash ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(
      env.SUPABASE_PUBLISHABLE_KEY || ''
    )
  ) {
    throw fail(503, 'Konfigurasi Supabase server belum valid.');
  }

  return {
    url: u.origin,
    key: env.SUPABASE_PUBLISHABLE_KEY
  };
}

async function parse(request) {
  if (
    !(request.headers.get('content-type') || '')
      .toLowerCase()
      .startsWith('application/json')
  ) {
    throw fail(415, 'Gunakan JSON.');
  }

  const size = Number(
    request.headers.get('content-length') || '0'
  );

  if (size > MAX) {
    throw fail(413, 'Permintaan terlalu besar.');
  }

  const reader = request.body?.getReader();
  let chunks = [];
  let length = 0;

  if (!reader) return {};

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    length += value.byteLength;

    if (length > MAX) {
      await reader.cancel();
      throw fail(413, 'Permintaan terlalu besar.');
    }

    chunks.push(value);
  }

  const bytes = new Uint8Array(length);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }

  let payload;

  try {
    payload = JSON.parse(
      new TextDecoder().decode(bytes) || '{}'
    );
  } catch {
    throw fail(400, 'JSON tidak valid.');
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw fail(400, 'Payload tidak valid.');
  }

  return payload;
}

const str = (x, min, max) =>
  typeof x === 'string' &&
  x.trim().length >= min &&
  x.trim().length <= max;

const tokenOk = x =>
  typeof x === 'string' &&
  /^[a-f0-9]{64}$/.test(x);

const uuidOk = x =>
  typeof x === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);

const revisionOk = x =>
  Number.isSafeInteger(x) && x >= 0;

function requireFields(condition) {
  if (!condition) {
    throw fail(422, 'Data yang dikirim belum valid.');
  }
}

function authCookies(result) {
  if (
    !result?.access_token ||
    !result?.refresh_token ||
    typeof result.access_token !== 'string' ||
    typeof result.refresh_token !== 'string'
  ) {
    return [];
  }

  return [
    cookie(
      AC,
      result.access_token,
      Math.min(Number(result.expires_in) || 3600, 3600)
    ),
    cookie(RC, result.refresh_token, 7 * 86400)
  ];
}

const clear = () => [
  cookie(AC, '', 0),
  cookie(RC, '', 0)
];

const safeUser = result =>
  result && typeof result.id === 'string'
    ? {
        id: result.id,
        email: typeof result.email === 'string'
          ? result.email
          : ''
      }
    : null;

function publicError(upstream) {
  const n = upstream.status;

  if (
    n === 409 ||
    upstream.value?.code === 'PT409'
  ) {
    return fail(
      409,
      'Brief telah berubah di perangkat lain. Muat ulang proyek sebelum melanjutkan.'
    );
  }

  if (n === 401) {
    return fail(401, 'Sesi tidak valid. Silakan masuk kembali.');
  }

  if (n === 429) {
    return fail(429, 'Terlalu banyak permintaan. Coba lagi nanti.');
  }

  if (n === 403 || n === 404) {
    return fail(404, 'Proyek atau tautan tidak tersedia.');
  }

  if (n >= 500) {
    return fail(503, 'Server sedang tidak tersedia. Coba lagi nanti.');
  }

  return fail(
    422,
    'Permintaan ditolak. Periksa data, status brief, atau masa berlaku tautan.'
  );
}

export async function handleApi(request, env, fetcher = fetch) {
  let outgoing = [];

  try {
    const url = new URL(request.url);

    if (request.method !== 'POST') {
      return response(
        { error: 'Metode tidak didukung.' },
        405
      );
    }

    if (request.headers.get('origin') !== url.origin) {
      return response(
        { error: 'Origin ditolak.' },
        403
      );
    }

    const op = url.pathname.replace(/^\/api\//, '');

    const allowed = new Set([
      'login', 'signup', 'session', 'logout',
      'projects', 'create', 'client', 'save',
      'approve', 'reopen', 'assess', 'revision',
      'rotate', 'revoke'
    ]);

    if (!allowed.has(op)) {
      return response(
        { error: 'Endpoint tidak tersedia.' },
        404
      );
    }

    const data = await parse(request);
    const cfg = config(env);
    const cookies = readCookies(request);

    let access = cookies[AC] || '';
    let refresh = cookies[RC] || '';

    async function upstream(
      path,
      method = 'GET',
      body,
      auth = ''
    ) {
      const headers = {
        apikey: cfg.key,
        'Content-Type': 'application/json'
      };

      if (auth) {
        headers.Authorization = 'Bearer ' + auth;
      }

      let res;

      try {
        res = await fetcher(
          cfg.url + path,
          {
            method,
            headers,
            redirect: 'manual',
            signal: AbortSignal.timeout(10000),
            ...(body !== undefined
              ? { body: JSON.stringify(body) }
              : {})
          }
        );

      } catch (error) {

        // TEMPORARY DIAGNOSTIC LOGGING.
        // Never log passwords, API keys, JWTs or request bodies.

        const cause = error?.cause;

        console.error(
          '[BriefBot] Supabase upstream fetch failed',
          {
            path,
            errorName: error?.name || 'UnknownError',
            errorMessage: String(
              error?.message || error
            ).slice(0, 200),

            causeName: cause?.name || null,

            causeMessage: cause
              ? String(
                  cause?.message || cause
                ).slice(0, 200)
              : null
          }
        );

        throw fail(
          503,
          'Tidak dapat terhubung ke database. Coba lagi nanti.'
        );
      }

      let value;

      try {
        value = await res.json();
      } catch {
        value = null;
      }

      return {
        ok: res.ok,
        status: res.status,
        value
      };
    }

    async function refreshSession() {
      if (!refresh) {
        throw fail(401, 'Silakan masuk kembali.');
      }

      const r = await upstream(
        '/auth/v1/token?grant_type=refresh_token',
        'POST',
        { refresh_token: refresh }
      );

      if (!r.ok) {
        if ([400, 401, 403].includes(r.status)) {
          outgoing.push(...clear());
          throw fail(401, 'Sesi berakhir. Silakan masuk kembali.');
        }

        throw publicError(r);
      }

      const set = authCookies(r.value);

      if (!set.length) {
        throw fail(503, 'Sesi tidak dapat dibuat.');
      }

      outgoing.push(...set);
      access = r.value.access_token;
      refresh = r.value.refresh_token;
    }

    async function protectedCall(
      path,
      method = 'GET',
      body
    ) {
      if (!access) {
        await refreshSession();
      }

      let r = await upstream(path, method, body, access);

      if (r.status === 401 && refresh) {
        await refreshSession();
        r = await upstream(path, method, body, access);
      }

      if (!r.ok) {
        throw publicError(r);
      }

      return r.value;
    }

    async function guestRpc(name, body) {
      const r = await upstream(
        '/rest/v1/rpc/' + name,
        'POST',
        body
      );

      if (!r.ok) {
        throw publicError(r);
      }

      return r.value;
    }

    const userRpc = (name, body) =>
      protectedCall(
        '/rest/v1/rpc/' + name,
        'POST',
        body
      );

    let result;

    switch (op) {

      case 'login':
      case 'signup': {
        requireFields(
          str(data.email, 3, 254) &&
          data.email.includes('@') &&
          str(data.password, 8, 128)
        );

        const r = await upstream(
          op === 'login'
            ? '/auth/v1/token?grant_type=password'
            : '/auth/v1/signup',
          'POST',
          {
            email: data.email.trim(),
            password: data.password
          }
        );

        if (!r.ok) {
          throw fail(
            r.status === 429
              ? 429
              : r.status >= 500
                ? 503
                : 422,
            op === 'login'
              ? 'Masuk gagal. Periksa email, kata sandi, atau konfirmasi email.'
              : 'Pendaftaran belum berhasil. Periksa email dan coba lagi nanti.'
          );
        }

        outgoing.push(...authCookies(r.value));

        result = {
          user: r.value?.access_token
            ? safeUser(r.value.user)
            : null,
          confirmationRequired: !r.value?.access_token
        };

        break;
      }

      case 'session': {
        if (!access && !refresh) {
          result = { user: null };
          break;
        }

        try {
          const u = await protectedCall('/auth/v1/user');
          result = { user: safeUser(u) };
        } catch (e) {
          if (e.status !== 401) throw e;

          outgoing.push(...clear());
          result = { user: null };
        }

        break;
      }

      case 'logout': {
        try {
          if (access || refresh) {
            await protectedCall(
              '/auth/v1/logout?scope=local',
              'POST',
              {}
            );
          }
        } catch {
          // Local cookies are still removed.
        }

        outgoing = clear();
        result = { ok: true };
        break;
      }

      case 'projects':
        result = await protectedCall(
          '/rest/v1/projects?select=*&order=created_at.desc&limit=100'
        );
        break;

      case 'create':
        requireFields(
          str(data.name, 1, 120) &&
          str(data.client, 1, 120)
        );

        result = await userRpc(
          'create_project',
          {
            p_name: data.name.trim(),
            p_client: data.client.trim()
          }
        );
        break;

      case 'client':
        requireFields(tokenOk(data.token));

        result = await guestRpc(
          'client_project',
          { p_token: data.token }
        );
        break;

      case 'save': {
        requireFields(
          (
            (data.token && tokenOk(data.token)) ||
            (!data.token && uuidOk(data.id))
          ) &&
          revisionOk(data.expectedRevision) &&
          data.answers &&
          typeof data.answers === 'object' &&
          !Array.isArray(data.answers)
        );

        const args = {
          p_id: data.token ? null : data.id,
          p_token: data.token || null,
          p_answers: data.answers,
          p_expected_revision: data.expectedRevision
        };

        result = data.token
          ? await guestRpc('save_interview', args)
          : await userRpc('save_interview', args);

        break;
      }

      case 'approve':
        requireFields(
          tokenOk(data.token) &&
          str(data.approver, 1, 120) &&
          revisionOk(data.expectedRevision)
        );

        result = await guestRpc(
          'approve_brief',
          {
            p_token: data.token,
            p_approver: data.approver.trim(),
            p_expected_revision: data.expectedRevision
          }
        );

        break;

      case 'reopen':
        requireFields(
          uuidOk(data.id) &&
          str(data.note, 1, 2000) &&
          Number.isSafeInteger(data.fee) &&
          data.fee >= 0 &&
          data.fee <= 1000000000 &&
          revisionOk(data.expectedRevision)
        );

        result = await userRpc(
          'reopen_brief',
          {
            p_id: data.id,
            p_reason: data.note.trim(),
            p_fee: data.fee,
            p_expected_revision: data.expectedRevision
          }
        );

        break;

      case 'assess':
      case 'revision':
        requireFields(
          uuidOk(data.id) &&
          data.record &&
          typeof data.record === 'object' &&
          !Array.isArray(data.record) &&
          revisionOk(data.expectedRevision)
        );

        result = await userRpc(
          op === 'assess'
            ? 'add_assessment'
            : 'add_revision',
          {
            p_id: data.id,
            p_record: data.record,
            p_expected_revision: data.expectedRevision
          }
        );

        break;

      case 'rotate':
      case 'revoke':
        requireFields(uuidOk(data.id));

        result = await userRpc(
          op === 'rotate'
            ? 'rotate_invite'
            : 'revoke_invite',
          { p_id: data.id }
        );

        break;
    }

    return response(result, 200, outgoing);

  } catch (e) {

    return response(
      {
        error: e.status
          ? e.message
          : 'Server tidak dapat menyelesaikan permintaan.'
      },
      e.status || 500,
      outgoing
    );
  }
}
