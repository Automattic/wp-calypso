import {
	getGroupDescriptors,
	getGroupIntents,
	getSiteGrantedReads,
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
		const read = ( enabled ) => ( { enabled, readonly: true } );
		const write = ( enabled ) => ( { enabled, readonly: false } );
		const optIn = ( enabled ) => ( { enabled, readonly: true, requires_opt_in: true } );
		const oldShapeWrite = { enabled: false, annotations: { readonly: false } };

		it.each( [
			[ 'follows the account when the account tool is off', write( false ), true, false, false ],
			[ 'follows the account when the account tool is on', write( true ), true, false, true ],
			[ 'is off when sites are off by default', write( true ), false, false, false ],
			[ 'shows a read tool on when the site grants reads', read( false ), false, true, true ],
			[ 'never grants a write tool', write( false ), true, true, false ],
			[ 'never grants a write tool in the old shape', oldShapeWrite, true, true, false ],
			[ 'keeps an opt-in tool off when the account has it off', optIn( false ), true, true, false ],
			[ 'keeps an opt-in tool on when the account has it on', optIn( true ), true, true, true ],
		] )(
			'with nothing saved for the site, %s',
			( _, tool, defaultEnabled, siteGrantsReads, expected ) => {
				expect( isSiteMcpToolEnabled( tool, false, defaultEnabled, siteGrantsReads ) ).toBe(
					expected
				);
			}
		);

		it( 'uses the merged value once the site has saved tools', () => {
			expect( isSiteMcpToolEnabled( read( true ), true, false ) ).toBe( true );
		} );
	} );

	describe( 'getSiteGrantedReads', () => {
		const tools = {
			read: { enabled: false, readonly: true },
			write: { enabled: false, readonly: false },
			'old-shape-write': { enabled: false, annotations: { readonly: false } },
			'opt-in': { enabled: false, readonly: true, requires_opt_in: true },
			hidden: { enabled: false, readonly: true, visible: false },
		};

		it.each( [
			[ 'the ordinary read tools when the site grants reads', false, true, { read: true } ],
			[ 'nothing once the site has saved tools', true, true, {} ],
			[ 'nothing when the site does not grant reads', false, false, {} ],
		] )( 'returns %s', ( _, hasSiteAbilityOverrides, siteGrantsReads, expected ) => {
			expect( getSiteGrantedReads( tools, hasSiteAbilityOverrides, siteGrantsReads ) ).toEqual(
				expected
			);
		} );
	} );
} );
