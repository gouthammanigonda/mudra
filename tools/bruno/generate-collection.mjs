#!/usr/bin/env node
// Generates the Mudra Bruno collection from the 5 canonical OpenAPI specs.
// OpenAPI remains the single source of truth; do not hand-edit generated metadata.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const specDir = path.join(repoRoot, 'docs/03-architecture');
const outDir = __dirname;

// Map every operationId to its hybrid folder, sequence, UI screen ref, and implementation status.
const catalog = {
  // 01-System-and-Configuration (5 ops)
  getHealthLive: {
    folder: '01-System-and-Configuration',
    seq: 1,
    file: '01-Health-Live',
    status: 'IMPLEMENTED (MOUNTED-DEV)',
    source: 'apps/server/src/app/createApp.ts',
    screens: 'System / Readiness',
  },
  getHealthReady: {
    folder: '01-System-and-Configuration',
    seq: 2,
    file: '02-Health-Ready',
    status: 'IMPLEMENTED (MOUNTED-DEV)',
    source: 'apps/server/src/app/createApp.ts',
    screens: 'System / Readiness',
  },
  getRuntimeProductLimits: {
    folder: '01-System-and-Configuration',
    seq: 3,
    file: '03-Get-Runtime-Limits',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/app/createApp.ts + runtime-config-prototype.ts',
    screens: 'UI-010, Admin',
  },
  updateRuntimeProductLimits: {
    folder: '01-System-and-Configuration',
    seq: 4,
    file: '04-Update-Runtime-Limits',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/runtime-config/admin-router.ts',
    screens: 'Operator Admin',
  },
  listRuntimeProductConfigHistory: {
    folder: '01-System-and-Configuration',
    seq: 5,
    file: '05-List-Runtime-Config-History',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/runtime-config/admin-router.ts',
    screens: 'Operator Admin',
  },

  // 02-Authentication-and-Account / 01-Core-Auth (5 ops)
  registerAccount: {
    folder: '02-Authentication-and-Account/01-Core-Auth',
    seq: 1,
    file: '01-Sign-Up-Email',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/http-router.ts',
    screens: 'UI-002',
  },
  signInAccount: {
    folder: '02-Authentication-and-Account/01-Core-Auth',
    seq: 2,
    file: '02-Sign-In-Email',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/http-router.ts',
    screens: 'UI-001',
  },
  getAccountSession: {
    folder: '02-Authentication-and-Account/01-Core-Auth',
    seq: 3,
    file: '03-Get-Session',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/http-router.ts',
    screens: 'UI-001, Global Session',
  },
  changeAccountPassword: {
    folder: '02-Authentication-and-Account/01-Core-Auth',
    seq: 4,
    file: '04-Change-Password',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/http-router.ts',
    screens: 'UI-016',
  },
  signOutAccount: {
    folder: '02-Authentication-and-Account/01-Core-Auth',
    seq: 5,
    file: '05-Sign-Out',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/http-router.ts',
    screens: 'Global Header, UI-016',
  },

  // 02-Authentication-and-Account / 02-Verification-and-Recovery (4 ops)
  requestEmailVerification: {
    folder: '02-Authentication-and-Account/02-Verification-and-Recovery',
    seq: 1,
    file: '01-Request-Email-Verification',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/http-router.ts',
    screens: 'UI-003',
  },
  confirmEmailVerification: {
    folder: '02-Authentication-and-Account/02-Verification-and-Recovery',
    seq: 2,
    file: '02-Confirm-Email-Verification',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/http-router.ts',
    screens: 'UI-003',
  },
  requestPasswordRecovery: {
    folder: '02-Authentication-and-Account/02-Verification-and-Recovery',
    seq: 3,
    file: '03-Request-Password-Recovery',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/http-router.ts',
    screens: 'UI-004',
  },
  confirmPasswordRecovery: {
    folder: '02-Authentication-and-Account/02-Verification-and-Recovery',
    seq: 4,
    file: '04-Confirm-Password-Recovery',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/http-router.ts',
    screens: 'UI-005',
  },

  // 02-Authentication-and-Account / 03-Google-OAuth (3 ops)
  startGoogleSignIn: {
    folder: '02-Authentication-and-Account/03-Google-OAuth',
    seq: 1,
    file: '01-Start-Google-Sign-In',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/google-http-boundary.ts',
    screens: 'UI-001',
  },
  finishGoogleSignIn: {
    folder: '02-Authentication-and-Account/03-Google-OAuth',
    seq: 2,
    file: '02-Callback-Google',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/google-http-boundary.ts',
    screens: 'UI-001',
  },
  startGoogleAccountLink: {
    folder: '02-Authentication-and-Account/03-Google-OAuth',
    seq: 3,
    file: '03-Start-Google-Account-Link',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/google-http-boundary.ts',
    screens: 'UI-016',
  },

  // 02-Authentication-and-Account / 04-Profile-and-Deletion (4 ops)
  getMe: {
    folder: '02-Authentication-and-Account/04-Profile-and-Deletion',
    seq: 1,
    file: '01-Get-Me',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/profile-http-boundary.ts',
    screens: 'UI-016',
  },
  patchMe: {
    folder: '02-Authentication-and-Account/04-Profile-and-Deletion',
    seq: 2,
    file: '02-Patch-Me',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/profile-http-boundary.ts',
    screens: 'UI-016',
  },
  requestAccountDeletionConfirmation: {
    folder: '02-Authentication-and-Account/04-Profile-and-Deletion',
    seq: 3,
    file: '03-Request-Deletion-Confirmation',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/deletion-http-boundary.ts',
    screens: 'UI-016',
  },
  deleteMe: {
    folder: '02-Authentication-and-Account/04-Profile-and-Deletion',
    seq: 4,
    file: '04-Delete-Me',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/domains/identity/deletion-http-boundary.ts',
    screens: 'UI-016',
  },

  // 03-Document-Initiation (11 ops)
  postDocumentsUploads: {
    folder: '03-Document-Initiation',
    seq: 1,
    file: '01-Upload-Initial-PDF',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/app/upload-router.ts',
    screens: 'UI-010',
  },
  postDocumentsByIdUploads: {
    folder: '03-Document-Initiation',
    seq: 2,
    file: '02-Upload-Additional-PDF',
    status: 'IMPLEMENTED (CONTROLLED)',
    source: 'apps/server/src/app/upload-router.ts',
    screens: 'UI-010',
  },
  putDocumentsByIdFilesOrder: {
    folder: '03-Document-Initiation',
    seq: 3,
    file: '03-Reorder-Files',
    status: 'UNMERGED CANDIDATE (PR #206)',
    source: 'PR #206 antigravity/wp0403-file-reorder',
    screens: 'UI-010',
  },
  deleteDocumentsByIdFilesByFileId: {
    folder: '03-Document-Initiation',
    seq: 4,
    file: '04-Remove-File',
    status: 'UNMERGED CANDIDATE (PR #207)',
    source: 'PR #207 antigravity/wp0403-file-removal',
    screens: 'UI-010',
  },
  getDocumentsByIdFilesByFileIdContent: {
    folder: '03-Document-Initiation',
    seq: 5,
    file: '05-Get-File-Content',
    status: 'UNMERGED CANDIDATE (PR #208)',
    source: 'PR #208 antigravity/wp0403-file-content',
    screens: 'UI-011',
  },
  getDocumentsByIdDraft: {
    folder: '03-Document-Initiation',
    seq: 6,
    file: '06-Get-Draft',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-011',
  },
  putDocumentsByIdDraft: {
    folder: '03-Document-Initiation',
    seq: 7,
    file: '07-Put-Draft',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-011',
  },
  postDocumentsByIdAiRuns: {
    folder: '03-Document-Initiation',
    seq: 8,
    file: '08-Start-AI-Run',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-011',
  },
  getDocumentsByIdAiRunsByRunId: {
    folder: '03-Document-Initiation',
    seq: 9,
    file: '09-Get-AI-Run',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-011',
  },
  postDocumentsByIdAiRunsByRunIdCancel: {
    folder: '03-Document-Initiation',
    seq: 10,
    file: '10-Cancel-AI-Run',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-011',
  },
  postDocumentsByIdActivate: {
    folder: '03-Document-Initiation',
    seq: 11,
    file: '11-Activate-Document',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-012',
  },

  // 04-Recipient-Experience (12 ops)
  postRecipientAccessExchange: {
    folder: '04-Recipient-Experience',
    seq: 1,
    file: '01-Exchange-Access-Token',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-013',
  },
  postRecipientAccessLogout: {
    folder: '04-Recipient-Experience',
    seq: 2,
    file: '02-Recipient-Logout',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-013',
  },
  getRecipientDocumentsByIdContext: {
    folder: '04-Recipient-Experience',
    seq: 3,
    file: '03-Get-Recipient-Context',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-013, UI-014',
  },
  getRecipientDocumentsByIdPagesByPageIdContent: {
    folder: '04-Recipient-Experience',
    seq: 4,
    file: '04-Get-Page-Content',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-014',
  },
  getRecipientDocumentsByIdSigning: {
    folder: '04-Recipient-Experience',
    seq: 5,
    file: '05-Get-Signing-State',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-014',
  },
  postRecipientDocumentsByIdViewed: {
    folder: '04-Recipient-Experience',
    seq: 6,
    file: '06-Mark-Viewed',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-014',
  },
  postRecipientDocumentsByIdStart: {
    folder: '04-Recipient-Experience',
    seq: 7,
    file: '07-Start-Signing',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-014',
  },
  putRecipientDocumentsByIdValues: {
    folder: '04-Recipient-Experience',
    seq: 8,
    file: '08-Save-Field-Values',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-014',
  },
  postRecipientDocumentsByIdMarks: {
    folder: '04-Recipient-Experience',
    seq: 9,
    file: '09-Create-Signature-Mark',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-014',
  },
  getRecipientDocumentsByIdMarksByMarkIdContent: {
    folder: '04-Recipient-Experience',
    seq: 10,
    file: '10-Get-Mark-Content',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-014',
  },
  postRecipientDocumentsByIdSubmit: {
    folder: '04-Recipient-Experience',
    seq: 11,
    file: '11-Submit-Signing',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-014, UI-015',
  },
  getRecipientDocumentsByIdFinal: {
    folder: '04-Recipient-Experience',
    seq: 12,
    file: '12-Get-Recipient-Final',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-015',
  },

  // 05-Document-Management (14 ops)
  getDashboard: {
    folder: '05-Document-Management',
    seq: 1,
    file: '01-Get-Dashboard',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-006',
  },
  getDocuments: {
    folder: '05-Document-Management',
    seq: 2,
    file: '02-List-Documents',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-007',
  },
  getDocumentsById: {
    folder: '05-Document-Management',
    seq: 3,
    file: '03-Get-Document',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  deleteDocumentsById: {
    folder: '05-Document-Management',
    seq: 4,
    file: '04-Delete-Document',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  postDocumentsByIdDuplicate: {
    folder: '05-Document-Management',
    seq: 5,
    file: '05-Duplicate-Document',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  postDocumentsByIdCancel: {
    folder: '05-Document-Management',
    seq: 6,
    file: '06-Cancel-Document',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  postDocumentsByIdArchive: {
    folder: '05-Document-Management',
    seq: 7,
    file: '07-Archive-Document',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  postDocumentsByIdRestore: {
    folder: '05-Document-Management',
    seq: 8,
    file: '08-Restore-Document',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  postDocumentsByIdRecipientsByRecipientIdResend: {
    folder: '05-Document-Management',
    seq: 9,
    file: '09-Resend-Recipient',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  postDocumentsByIdRecipientsByRecipientIdFinalAccess: {
    folder: '05-Document-Management',
    seq: 10,
    file: '10-Grant-Final-Access',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  postDocumentsByIdRetryFinalization: {
    folder: '05-Document-Management',
    seq: 11,
    file: '11-Retry-Finalization',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  getDocumentsByIdActivity: {
    folder: '05-Document-Management',
    seq: 12,
    file: '12-Get-Activity',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  getDocumentsByIdFinal: {
    folder: '05-Document-Management',
    seq: 13,
    file: '13-Get-Document-Final',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'UI-008',
  },
  postWebhooksEmail: {
    folder: '05-Document-Management',
    seq: 14,
    file: '14-Email-Webhook',
    status: 'PLANNED',
    source: 'docs/03-architecture/openapi.json',
    screens: 'System Webhook',
  },

  // 06-User-Preferences (5 ops)
  getThemes: {
    folder: '06-User-Preferences',
    seq: 1,
    file: '01-List-Themes',
    status: 'IMPLEMENTED (UNMOUNTED)',
    source: 'apps/server/src/domains/themes/theme-http-boundary.ts',
    screens: 'UI-017, UI-024',
  },
  postThemes: {
    folder: '06-User-Preferences',
    seq: 2,
    file: '02-Create-Theme',
    status: 'IMPLEMENTED (UNMOUNTED)',
    source: 'apps/server/src/domains/themes/theme-http-boundary.ts',
    screens: 'UI-017, UI-024',
  },
  putThemesById: {
    folder: '06-User-Preferences',
    seq: 3,
    file: '03-Update-Theme',
    status: 'IMPLEMENTED (UNMOUNTED)',
    source: 'apps/server/src/domains/themes/theme-http-boundary.ts',
    screens: 'UI-017, UI-024',
  },
  deleteThemesById: {
    folder: '06-User-Preferences',
    seq: 4,
    file: '04-Delete-Theme',
    status: 'IMPLEMENTED (UNMOUNTED)',
    source: 'apps/server/src/domains/themes/theme-http-boundary.ts',
    screens: 'UI-017, UI-024',
  },
  putThemesPreference: {
    folder: '06-User-Preferences',
    seq: 5,
    file: '05-Set-Theme-Preference',
    status: 'IMPLEMENTED (UNMOUNTED)',
    source: 'apps/server/src/domains/themes/theme-http-boundary.ts',
    screens: 'UI-017, UI-024',
  },
};

function bruPath(rawPath) {
  return rawPath
    .replaceAll('{id}', '{{documentId}}')
    .replaceAll('{fileId}', '{{fileId}}')
    .replaceAll('{runId}', '{{runId}}')
    .replaceAll('{recipientId}', '{{recipientId}}')
    .replaceAll('{pageId}', '{{pageId}}')
    .replaceAll('{markId}', '{{markId}}');
}

const bootstrapCsrfOps = new Set([
  'registerAccount',
  'signInAccount',
  'getAccountSession',
  'requestPasswordRecovery',
  'confirmPasswordRecovery',
  'confirmEmailVerification',
  'startGoogleSignIn',
]);

function defaultHeaders(op, method, opId) {
  const headers = [];
  const params = op.parameters || [];
  const names = new Set(params.filter((p) => p.in === 'header').map((p) => p.name));
  if (names.has('Origin') || ['post', 'put', 'patch', 'delete'].includes(method)) {
    headers.push(['Origin', '{{origin}}']);
  }
  if (bootstrapCsrfOps.has(opId)) {
    headers.push(['X-Mudra-CSRF', 'bootstrap']);
  } else if (names.has('X-Mudra-CSRF')) {
    headers.push(['X-Mudra-CSRF', '{{csrfToken}}']);
  }
  if (names.has('Idempotency-Key')) {
    headers.push(['Idempotency-Key', '{{idempotencyKey}}']);
  }
  return headers;
}

function defaultBody(op, opId) {
  // Matches apps/server/src/infrastructure/pdf/decode-multipart.ts (accepts only
  // file, allowDuplicate, and expectedRevision; rejects unknown JSON metadata parts).
  if (opId === 'postDocumentsUploads') {
    return {
      mode: 'multipartForm',
      fields: [
        ['allowDuplicate', 'false'],
        ['file', '@file(fixtures/synthetic-sample.pdf) @contentType(application/pdf)'],
      ],
    };
  }
  if (opId === 'postDocumentsByIdUploads') {
    return {
      mode: 'multipartForm',
      fields: [
        ['allowDuplicate', 'true'],
        ['expectedRevision', '{{revision}}'],
        ['file', '@file(fixtures/synthetic-sample.pdf) @contentType(application/pdf)'],
      ],
    };
  }
  if (opId === 'signInAccount') {
    return {
      mode: 'json',
      json: { email: '{{testUserEmail}}', password: '{{testUserPassword}}' },
    };
  }
  if (opId === 'registerAccount') {
    return {
      mode: 'json',
      json: {
        name: 'Synthetic Developer',
        email: '{{testUserEmail}}',
        password: '{{testUserPassword}}',
      },
    };
  }
  if (opId === 'updateRuntimeProductLimits') {
    return {
      mode: 'json',
      json: {
        expectedRevision: '{{configRevision}}',
        currentPassword: '{{operatorPassword}}',
        changes: { maxPdfFilesPerRequest: 10 },
      },
    };
  }
  if (opId === 'putDocumentsByIdFilesOrder') {
    return {
      mode: 'json',
      json: {
        expectedRevision: '{{revision}}',
        fileIds: ['{{fileId}}'],
      },
    };
  }
  if (opId === 'deleteDocumentsByIdFilesByFileId') {
    return {
      mode: 'json',
      json: { expectedRevision: '{{revision}}' },
    };
  }
  const hasJson = Boolean(op.requestBody?.content?.['application/json']);
  if (!hasJson) return { mode: 'none' };
  const example = op.requestBody.content['application/json'].example;
  return { mode: 'json', json: example ?? {} };
}

function preRequestScript(op) {
  const needsIdem = (op.parameters || []).some(
    (p) => p.in === 'header' && p.name === 'Idempotency-Key',
  );
  if (!needsIdem) return '';
  return `script:pre-request {\n  // Generate a fresh Idempotency-Key per attempt (override manually when testing replay).\n  bru.setVar("idempotencyKey", "bruno-" + Date.now() + "-" + Math.random().toString(16).slice(2, 10));\n}\n`;
}

function postResponseScript(opId) {
  if (opId === 'getAccountSession' || opId === 'signInAccount') {
    return `script:post-response {\n  const csrf = res.body?.data?.csrfToken;\n  if (typeof csrf === "string" && csrf.length > 0) {\n    bru.setVar("csrfToken", csrf);\n  }\n}\n`;
  }
  if (opId === 'postDocumentsUploads' || opId === 'postDocumentsByIdUploads') {
    return `script:post-response {\n  const data = res.body?.data;\n  if (data?.documentId) bru.setVar("documentId", String(data.documentId));\n  if (data?.file?.id) bru.setVar("fileId", String(data.file.id));\n  if (data?.revision !== undefined) bru.setVar("revision", String(data.revision));\n}\n`;
  }
  if (opId === 'getRuntimeProductLimits') {
    return `script:post-response {\n  const rev = res.body?.data?.revision;\n  if (rev !== undefined) bru.setVar("configRevision", String(rev));\n}\n`;
  }
  return '';
}

function writeBruFile(targetPath, { name, seq, method, url, headers, body, docs, pre, post }) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const parts = [];
  parts.push(`meta {\n  name: ${name}\n  type: http\n  seq: ${seq}\n}\n`);
  const bodyToken =
    body.mode === 'json' ? 'json' : body.mode === 'multipartForm' ? 'multipartForm' : 'none';
  parts.push(
    `${method} {\n  url: ${url}\n  body: ${bodyToken}\n  auth: none\n}\n`,
  );
  if (headers.length > 0) {
    parts.push(
      `headers {\n${headers.map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n}\n`,
    );
  }
  if (body.mode === 'json') {
    const indented = JSON.stringify(body.json, null, 2)
      .split('\n')
      .map((line) => `  ${line}`)
      .join('\n');
    parts.push(`body:json {\n${indented}\n}\n`);
  } else if (body.mode === 'multipartForm') {
    parts.push(
      `body:multipart-form {\n${body.fields.map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n}\n`,
    );
  }
  if (pre) parts.push(pre);
  if (post) parts.push(post);
  if (docs) {
    parts.push(`docs {\n${docs}\n}\n`);
  }
  fs.writeFileSync(targetPath, parts.join('\n'));
}

// Parse JSON OpenAPI specs directly; parse the 3 runtime-config ops with simple line extraction
// so this generator has zero external npm dependencies.
function loadOperations() {
  const ops = [];
  const jsonSpecs = [
    { file: 'openapi.json', prefix: '/api/v1' },
    { file: 'auth-core.openapi.json', prefix: '/api/auth' },
    { file: 'auth-google.openapi.json', prefix: '/api/auth' },
    { file: 'auth-recovery.openapi.json', prefix: '/api/auth' },
  ];
  for (const spec of jsonSpecs) {
    const doc = JSON.parse(fs.readFileSync(path.join(specDir, spec.file), 'utf8'));
    for (const [p, methods] of Object.entries(doc.paths || {})) {
      for (const [method, op] of Object.entries(methods)) {
        if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
        ops.push({
          spec: spec.file,
          method,
          fullPath: `${spec.prefix}${p}`,
          op,
        });
      }
    }
  }
  // runtime-configuration.openapi.yaml (3 approved ops, root server prefix '/')
  ops.push(
    {
      spec: 'runtime-configuration.openapi.yaml',
      method: 'get',
      fullPath: '/api/v1/config/limits',
      op: {
        operationId: 'getRuntimeProductLimits',
        summary: 'Read advisory product limits as a verified registered account',
        parameters: [{ name: 'Origin', in: 'header' }],
      },
    },
    {
      spec: 'runtime-configuration.openapi.yaml',
      method: 'patch',
      fullPath: '/api/v1/admin/config/limits',
      op: {
        operationId: 'updateRuntimeProductLimits',
        summary: 'Update the active limits as the bound project operator',
        parameters: [
          { name: 'Origin', in: 'header', required: true },
          { name: 'X-Mudra-CSRF', in: 'header', required: true },
        ],
        requestBody: { content: { 'application/json': {} } },
      },
    },
    {
      spec: 'runtime-configuration.openapi.yaml',
      method: 'get',
      fullPath: '/api/v1/admin/config/history',
      op: {
        operationId: 'listRuntimeProductConfigHistory',
        summary: 'Read the retained audit history as the bound project operator',
        parameters: [{ name: 'Origin', in: 'header' }],
      },
    },
  );
  return ops;
}

const allOps = loadOperations();
const seen = new Set();
for (const entry of allOps) {
  const opId = entry.op.operationId;
  const meta = catalog[opId];
  if (!meta) throw new Error(`Missing catalog mapping for operationId: ${opId}`);
  seen.add(opId);

  const url = `{{baseUrl}}${bruPath(entry.fullPath)}`;
  const docs = [
    `  Status: ${meta.status}`,
    `  Screens: ${meta.screens}`,
    `  Source: ${meta.source}`,
    `  OpenAPI: docs/03-architecture/${entry.spec} (${opId})`,
    entry.op.summary ? `  Summary: ${entry.op.summary}` : '',
    '  Note: Never commit real credentials, session cookies, CSRF tokens, or sensitive PDFs.',
  ]
    .filter(Boolean)
    .join('\n');

  writeBruFile(path.join(outDir, meta.folder, `${meta.file}.bru`), {
    name: `${meta.file} [${meta.status}]`,
    seq: meta.seq,
    method: entry.method,
    url,
    headers: defaultHeaders(entry.op, entry.method, opId),
    body: defaultBody(entry.op, opId),
    docs,
    pre: preRequestScript(entry.op),
    post: postResponseScript(opId),
  });
}

// Verify 100% coverage of catalog keys.
for (const key of Object.keys(catalog)) {
  if (!seen.has(key)) throw new Error(`Catalog entry not found in OpenAPI specs: ${key}`);
}

console.log(`Generated ${seen.size} requests across hybrid folders in ${outDir}`);
