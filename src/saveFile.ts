import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Saves a text file and opens the share sheet, so the person can keep it in Files, Drive or email. */
export async function saveTextFile(name: string, text: string, mimeType: string): Promise<'shared' | 'saved'> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name, UTI: 'public.json' });
    return 'shared';
  }
  return 'saved';
}
