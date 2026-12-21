import { describe, expect, it } from 'vitest';
import {
	decodePolyline,
	formatDate,
	formatDistance,
	formatDuration,
	formatPace,
	lastSevenDays,
	readActivities,
	readActivity
} from './activity.ts';
import { checkRelayed, clientLink, readClient } from './client.ts';
import { forMyActivity } from '../loads.ts';

const DID = 'did:plc:gxtm42yvxkrx7bygfcxwttd2';
const KIMBIA = 'https://kimbia.app/client-metadata.json';
const kimbia = {
	client_id: KIMBIA,
	client_name: 'Kimbia',
	client_uri: 'https://kimbia.app',
	logo_uri: 'https://kimbia.app/icons/icon-512.png',
	'space.for-my.activity_url_template': 'https://kimbia.app/{did}/activity/{rkey}'
};
// As Kimbia writes them: decimal strings, a day-precision start and a Garmin source.
const run = {
	$type: 'space.for-my.activity',
	sport: 'run',
	discipline: 'road',
	title: 'Sortie longue 16k',
	startedAt: '2026-12-20T12:00:00.000Z',
	startedAtPrecision: 'day',
	distance: '15606.5',
	movingTime: 5135,
	elevationGain: '67.0',
	polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
	sources: [{ service: 'garmin' }],
	createdWith: { clientId: KIMBIA },
	createdAt: '2026-12-20T15:00:00.000Z'
};

describe('activity records', () => {
	it('keeps what the cards show, checked', () => {
		const activity = readActivity(run, `at://${DID}/space.for-my.activity/3n53xjbph2sdp`);
		expect(activity).toMatchObject({
			sport: 'run',
			title: 'Sortie longue 16k',
			dayOnly: true,
			distance: 15606.5,
			movingTime: 5135,
			elevationGain: 67,
			clientId: KIMBIA
		});
		expect(activity?.route).toEqual([
			[38.5, -120.2],
			[40.7, -120.95],
			[43.252, -126.453]
		]);
		expect(activity).not.toHaveProperty('offset');
	});

	it('drops what does not pass', () => {
		expect(readActivity({ ...run, sport: '' })).toBeUndefined();
		expect(readActivity({ ...run, startedAt: 'soon' })).toBeUndefined();
		const odd = readActivity({
			...run,
			distance: 15606.5,
			movingTime: -1,
			polyline: '\u0000',
			environment: 'virtual',
			createdWith: { clientId: 'http://kimbia.app/client-metadata.json' }
		});
		expect(odd).not.toHaveProperty('distance');
		expect(odd).not.toHaveProperty('movingTime');
		expect(odd).not.toHaveProperty('route');
		expect(odd).not.toHaveProperty('clientId');
		expect(decodePolyline('\u0000')).toBeUndefined();
	});

	it('sorts by start, not by record key', () => {
		const list = readActivities([
			{
				uri: `at://${DID}/space.for-my.activity/3new`,
				value: { ...run, startedAt: '2019-05-01T08:00:00Z' }
			},
			{ uri: `at://${DID}/space.for-my.activity/3old`, value: run }
		]);
		expect(list.map((activity) => activity.title && activity.start)).toEqual([
			Date.parse(run.startedAt),
			Date.parse('2019-05-01T08:00:00Z')
		]);
	});

	it('formats in both units', () => {
		const activity = readActivity(run)!;
		expect(formatDistance(15606.5, 'km')).toBe('15.6 km');
		expect(formatDistance(15606.5, 'mi')).toBe('9.70 mi');
		expect(formatDistance(1500, 'km', 'swim')).toBe('1,500 m');
		expect(formatDuration(5135)).toBe('1:25:35');
		expect(formatPace(activity, 'km')).toBe('5:29 /km');
		expect(formatPace({ ...activity, sport: 'ride' }, 'mi')).toBe('6.8 mph');
		expect(formatPace({ ...activity, officialTimeMs: 4_800_000 }, 'km')).toBe('5:08 /km');
		expect(formatDate(activity)).toBe('Sun, Dec 20, 2026');
		expect(
			formatDate({ ...activity, start: Date.parse('2026-04-19T23:30:00Z'), offset: 120 })
		).toBe('Mon, Apr 20, 2026');
	});

	it('totals the last 7 days and keeps day-only activities on their date', () => {
		const now = Date.parse('2026-12-20T18:00:00Z');
		const activities = readActivities(
			[0, 1, 3, 7].map((daysAgo) => ({
				value: { ...run, startedAt: new Date(Date.UTC(2026, 11, 20 - daysAgo, 12)).toISOString() }
			}))
		);
		const week = lastSevenDays(activities, now);
		expect(week.count).toBe(3);
		expect(Math.round(week.distance)).toBe(46820);
		expect(week.days).toHaveLength(7);
		expect(week.days.map((day) => day.count)).toEqual([0, 0, 0, 1, 0, 1, 1]);
	});
});

