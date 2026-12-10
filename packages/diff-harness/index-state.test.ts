import { describe, expect, it } from 'vitest';
import { bootstrapComplete, jsonOutput } from './index-state.ts';

const output = (results: unknown[]) =>
	`▲ [WARNING] Processing wrangler.jsonc configuration:\n${JSON.stringify([{ results, success: true }])}`;

describe('bootstrapComplete', () => {
	it('accepts a complete Alluvium load', () => {
		const value = JSON.stringify({ v: 1, phase: 'complete' });
		expect(bootstrapComplete(output([{ value }]))).toBe(true);
	});

	it('refuses an index Contrail only filled on demand (no Alluvium load)', () => {
		expect(bootstrapComplete(output([]))).toBe(false);
	});

	it('refuses a load still running', () => {
		const value = JSON.stringify({ v: 1, phase: 'records' });
		expect(bootstrapComplete(output([{ value }]))).toBe(false);
	});

	it('refuses an error or no output', () => {
		expect(bootstrapComplete('✘ [ERROR] no such table: _contrail_meta')).toBe(false);
		expect(bootstrapComplete('')).toBe(false);
	});
});

describe('jsonOutput', () => {
	it('reads the JSON after warnings', () => {
		expect(jsonOutput(`▲ [WARNING] x\n[{"name":"page:2:a"}]\n`)).toEqual([{ name: 'page:2:a' }]);
		expect(jsonOutput('[]')).toEqual([]);
	});

	it('is undefined without JSON', () => {
		expect(jsonOutput('✘ [ERROR] x')).toBeUndefined();
	});
});
