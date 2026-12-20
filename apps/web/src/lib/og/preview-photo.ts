// Review copies only. A reserved, non-repository key per slot lets readShare
// count distinct photos without any file metadata, private bytes or fingerprints.
const prefix = 'bpreviewpendingphoto';
const digits = 'abcdefghijklmnopqrstuvwxyz234567';
export const photoSlot = (index: number) => prefix + digits[index >> 5] + digits[index & 31];
export const isPhotoSlot = (cid: string) => cid.startsWith(prefix);
