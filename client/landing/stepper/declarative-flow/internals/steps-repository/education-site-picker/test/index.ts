import { isUpgradableToStudentPlan } from '..';
import type { SiteDetails } from '@automattic/data-stores';

const freeSite = {
	capabilities: { manage_options: true },
	plan: { is_free: true },
	jetpack: false,
	is_wpcom_staging_site: false,
	options: {},
};

describe( 'isUpgradableToStudentPlan', () => {
	it.each( [
		[ 'a free site the user manages', {}, true ],
		[ 'a site with a paid plan', { plan: { is_free: false } }, false ],
		[ 'a site the user doesn’t manage', { capabilities: { manage_options: false } }, false ],
		[ 'a Jetpack site', { jetpack: true }, false ],
		[ 'a staging site', { is_wpcom_staging_site: true }, false ],
		[ 'a P2', { options: { is_wpforteams_site: true } }, false ],
		[ 'a domain-only site', { options: { is_domain_only: true } }, false ],
	] )( '%s', ( _label, overrides, expected ) => {
		expect(
			isUpgradableToStudentPlan( { ...freeSite, ...overrides } as unknown as SiteDetails )
		).toBe( expected );
	} );
} );
