// @vitest-environment jsdom
import { isAutomatticianQuery } from '@automattic/api-queries';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import ThemeOpenInMenu from '../theme-open-in-menu';

function renderMenu( menu, teams = [] ) {
	const client = new QueryClient();
	client.setQueryData( isAutomatticianQuery().queryKey, { teams } );
	return render( <QueryClientProvider client={ client }>{ menu }</QueryClientProvider> );
}

describe( 'ThemeOpenInMenu', () => {
	test.each( [ { teams: [] }, { teams: [ { slug: 'other' } ] } ] )(
		'offers the public actions without WordPress Studio for $teams',
		async ( { teams } ) => {
			renderMenu(
				<ThemeOpenInMenu name="Lather" canonicalUrl="https://wordpress.com/theme/lather" />,
				teams
			);
			fireEvent.click( screen.getByRole( 'button', { name: 'Start with AI' } ) );
			expect(
				( await screen.findAllByRole( 'menuitem' ) ).map( ( item ) => item.textContent )
			).toEqual( [ 'ChatGPT', 'Claude', 'Copy prompt' ] );
		}
	);

	test( 'copies the same prompt as the assistant links and keeps the menu open', async () => {
		const recordTracksEvent = vi.fn();
		const writeText = vi.fn().mockResolvedValue( undefined );
		Object.defineProperty( navigator, 'clipboard', { configurable: true, value: { writeText } } );
		try {
			renderMenu(
				<ThemeOpenInMenu
					name="Lather"
					canonicalUrl="https://wordpress.com/theme/lather"
					themeId="lather"
					themeType="premium"
					themeTier={ { slug: 'personal' } }
					recordTracksEvent={ recordTracksEvent }
				/>
			);
			fireEvent.click( screen.getByRole( 'button', { name: 'Start with AI' } ) );
			const link = await screen.findByRole( 'menuitem', { name: /ChatGPT/ } );
			fireEvent.click( screen.getByRole( 'menuitem', { name: 'Copy prompt' } ) );
			expect( await screen.findByRole( 'menuitem', { name: 'Copied' } ) ).toBeTruthy();
			expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
			expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_theme_sheet_copy_prompt_click', {
				theme: 'lather',
				theme_type: 'premium',
				theme_tier: 'personal',
			} );
			expect( writeText ).toHaveBeenCalledWith( new URL( link.href ).searchParams.get( 'q' ) );
		} finally {
			delete navigator.clipboard;
		}
	} );
	test.each( [
		[ 'ChatGPT', 'https://chatgpt.com/' ],
		[ 'Claude', 'https://claude.ai/new' ],
		[ 'WordPress Studio', 'https://app.wordpress.studio/' ],
	] )(
		'links to %s with a public theme prompt and tracks the choice',
		async ( name, destination ) => {
			const recordTracksEvent = vi.fn();
			renderMenu(
				<ThemeOpenInMenu
					name="A & B"
					canonicalUrl="https://wordpress.com/theme/a-b#private"
					themeId="a-b"
					themeType="premium"
					themeTier={ { slug: 'personal' } }
					recordTracksEvent={ recordTracksEvent }
				/>,
				name === 'WordPress Studio' ? [ { slug: 'a8c' } ] : []
			);
			fireEvent.click( screen.getByRole( 'button', { name: 'Start with AI' } ) );
			const link = await screen.findByRole( 'menuitem', { name: new RegExp( name ) } );
			const url = new URL( link.href );
			expect( url.origin + url.pathname ).toBe( destination );
			const isStudio = name === 'WordPress Studio';
			const studioPrompt = {
				prompt:
					'Activate the A & B theme (https://wordpress.com/theme/a-b) on this new site. Then ask me what the site is for before customizing its content.',
			};
			const publicPrompt = {
				q: expect.stringContaining( 'A & B theme (https://wordpress.com/theme/a-b)' ),
			};
			expect( Object.fromEntries( url.searchParams ) ).toEqual(
				isStudio ? studioPrompt : publicPrompt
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
