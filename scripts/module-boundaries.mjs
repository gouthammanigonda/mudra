import path from 'node:path';

// FE-01 / BE-01. Relative source paths use POSIX separators for consistent CI.
const normalize = (value) => value.replaceAll('\\', '/');
const workspace = (file) => file.match(/^(apps|packages)\/([^/]+)\//)?.[0];
const publicEntry = (file) => /\/index(?:\.[cm]?[jt]sx?)?$/.test(file);

export function violation(sourceFile, specifier) {
  const source = normalize(sourceFile);
  const owner = workspace(source);
  if (!owner) return null;
  let target;
  if (specifier.startsWith('.')) {
    target = path.posix.normalize(path.posix.join(path.posix.dirname(source), specifier));
  } else if (specifier.startsWith('@mudra/')) {
    const parts = specifier.split('/');
    if (parts.length !== 2) return 'Use the public workspace package entry point';
    if (!['contracts', 'design-tokens', 'pdf-geometry'].includes(parts[1])) {
      return 'Only approved shared packages may be imported across workspaces';
    }
    return null;
  } else {
    return null;
  }
  if (workspace(target) !== owner) return 'Cross-workspace relative import is forbidden';
  if (owner === 'apps/web/') {
    const from = source.slice('apps/web/src/'.length).split('/');
    const to = target.slice('apps/web/src/'.length).split('/');
    if (source.startsWith('apps/web/src/') && target.startsWith('apps/web/src/')) {
      if (from[0] === 'api' && ['app', 'features', 'shared', 'main.tsx'].includes(to[0])) {
        return 'API code must not depend on app, features or shared presentation';
      }
      if (from[0] === 'shared' && ['app', 'features', 'api', 'main.tsx'].includes(to[0])) {
        return 'Shared frontend code must not depend on app, features or API';
      }
      if (['app', 'features'].includes(from[0]) && to[0] === 'api' && to.length > 2 && !publicEntry(target)) {
        return 'Use the API domain public entry point';
      }
      if (from[0] === 'features' && to[0] === 'features' && to[2] === 'api') {
        return 'Endpoint functions belong in the centralized API directory';
      }
      if (from[0] === 'features') {
        if (to[0] === 'app' || to[0] === 'main.tsx') return 'Features must not import app composition';
        if (to[0] === 'features' && from[1] !== to[1]) {
          return 'Compose cross-feature flows in app or shared primitives';
        }
      }
      if (from[0] === 'app' && to[0] === 'features' && !publicEntry(target) && to.length > 2) {
        return 'App must use feature public entry points';
      }
    }
  }
  if (owner === 'apps/server/') {
    const from = source.match(/^apps\/server\/src\/modules\/([^/]+)\//);
    const to = target.match(/^apps\/server\/src\/modules\/([^/]+)(?:\/|$)/);
    if (from && to && from[1] !== to[1]) {
      const relative = target.slice(('apps/server/src/modules/' + to[1]).length);
      if (relative !== '' && !/^\/index(?:\.[cm]?[jt]s)?$/.test(relative)) {
        return 'Cross-domain imports must use the module public entry point';
      }
    }
  }
  return null;
}

export const moduleBoundariesRule = {
  meta: { type: 'problem', schema: [], messages: { boundary: '{{reason}}' } },
  create(context) {
    const source = normalize(path.relative(process.cwd(), context.filename));
    function check(node, value) {
      if (typeof value !== 'string') return;
      const reason = violation(source, value);
      if (reason) context.report({ node, messageId: 'boundary', data: { reason } });
    }
    return {
      ImportDeclaration: (node) => check(node, node.source.value),
      ExportNamedDeclaration: (node) => check(node, node.source?.value),
      ExportAllDeclaration: (node) => check(node, node.source.value),
      ImportExpression: (node) => check(node, node.source.value),
      TSImportEqualsDeclaration: (node) => check(node, node.moduleReference?.expression?.value),
      CallExpression: (node) => {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
          check(node, node.arguments[0]?.value);
        }
      },
    };
  },
};
