import { test as base, expect } from '@playwright/test';
import { BLENTO, PDS, createPerson, seedPage, type Person } from './network';

export const test = base.extend<{ person: Person }>({
	person: async ({ baseURL }, use) => {
		expect(baseURL).toBe(BLENTO);
		const person = await createPerson();
		await seedPage(person);
		await use(person);
	},
	page: async ({ page }, use) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		// Never let browser actions notify a public AppView or write to an external service.
		await page.route('**/*', async (route) => {
			const request = route.request();
			if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
				const origin = new URL(request.url()).origin;
				if (origin !== BLENTO && origin !== PDS) {
					errors.push(`Blocked external write: ${request.method()} ${origin}`);
					return route.abort('blockedbyclient');
				}
			}
			return route.continue();
		});
		await use(page);
		expect(errors, 'Uncaught browser errors or attempted external writes').toEqual([]);
	}
});
export { expect };
