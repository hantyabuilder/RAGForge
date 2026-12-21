import JSZip from 'jszip';
import type { GeneratedFile } from '../types/rag';

function safeSlug(projectName: string): string {
  return projectName.trim().replace(/[^a-zA-Z0-9_-]+/g, '-') || 'ragforge-mcp';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadProjectZip(
  projectName: string,
  files: GeneratedFile[]
): Promise<void> {
  const zip = new JSZip();
  const folderName = safeSlug(projectName);
  const folder = zip.folder(folderName);
  files.forEach((file) => {
    folder?.file(file.path, file.content);
  });
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `${folderName}.zip`);
}

export function downloadBundleMarkdown(
  projectName: string,
  files: GeneratedFile[]
): void {
  const slug = safeSlug(projectName);
  const sections = [
    `# Bundel Kode Proyek: ${projectName || slug}`,
    `Diekspor dari RAGForge Multi-Agent Chat & MCP Builder (${files.length} file).`,
    '',
    ...files.flatMap((file) => [
      `---`,
      `## \`${file.path}\``,
      file.description,
      '',
      `\`\`\`${file.language || ''}`,
      file.content,
      `\`\`\``,
      '',
    ]),
  ];
  const blob = new Blob([sections.join('\n')], {
    type: 'text/markdown;charset=utf-8',
  });
  triggerBlobDownload(blob, `${slug}-all-files.md`);
}

export function downloadBundleText(
  projectName: string,
  files: GeneratedFile[]
): void {
  const slug = safeSlug(projectName);
  const sections = [
    `PROYEK: ${projectName || slug}`,
    `JUMLAH FILE: ${files.length}`,
    '',
    ...files.flatMap((file) => [
      `================================================================`,
      `FILE: ${file.path} (${file.language})`,
      `DESKRIPSI: ${file.description}`,
      `================================================================`,
      file.content,
      '',
    ]),
  ];
  const blob = new Blob([sections.join('\n')], {
    type: 'text/plain;charset=utf-8',
  });
  triggerBlobDownload(blob, `${slug}-all-files.txt`);
}

export function downloadSingleFile(file: GeneratedFile): void {
  const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, file.path.split('/').pop() || file.path);
}
