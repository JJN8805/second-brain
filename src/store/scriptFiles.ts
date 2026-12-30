/** Putting a picture, GIF, video or recording inside a script page's text. The bytes go in the same file store as every other picture, so sync, backup and clean-up treat them alike (a script's `data-file` ids are counted by `lib/files.ts`). */
import { getStorage } from './notes';
import { toast } from './ui';
import { prepareImage } from './images';
import { readVideoInfo } from './video';
import { coverProblem, isVideoFile, kindOfFile, mediaProblem, mimeOf, nameFromFile, videoMimeOf } from '../lib/media';

export interface StoredFile {
  fileId: string;
  kind: 'image' | 'video' | 'audio';
  name: string;
}

/** Stores one file, or says (in a toast) why not and returns null. */
export async function storeScriptFile(file: File): Promise<StoredFile | null> {
  const label = nameFromFile(file.name, 'File');
  try {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) throw new Error('PDFs can be placed on a free canvas page');
    if (isVideoFile(file)) {
      const problem = coverProblem(file);
      if (problem) throw new Error(problem);
      const blob = new Blob([file], { type: videoMimeOf(file) });
      await readVideoInfo(blob);
      return { fileId: await getStorage().putImage(blob), kind: 'video', name: label };
    }
    const kind = kindOfFile(file);
    if (kind === 'audio') {
      const problem = mediaProblem({ type: file.type, name: file.name, size: file.size }, 'audio');
      if (problem) throw new Error(problem);
      return { fileId: await getStorage().putImage(new Blob([file], { type: mimeOf(file) })), kind: 'audio', name: label };
    }
    if (kind === 'image' || file.type.startsWith('image/')) {
      const problem = coverProblem(file);
      if (problem) throw new Error(problem);
      const { blob } = await prepareImage(file);
      return { fileId: await getStorage().putImage(blob), kind: 'image', name: label };
    }
    throw new Error('only pictures, GIFs, videos and audio can be placed here');
  } catch (e) {
    toast(`Couldn’t add ${label}: ${e instanceof Error ? e.message : 'unknown error'}.`);
    return null;
  }
}

/** Opens the system file picker and resolves with the chosen file (null when it is closed without a choice). */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    const done = (f: File | null) => {
      input.remove();
      resolve(f);
    };
    input.onchange = () => done(input.files?.[0] ?? null);
    input.oncancel = () => done(null);
    document.body.append(input);
    input.click();
  });
}
