import { expect, it } from 'vitest';
import { blogs, collectionChoices } from './reading.ts';

const did = 'did:web:river.example';
const pub = (key: string) => ({
	uri: `at://${did}/site.standard.publication/${key}`,
	value: { $type: 'site.standard.publication', name: key }
});
const doc = (site: string, owner = did) => ({
	uri: `at://${owner}/site.standard.document/story`,
	value: {
		$type: 'site.standard.document',
		title: 'Notes',
		site,
		publishedAt: '2026-03-01T10:00:00Z'
	}
});

it('suggests only publications with an actual article, irrespective of name or legacy key', () => {
	const items = [pub('blento.self'), pub('journal'), pub('unused')];
	expect(blogs(did, items, [], false)).toEqual([]);
	expect(
		blogs(did, items, [doc(items[1].uri), doc(items[0].uri, 'did:web:other.example')], false)
	).toEqual([{ name: 'journal', uri: items[1].uri }]);
	expect(blogs(did, items, [doc(items[0].uri)], true)).toEqual([
		{ name: 'blento.self', uri: items[0].uri }
	]);
	expect(() => blogs(did, items, [doc('https://elsewhere.example')], true)).toThrow('Incomplete');
});

it('rejects foreign, malformed and mislabelled Semble choices', () => {
	const row = {
		uri: `at://${did}/network.cosmik.collection/books`,
		value: { $type: 'network.cosmik.collection', name: 'River books' }
	};
	expect(
		collectionChoices(did, [
			row,
			{ ...row, uri: row.uri.replace(did, 'did:web:other.example') },
			{ ...row, uri: row.uri + '/more' },
			{ ...row, value: { ...row.value, $type: 'network.cosmik.card' } }
		])
	).toEqual([{ key: 'books', name: 'River books' }]);
});
