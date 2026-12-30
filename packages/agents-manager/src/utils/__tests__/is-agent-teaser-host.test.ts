import { isAgentTeaserHost } from '../is-agent-teaser-host';

describe( 'isAgentTeaserHost', () => {
	afterEach( () => {
		delete ( window as { agentsManagerData?: unknown } ).agentsManagerData;
	} );

	it.each( [
		[ { teaser: { upgradeUrl: 'https://wordpress.com/setup/plan-upgrade' } }, true ],
		[ {}, false ],
		[ undefined, false ],
	] )( 'reads the teaser flag from the inline data %o', ( inlineData, expected ) => {
		( window as { agentsManagerData?: unknown } ).agentsManagerData = inlineData;

		expect( isAgentTeaserHost() ).toBe( expected );
	} );
} );
