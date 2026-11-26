import postgres from 'postgres';
import { config } from './config';

// TeslaMate stores UTC in `timestamp without time zone` columns. Read them as UTC,
// never as the server's local time.
const utcTimestamp = {
	to: 1114,
	from: [1114],
	parse: (x: string) => new Date(x.replace(' ', 'T') + 'Z'),
	serialize: (d: Date | string) => (d instanceof Date ? d.toISOString().replace('T', ' ').replace('Z', '') : String(d))
};

let client: ReturnType<typeof connect> | undefined;

function connect() {
	const { database } = config();
	return postgres({
		host: database.host,
		port: database.port,
		database: database.name,
		username: database.user,
		password: database.pass,
		max: 4,
		idle_timeout: 60,
		connect_timeout: 5,
		connection: { application_name: 'teslamate-dash' },
		types: { utcTimestamp },
		onnotice: () => {}
	});
}

/** The shared read-only connection pool. */
export function db() {
	return (client ??= connect());
}
