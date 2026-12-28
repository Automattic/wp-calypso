/**
 * @vitest-environment jsdom
 *
 * Tests the teaser entry's registerPlugin wiring: it registers only when the host
 * sent an upgrade link, so a page without the teaser data shows nothing. The
 * config import and the teaser itself are mocked.
 */

import { vi } from 'vitest';
vi.mock( '../config', () => ( {} ) );
vi.mock( '@automattic/agents-manager/src/components/teaser-dock', () => ( {
	AgentTeaser: function AgentTeaser() {
		return null;
	},
} ) );

const mockRegisterPlugin = vi.fn();
vi.mock( '@wordpress/plugins', () => ( { registerPlugin: mockRegisterPlugin } ) );

const loadEntry = async () => {
	vi.resetModules();
	await import( '../agents-manager-gutenberg-teaser' );
};

describe( 'agents-manager-gutenberg-teaser entry', () => {
	beforeEach( () => {
		mockRegisterPlugin.mockClear();
		delete globalThis.agentsManagerData;
	} );

	afterEach( () => {
		delete globalThis.agentsManagerData;
	} );

	it( 'registers the teaser plugin when the host sends an upgrade link', async () => {
		globalThis.agentsManagerData = {
			sectionName: 'gutenberg-teaser',
			teaser: { upgradeUrl: 'https://wordpress.com/setup/plan-upgrade?x=1' },
		};

		await loadEntry();

		expect( mockRegisterPlugin ).toHaveBeenCalledWith(
			'jetpack-agents-manager-teaser',
			expect.objectContaining( { render: expect.any( Function ) } )
		);
	} );

	it.each( [
		[ 'no inline data', undefined ],
		[ 'no teaser data', { sectionName: 'gutenberg-teaser' } ],
		[ 'no upgrade link', { teaser: { upgradeUrl: '' } } ],
	] )( 'registers nothing with %s', async ( _case, inlineData ) => {
		globalThis.agentsManagerData = inlineData;

		await loadEntry();

		expect( mockRegisterPlugin ).not.toHaveBeenCalled();
	} );
} );
