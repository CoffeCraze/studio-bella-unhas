/* ============================================================
   Studio Bella Unhas — lib/storage-blob.js
   Persistência no Vercel Blob (store privado) com escrita
   condicional (ifMatch/ETag) para evitar perda de dados e
   impedir dois agendamentos no mesmo horário.
   ============================================================ */
'use strict';

const blob = require('@vercel/blob');
const { conflictError } = require('./agenda-service.js');

const PATHNAME = process.env.AGENDA_BLOB_PATH || 'agenda/state.json';
const ACCESS = 'private';

function isPreconditionFailed(e) {
  return !!e && (e instanceof blob.BlobPreconditionFailedError || e.name === 'BlobPreconditionFailedError');
}

function isNotFound(e) {
  return !!e && (e instanceof blob.BlobNotFoundError || e.name === 'BlobNotFoundError' || e.status === 404 || e.statusCode === 404);
}

async function read() {
  // O ETag do HEAD é forte (ex.: "abc123") e aceito no ifMatch. O header ETag
  // do GET pode vir fraco (W/"abc123") quando o conteúdo passa por compressão,
  // e o ifMatch rejeita ETags fracos. Por isso lemos os metadados pelo HEAD.
  let meta;
  try {
    meta = await blob.head(PATHNAME);
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
  if (!meta) return null;

  let res;
  try {
    res = await blob.get(PATHNAME, { access: ACCESS, useCache: false });
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
  if (!res || res.statusCode !== 200 || !res.stream) return null;
  const text = await new Response(res.stream).text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error('Estado da agenda corrompido no Blob.');
  }
  return { data: data, etag: meta.etag };
}

async function write(data, etag) {
  const opts = {
    access: ACCESS,
    contentType: 'application/json',
    cacheControlMaxAge: 60
  };
  if (etag === null) {
    opts.allowOverwrite = false;
  } else {
    opts.allowOverwrite = true;
    opts.ifMatch = etag;
  }
  try {
    const result = await blob.put(PATHNAME, JSON.stringify(data), opts);
    return result.etag;
  } catch (e) {
    if (isPreconditionFailed(e)) throw conflictError();
    // Criação inicial: se o blob já existe (outra requisição criou primeiro),
    // trata como conflito para o serviço reler o estado em vez de falhar.
    if (etag === null) {
      const existing = await read().catch(function () { return null; });
      if (existing) throw conflictError();
    }
    throw e;
  }
}

module.exports = { read: read, write: write, PATHNAME: PATHNAME };
