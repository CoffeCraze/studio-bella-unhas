/* ============================================================
   Studio Bella Unhas — lib/storage-memory.js
   Armazenamento em memória com o mesmo contrato do Blob.
   Usado nos testes automatizados e no servidor local de dev.
   ============================================================ */
'use strict';

const Core = require('../../shared/agenda-core.js');
const { conflictError } = require('./agenda-service.js');

function createMemoryStorage() {
  let current = null;
  let rev = 0;

  return {
    async read() {
      return current ? { data: Core.clone(current.data), etag: current.etag } : null;
    },
    async write(data, etag) {
      if (etag === null) {
        if (current) throw conflictError();
      } else if (!current || current.etag !== etag) {
        throw conflictError();
      }
      rev += 1;
      current = { data: Core.clone(data), etag: 'mem-' + rev };
      return current.etag;
    }
  };
}

module.exports = { createMemoryStorage: createMemoryStorage };
