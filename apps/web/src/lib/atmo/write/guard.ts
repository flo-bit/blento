/**
 * The server's last word on a `page.atmo` write, whatever the browser sent: the write path must
 * be on for this account, the key must be one this app writes, and the record must pass the same
 * checks the write step ran (check.ts). Pure, so it is tested without a server.
 */
import { recordIssues } from './check.ts';

const TID = /^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/;

export function atmoWriteRefusal(input: {
	/** `canWriteAtmo()` for the signed-in account. */
	allowed: boolean;
	did: string;
	collection: string;
	rkey: string;
	record: unknown;
}): { status: number; message: string } | null {
	if (!input.allowed) return { status: 403, message: 'Saving page.atmo records is not turned on' };
	const keyOk =
		input.collection === 'page.atmo.site' ? input.rkey === 'self' : TID.test(input.rkey);
	if (!keyOk) return { status: 400, message: `Invalid record key for ${input.collection}` };
	const issues = recordIssues(input.collection, input.record, input.did);
	if (issues.length) {
		return {
			status: 400,
			message: `Invalid ${input.collection} record: ${issues
				.slice(0, 5)
				.map((issue) => (issue.path ? `${issue.path}: ${issue.message}` : issue.message))
				.join('; ')}`
		};
	}
	return null;
}
