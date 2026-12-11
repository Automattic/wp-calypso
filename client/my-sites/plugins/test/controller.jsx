/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import { browsePluginsOrPlugin, relatedPlugins } from '../controller';
import PluginNotFound from '../plugin-not-found';

describe( 'plugin routes with a slug that is not valid URI encoding', () => {
	test( 'browsePluginsOrPlugin renders the not-found view', () => {
		const next = vi.fn();
		const context = { path: '/plugins/%', params: { plugin: '%' }, query: {} };

		browsePluginsOrPlugin( context, next );

		expect( context.primary.type ).toBe( PluginNotFound );
		expect( next ).toHaveBeenCalledTimes( 1 );
	} );

	test( 'relatedPlugins renders the not-found view', () => {
		const next = vi.fn();
		const context = { path: '/plugins/%/related', params: { plugin: '%' }, query: {} };

		relatedPlugins( context, next );

		expect( context.primary.type ).toBe( PluginNotFound );
		expect( next ).toHaveBeenCalledTimes( 1 );
	} );
} );
