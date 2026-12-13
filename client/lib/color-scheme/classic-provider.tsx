import { useCallback } from 'react';
import AsyncLoad from 'calypso/components/async-load';
import { useSelector } from 'calypso/state';
import { getPreference, hasReceivedRemotePreferences } from 'calypso/state/preferences/selectors';
import {
	ColorSchemeContextProvider,
	DEFAULT_SCHEME,
	PREFERENCE_KEY,
	isColorScheme,
} from './shared';
import type { ColorSchemeContextType } from './shared';
import type { ReactNode } from 'react';

// Kept out of the first load: it bundles the WPDS color generator, and it renders only once preferences arrive.
const loadThemeProvider = () =>
	import(
		/* webpackChunkName: "async-load-calypso-lib-color-scheme-theme-provider" */ './theme-provider'
	).then( ( module ) => ( { default: module.ColorSchemeThemeProvider } ) );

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

	const setColorScheme = useCallback< ColorSchemeContextType[ 'setColorScheme' ] >(
		() => undefined,
		[]
	);

	return (
		<ColorSchemeContextProvider
			colorScheme={ colorScheme }
			enabled={ enabled }
			isReady={ isReady }
			restoreOnUnmount
			setColorScheme={ setColorScheme }
			waitForReady={ false }
		>
			{ enabled && isReady && (
				<AsyncLoad
					require={ loadThemeProvider }
					placeholder={ null }
					loadFailureFallback={ null }
					enabled
				/>
			) }
			{ children }
		</ColorSchemeContextProvider>
	);
}
