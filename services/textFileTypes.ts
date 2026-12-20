import { Platform } from 'react-native';

/**
 * Types de fichiers texte joignables / importables (pièces jointes, guides,
 * base de connaissances). `.mdx` n'a pas de type MIME standard : sur le web
 * et Electron, le sélecteur filtre via l'attribut `accept`, donc on y liste
 * aussi les extensions explicites. Sur Android/iOS, le sélecteur n'accepte que
 * des types MIME : on garde `*\/*` pour que `.mdx` reste visible.
 */
export const MARKDOWN_EXTENSIONS = ['md', 'mdx', 'markdown'] as const;

export const TEXT_FILE_EXTENSIONS = [
  ...MARKDOWN_EXTENSIONS, 'txt', 'json', 'ts', 'tsx', 'js', 'jsx', 'py', 'rs', 'go',
  'java', 'kt', 'swift', 'c', 'cpp', 'cs', 'css', 'html', 'yml', 'yaml', 'toml',
  'env', 'sh', 'sql', 'xml', 'csv',
] as const;

export function fileExtension(name: string | undefined | null): string {
  const n = String(name ?? '');
  const i = n.lastIndexOf('.');
  return i > 0 ? n.slice(i + 1).toLowerCase() : '';
}

export function isMarkdownFileName(name: string | undefined | null): boolean {
  return (MARKDOWN_EXTENSIONS as readonly string[]).includes(fileExtension(name));
}

export function isTextFileName(name: string | undefined | null): boolean {
  return (TEXT_FILE_EXTENSIONS as readonly string[]).includes(fileExtension(name));
}

/** Retire l'extension .md / .mdx / .markdown / .txt d'un titre de fichier. */
export function stripTextExtension(name: string | undefined | null): string {
  return String(name ?? '').replace(/\.(mdx?|markdown|txt)$/i, '');
}

/** Types pour DocumentPicker.getDocumentAsync selon la plateforme. */
export function textPickerTypes(os: string = Platform.OS): string[] {
  if (os === 'web') {
    return [
      'text/*', 'text/markdown', 'text/mdx', 'application/json',
      ...TEXT_FILE_EXTENSIONS.map((e) => '.' + e),
    ];
  }
  return ['*/*'];
}
