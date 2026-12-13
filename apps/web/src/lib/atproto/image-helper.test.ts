import { afterEach, expect, it, vi } from 'vitest';
import { compressImage } from './image-helper.ts';

vi.mock('./methods', () => ({}));
afterEach(() => vi.unstubAllGlobals());

it('retries when a small source encodes to a larger image than the upload limit', async () => {
	vi.stubGlobal(
		'Image',
		class {
			width = 1600;
			height = 900;
			onload!: () => void;
			set src(_: string) {
				this.onload();
			}
		}
	);
	vi.stubGlobal(
		'FileReader',
		class {
			onload!: (event: unknown) => void;
			readAsDataURL() {
				queueMicrotask(() => this.onload({ target: { result: 'data:image/jpeg;base64,AA==' } }));
			}
		}
	);
	const toBlob = vi.fn((done: BlobCallback, type: string, quality: number) => {
		done(new Blob([new Uint8Array(quality >= 0.9 ? 1_100_000 : 800_000)], { type }));
	});
	vi.stubGlobal('document', {
		createElement: () => ({
			getContext: () => ({ drawImage: vi.fn() }),
			toDataURL: () => 'data:image/webp',
			toBlob
		})
	});
	const { blob } = await compressImage(new Blob(['small']));
	expect(blob.size).toBe(800_000);
	expect(toBlob).toHaveBeenCalledTimes(2);
});
