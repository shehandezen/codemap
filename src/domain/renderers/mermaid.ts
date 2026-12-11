import type { CodebaseSnapshot } from '../../ports/store.port.js';

const toMermaidId = (raw: string): string =>
  'n_' + raw.replace(/[^a-zA-Z0-9]/g, '_');

const folderOf = (relPath: string): string => {
  const parts = relPath.split('/');
  if (parts.length <= 1) return '.';
  return parts.slice(0, Math.min(2, parts.length - 1)).join('/');
};

export const renderArchitectureMermaid = (snapshot: CodebaseSnapshot): string => {
  const folderEdges = new Set<string>();
  const folders = new Set<string>();

  for (const f of snapshot.files) {
    if (!f.isTestFile) {
      folders.add(folderOf(f.path));
    }
  }

  for (const edge of snapshot.edges) {
    if (edge.edgeType !== 'IMPORTS_RUNTIME') continue;
    const src = edge.sourceId.replace(/^file:/, '');
    const tgt = edge.targetId.replace(/^file:/, '');
    const srcFolder = folderOf(src);
    const tgtFolder = folderOf(tgt);
    if (srcFolder !== tgtFolder) {
      folders.add(srcFolder);
      folders.add(tgtFolder);
      folderEdges.add(`${srcFolder}|${tgtFolder}`);
    }
  }

  const lines: string[] = ['flowchart TD'];
  for (const folder of [...folders].sort()) {
    lines.push(`  ${toMermaidId(folder)}["${folder}"]`);
  }

  for (const pair of [...folderEdges].sort()) {
    const [src, tgt] = pair.split('|');
    if (!src || !tgt) continue;
    lines.push(`  ${toMermaidId(src)} --> ${toMermaidId(tgt)}`);
  }

  return lines.join('\n') + '\n';
};