// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import ThemeOpenInMenu from '../theme-open-in-menu';

describe( 'ThemeOpenInMenu', () => {
	test( 'copies the same prompt as the assistant links and keeps the menu open', async () => {
		const writeText = vi.fn().mockResolvedValue( undefined );
		Object.defineProperty( navigator, 'clipboard', { configurable: true, value: { writeText } } );
		try {
			render( <ThemeOpenInMenu name="Lather" canonicalUrl="https://wordpress.com/theme/lather" /> );
			fireEvent.click( screen.getByRole( 'button', { name: 'Start with AI' } ) );
			const link = await screen.findByRole( 'menuitem', { name: /ChatGPT/ } );
			fireEvent.click( screen.getByRole( 'menuitem', { name: 'Copy prompt' } ) );
			expect( await screen.findByRole( 'menuitem', { name: 'Copied' } ) ).toBeTruthy();
			expect( writeText ).toHaveBeenCalledWith( new URL( link.href ).searchParams.get( 'q' ) );
		} finally {
			delete navigator.clipboard;
		}
	} );
	test.each( [
		[ 'ChatGPT', 'https://chatgpt.com/' ],
		[ 'Claude', 'https://claude.ai/new' ],
		[ 'WordPress Studio', 'https://app.wordpress.studio/new' ],
	] )(
		'links to %s with a public theme prompt and tracks the choice',
		async ( name, destination ) => {
			const recordTracksEvent = vi.fn();
			render(
				<ThemeOpenInMenu
					name="A & B"
					canonicalUrl="https://wordpress.com/theme/a-b#private"
					themeId="a-b"
					themeType="premium"
					themeTier={ { slug: 'personal' } }
					recordTracksEvent={ recordTracksEvent }
				/>
			);
			fireEvent.click( screen.getByRole( 'button', { name: 'Start with AI' } ) );
			const link = await screen.findByRole( 'menuitem', { name: new RegExp( name ) } );
			const url = new URL( link.href );
			expect( url.origin + url.pathname ).toBe( destination );
			const isStudio = name === 'WordPress Studio';
			const prompt = expect.any( String );
			expect( Object.fromEntries( url.searchParams ) ).toEqual(
				isStudio ? { prompt } : { q: prompt }
			);
			expect( url.searchParams.get( isStudio ? 'prompt' : 'q' ) ).toContain(
				'A & B theme (https://wordpress.com/theme/a-b)'
			);
			expect( link.target ).toBe( '_blank' );
			fireEvent.click( link );
			expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_theme_sheet_open_in_click', {
				assistant: isStudio ? 'studio' : name.toLowerCase(),
				theme: 'a-b',
				theme_type: 'premium',
				theme_tier: 'personal',
			} );
		}
	);
} );
