// Moderation for free subdomains. Runs SQL on the subdomain database through Wrangler.
//
//   node scripts/subdomains-admin.ts show <name|did>        [--env <env>] [--local]
//   node scripts/subdomains-admin.ts revoke <name> [--ban]  [--env <env>] [--local]
//   node scripts/subdomains-admin.ts unhold <name>          [--env <env>] [--local]
//   node scripts/subdomains-admin.ts unban <did>            [--env <env>] [--local]
//
// Also accepts --config <wrangler file> and --persist-to <dir> (local testing).
//
// revoke: the page stops being served (within ~2 minutes: isolate + page cache), the name can
// never be claimed again, and with --ban the owner cannot claim another one. Blocked DIDs
// (src/lib/helpers/moderation.ts) are never served at all, with or without a revoke.
import { execFileSync } from 'node:child_process';
import { isValidName } from '../src/lib/subdomains/rules.ts';
import { revokeStatements } from '../src/lib/subdomains/store.ts';

const BINDING = 'SUBDOMAINS_DB';
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
	const i = args.indexOf(name);
	return i >= 0 ? args[i + 1] : undefined;
};
const [command, target] = args;

// Only validated names and DIDs are inlined into SQL.
const isDid = (value: string) => /^did:(plc:[a-z2-7]{24}|web:[a-z0-9.:-]+)$/.test(value);
function literal(value: unknown) {
	const text = String(value);
	if (!isValidName(text) && !isDid(text)) throw new Error(`Refusing value: ${text}`);
	return `'${text}'`;
}
function inline(sql: string, params: unknown[]) {
	return sql.replace(/\?(\d+)/g, (_, n: string) => literal(params[Number(n) - 1]));
}

function run(sql: string) {
	const env = option('--env');
	const wranglerArgs = [
		'exec',
		'wrangler',
		'd1',
		'execute',
		BINDING,
		flag('--local') ? '--local' : '--remote',
		...(env ? ['--env', env] : []),
		...(option('--config') ? ['--config', option('--config')!] : []),
		...(option('--persist-to') ? ['--persist-to', option('--persist-to')!] : []),
		'--command',
		sql
	];
	console.log(`$ wrangler d1 execute ${BINDING} … --command "${sql.replace(/\s+/g, ' ')}"`);
	execFileSync('pnpm', wranglerArgs, { stdio: 'inherit', env: { ...process.env, CI: '1' } });
}

if (!target) {
	console.error('Usage: see the comment at the top of scripts/subdomains-admin.ts');
	process.exit(1);
}

switch (command) {
	case 'show': {
		const where = isDid(target) ? `did = ${literal(target)}` : `name = ${literal(target)}`;
		run(
			`SELECT 'claim' AS kind, name, did, created_at AS at FROM subdomains WHERE ${where}
UNION ALL SELECT 'hold:' || reason, name, did, until FROM subdomain_holds WHERE ${where}
UNION ALL SELECT 'ban', NULL, did, created_at FROM subdomain_bans WHERE ${isDid(target) ? where : '0'}`
		);
		break;
	}
	case 'revoke':
		run(
			revokeStatements(target, flag('--ban'))
				.map(([sql, params]) => inline(sql, params))
				.join(';\n')
		);
		break;
	case 'unhold':
		run(`DELETE FROM subdomain_holds WHERE name = ${literal(target)}`);
		break;
	case 'unban':
		run(`DELETE FROM subdomain_bans WHERE did = ${literal(target)}`);
		break;
	default:
		console.error(`Unknown command: ${command}`);
		process.exit(1);
}
