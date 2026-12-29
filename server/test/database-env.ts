const url = process.env.TEST_DATABASE_URL;
if (!url || new URL(url).searchParams.get('schema') !== 'cf_test') {
  throw new Error('Set TEST_DATABASE_URL to an isolated PostgreSQL database with ?schema=cf_test');
}
process.env.DATABASE_URL = url;
