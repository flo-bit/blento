import { expect, it } from 'vitest';
import { publicationLabels } from './publication-labels.ts';

it('tells publications with the same name apart by address', () => {
	const did = 'at://did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/site.standard.publication';
	expect(
		publicationLabels([
			{ uri: `${did}/a`, name: 'flo-bit', url: 'https://flo-bit.pckt.blog' },
			{ uri: `${did}/b`, name: 'flo-bit', url: 'https://blento.app/flo-bit.dev/test/' },
			{ uri: `${did}/c`, name: 'flo-bit', url: 'not a url' },
			{ uri: `${did}/d`, name: 'Notes', url: 'https://notes.example' }
		]).map((p) => p.label)
	).toEqual([
		'flo-bit (flo-bit.pckt.blog)',
		'flo-bit (blento.app/flo-bit.dev/test)',
		'flo-bit (c)',
		'Notes'
	]);
});
