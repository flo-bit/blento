import { toUri } from '@atmo-dev/kit/page';

/** A bare mailbox must not turn into https://user@example.com. Only infer international numbers. */
export function buttonAddress(input: string) {
	const value = input.trim();
	if (/^[^\s@/:?#]+@[^\s@/:?#]+\.[^\s@/:?#]+$/.test(value)) return toUri(`mailto:${value}`);
	if (/^\+[\d ()-]+$/.test(value)) {
		const digits = value.replace(/\D/g, '');
		return digits.length >= 7 && digits.length <= 15 ? toUri(`tel:+${digits}`) : undefined;
	}
	return toUri(value);
}
