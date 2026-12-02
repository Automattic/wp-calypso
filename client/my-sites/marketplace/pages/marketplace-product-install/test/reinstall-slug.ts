import { getReinstallSlug } from '../reinstall-slug';

describe( 'getReinstallSlug', () => {
	// Installing the wrong slug puts a plugin the customer didn't ask for on their site.
	it.each( [
		{
			name: 'a wordpress.org plugin installs from its route slug',
			args: { pluginSlug: 'give', marketplacePlugin: undefined, isWporgPlugin: true },
			expected: 'give',
		},
		{
			name: 'a marketplace product listed from wordpress.org installs from its org_slug',
			args: {
				pluginSlug: 'woocommerce-payments',
				marketplacePlugin: { org_slug: 'woocommerce-payments' },
				isWporgPlugin: false,
			},
			expected: 'woocommerce-payments',
		},
		{
			name: 'a paid product with its own software_slug never installs its free org_slug edition',
			args: {
				pluginSlug: 'sensei-pro',
				marketplacePlugin: { software_slug: 'sensei-pro', org_slug: 'sensei-lms' },
				isWporgPlugin: false,
			},
			expected: null,
		},
		{
			name: 'nothing while the marketplace lookup has not settled',
			args: { pluginSlug: 'sensei-pro', marketplacePlugin: undefined, isWporgPlugin: false },
			expected: null,
		},
	] )( '$name', ( { args, expected } ) => {
		expect( getReinstallSlug( { isPluginUploadFlow: false, ...args } ) ).toBe( expected );
	} );
} );