describe('the app that wrote it', () => {
	it('reads Kimbia and links to the activity there', () => {
		const client = readClient(kimbia, KIMBIA)!;
		expect(client).toEqual({
			name: 'Kimbia',
			logo: 'https://kimbia.app/icons/icon-512.png',
			home: 'https://kimbia.app/',
			template: 'https://kimbia.app/{did}/activity/{rkey}'
		});
		expect(clientLink(client, `at://${DID}/space.for-my.activity/3n53xjbph2sdp`)).toBe(
			`https://kimbia.app/${DID}/activity/3n53xjbph2sdp`
		);
		expect(checkRelayed(client, KIMBIA)).toEqual(client);
	});

	it('refuses a document that is not the client, or links off its site', () => {
		expect(
			readClient({ ...kimbia, client_id: 'https://evil.example/x.json' }, KIMBIA)
		).toBeUndefined();
		const off = readClient(
			{
				...kimbia,
				logo_uri: 'https://evil.example/logo.png',
				client_uri: 'javascript:alert(1)',
				'space.for-my.activity_url_template': 'https://evil.example/{did}/{rkey}'
			},
			KIMBIA
		);
		expect(off).toEqual({ name: 'Kimbia' });
		expect(clientLink(off, `at://${DID}/space.for-my.activity/3n53xjbph2sdp`)).toBeUndefined();
		expect(
			readClient(
				{ ...kimbia, 'space.for-my.activity_url_template': 'https://kimbia.app/{handle}' },
				KIMBIA
			)
		).not.toHaveProperty('template');
		// A relay cannot add what the metadata could not have.
		expect(checkRelayed({ name: 'Kimbia', logo: 'https://evil.example/x.png' }, KIMBIA)).toEqual({
			name: 'Kimbia'
		});
	});

	it('falls back to the app when the activity address does not fit the template', () => {
		const client = readClient(kimbia, KIMBIA)!;
		expect(clientLink(client, 'at://not a did/space.for-my.activity/x/y')).toBe(
			'https://kimbia.app/'
		);
	});
});

describe('the latest activity', () => {
	it('reads the last activities of the account the card follows', async () => {
		const read: unknown[] = [];
		const sources = {
			resolveNode: async (node: { inputs?: { source: unknown }[] }) => {
				read.push(node.inputs?.[0]?.source);
				return {};
			}
		} as never;
		const latest = (repo?: string) =>
			({
				id: 'n',
				kind: 'leaf',
				content: {
					$type: 'page.atmo.content#recordRef',
					context: {
						$type: 'page.atmo.source#latestRecord',
						collection: 'space.for-my.activity',
						...(repo && { repo })
					}
				}
			}) as never;
		await forMyActivity(latest(), sources);
		await forMyActivity(latest(DID), sources);
		expect(read).toEqual([
			{ $type: 'page.atmo.source#repoRecords', collection: 'space.for-my.activity', limit: 100 },
			{
				$type: 'page.atmo.source#repoRecords',
				collection: 'space.for-my.activity',
				limit: 100,
				repo: DID
			}
		]);
	});
});
