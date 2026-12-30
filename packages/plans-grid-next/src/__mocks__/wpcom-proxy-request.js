import plans from '../fixtures/plans';
import sitesPlans from '../fixtures/sites-plans';
import sitesPurchases from '../fixtures/sites-purchases';

const fixtures = [
	[ /^\/plans$/, plans ],
	[ /^\/sites\/[^/]+\/plans$/, sitesPlans ],
	[ /^\/sites\/[^/]+\/purchases$/, sitesPurchases ],
];

export default async ( { path, metaAPI } ) => {
	if ( metaAPI ) {
		return null;
	}
	const pathname = path.split( '?' )[ 0 ];
	const match = fixtures.find( ( [ pattern ] ) => pattern.test( pathname ) );
	if ( ! match ) {
		throw new Error( `No Storybook fixture for ${ path }` );
	}
	return match[ 1 ];
};

export function canAccessWpcomApis() {
	return true;
}

export function reloadProxy() {}

export function requestAllBlogsAccess() {}

export function isCookieAuthMissing() {
	return false;
}
