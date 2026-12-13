import { useCallback, useEffect, useState } from 'react';
import { bumpStat } from 'calypso/lib/analytics/mc';
import { useSelector } from 'calypso/state';
import { getPreference, hasReceivedRemotePreferences } from 'calypso/state/preferences/selectors';
import {
	ColorSchemeContextProvider,
	DEFAULT_SCHEME,
	PREFERENCE_KEY,
	isColorScheme,
} from './shared';
import type { ColorSchemeContextType } from './shared';
import type { ColorSchemeThemeProvider } from './theme-provider';
import type { ReactNode } from 'react';

let loadedThemeProvider: typeof ColorSchemeThemeProvider | null = null;

/**
 * Loads the WPDS theme provider, which bundles the color generator, only when a non-light scheme needs it.
 * It's kept once loaded, so later mounts render it in the same commit as `data-theme`.
 */
function useThemeProvider( needed: boolean ) {
	const [ , setLoaded ] = useState( !! loadedThemeProvider );

	useEffect( () => {
		if ( ! needed || loadedThemeProvider ) {
			return;
		}

		import(
			/* webpackChunkName: "async-load-calypso-lib-color-scheme-theme-provider" */ './theme-provider'
		).then(
			( module ) => {
				loadedThemeProvider = module.ColorSchemeThemeProvider;
				setLoaded( true );
			},
			() => bumpStat( 'calypso_chunk_error', 'color-scheme-theme-provider' )
		);
	}, [ needed ] );

	return loadedThemeProvider;
}

export function ClassicColorSchemeProvider( {
	children,
	enabled = true,
}: {
	children: ReactNode;
	enabled?: boolean;
} ) {
	const isReady = useSelector( hasReceivedRemotePreferences );
	const savedColorScheme = useSelector( ( state ) => getPreference( state, PREFERENCE_KEY ) );
	const colorScheme = isColorScheme( savedColorScheme ) ? savedColorScheme : DEFAULT_SCHEME;

	// Without seeds, the light theme is the stylesheet defaults, so it needs no provider.
	const needsThemeProvider = enabled && isReady && colorScheme !== 'light';
	const ThemeProvider = useThemeProvider( needsThemeProvider );

	const setColorScheme = useCallback< ColorSchemeContextType[ 'setColorScheme' ] >(
		() => undefined,
		[]
	);

	// `data-theme` turns on dark styles that read the provider's tokens, so it waits for the provider.
	return (
		<ColorSchemeContextProvider
			colorScheme={ colorScheme }
			enabled={ enabled }
			isReady={ isReady && ( ! needsThemeProvider || !! ThemeProvider ) }
			restoreOnUnmount
			setColorScheme={ setColorScheme }
			waitForReady={ false }
		>
			{ needsThemeProvider && ThemeProvider && <ThemeProvider enabled /> }
			{ children }
		</ColorSchemeContextProvider>
	);
}
