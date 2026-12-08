import {
	getGroupDescriptors,
	getGroupIntents,
	getSiteLevelEnabled,
	isSiteMcpToolEnabled,
} from '../utils';

describe( 'client/me/mcp/utils', () => {
	describe( 'getGroupDescriptors', () => {
		it( 'returns the group descriptors sorted by order', () => {
			const userSettings = {
				mcp_abilities: {
					groups: [
						{ name: 'site', label: 'Site', description: 'Manage sites.', order: 1 },
						{
							name: 'content-authoring',
							label: 'Content Authoring',
							description: 'Create posts.',
							order: 0,
						},
					],
				},
			};

			expect( getGroupDescriptors( userSettings ).map( ( s ) => s.name ) ).toEqual( [
				'content-authoring',
				'site',
			] );
		} );

		it( 'returns an empty array when groups are missing', () => {
			expect( getGroupDescriptors( {} ) ).toEqual( [] );
			expect( getGroupDescriptors( { mcp_abilities: {} } ) ).toEqual( [] );
		} );
	} );

	describe( 'getGroupIntents', () => {
		it( 'returns the stored group intents', () => {
			const userSettings = { mcp_abilities: { group_intents: { read: true, write: false } } };
			expect( getGroupIntents( userSettings ) ).toEqual( { read: true, write: false } );
		} );

		it( 'returns an empty object when group intents are missing', () => {
			expect( getGroupIntents( {} ) ).toEqual( {} );
		} );
	} );

	describe( 'getSiteLevelEnabled', () => {
		it.each( [
			[
				'only remote groups saved',
				true,
				{ remote_groups: { 'read:jetpack-stats': false } },
				true,
			],
			[ 'reset override', true, { site_level_enabled: null }, true ],
			[ 'missing override with disabled default', false, {}, false ],
			[ 'explicitly enabled', false, { site_level_enabled: true }, true ],
			[ 'explicitly disabled', true, { site_level_enabled: false }, false ],
		] )( '%s', ( _name, defaultEnabled, siteEntry, expected ) => {
			const userSettings = {
				mcp_abilities: {
					site_level_enabled_default: defaultEnabled,
					sites: [ { blog_id: 123, ...siteEntry } ],
				},
			};
			expect( getSiteLevelEnabled( userSettings, 123 ) ).toBe( expected );
		} );
	} );

	describe( 'isSiteMcpToolEnabled', () => {
		const ordinary = ( enabled ) => ( { enabled } );
		const optIn = ( enabled ) => ( { enabled, requires_opt_in: true } );

		it.each( [
			[ 'follows the account when the account tool is off', ordinary( false ), true, false, false ],
			[ 'follows the account when the account tool is on', ordinary( true ), true, false, true ],
			[ 'is off when site access is off by default', ordinary( true ), false, false, false ],
			[ 'is on when the site itself grants the tool', ordinary( false ), false, true, true ],
			[ 'keeps an opt-in tool on its account state', optIn( false ), true, true, false ],
		] )(
			'with nothing saved for the site, %s',
			( _, tool, defaultEnabled, siteGrants, expected ) => {
				expect( isSiteMcpToolEnabled( tool, false, defaultEnabled, siteGrants ) ).toBe( expected );
			}
		);

		it( 'uses the merged value once the site has saved tools', () => {
			expect( isSiteMcpToolEnabled( ordinary( true ), true, false ) ).toBe( true );
		} );
	} );
} );
