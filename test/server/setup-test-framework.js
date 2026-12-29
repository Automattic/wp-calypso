import nock from 'nock';
import { vi } from 'vitest';

// Disables all network requests for all tests.
nock.disableNetConnect();

beforeAll( () => {
	// reactivate nock on test start
	if ( ! nock.isActive() ) {
		nock.activate();
	}
} );

afterAll( () => {
	// helps clean up nock after each test run and avoid memory leaks
	nock.restore();
	nock.cleanAll();
} );

// Don't need to mock specific functions for any tests, but mocking
// module because it accesses the `document` global.
vi.mock( 'wpcom-proxy-request', () => ( {
	__esModule: true,
} ) );

// Accesses `window` when loaded. The Document templates' imports reach it, and server bundles
// tree-shake it away, but tests run unbundled.
vi.mock( 'smooch', () => ( { default: {} } ) );
