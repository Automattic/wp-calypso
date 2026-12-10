import { getLanguage } from '@automattic/i18n-utils';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { setSection } from 'calypso/state/ui/actions';
import { setLocale } from 'calypso/state/ui/language/actions';

const noop = () => {};

/**
 * Resolve a user-supplied locale to a supported language slug, so arbitrary
 * values never reach the store, the SSR caches or the translation file URLs.
 * @param {unknown} locale The locale from the URL
 * @returns {string|undefined} The supported language slug, or undefined
 */
function getSupportedLocaleSlug( locale ) {
	if ( typeof locale !== 'string' ) {
		return undefined;
	}
	return getLanguage( locale.toLowerCase() )?.langSlug;
}

export function makeLayoutMiddleware( LayoutComponent ) {
	return ( context, next ) => {
		const {
			i18n,
			store,
			queryClient,
			section,
			pathname,
			query,
			primary,
			secondary,
			renderHeaderSection,
			showGdprBanner,
			cachedMarkup,
		} = context;
		// Markup exists in the cache; no need to do extra work which won't be used.
		if ( cachedMarkup ) {
			return next();
		}

		// On server, only render LoggedOutLayout when logged-out.
		if ( ! ( context.isServerSide && isUserLoggedIn( context.store.getState() ) ) ) {
			context.layout = (
				<LayoutComponent
					i18n={ i18n }
					store={ store }
					queryClient={ queryClient }
					currentSection={ section }
					currentRoute={ pathname }
					currentQuery={ query }
					primary={ primary }
					secondary={ secondary }
					renderHeaderSection={ renderHeaderSection }
					redirectUri={ context.originalUrl }
					showGdprBanner={ showGdprBanner }
				/>
			);
		}
		next();
	};
}

export function setSectionMiddleware( section ) {
	return ( context, next = noop ) => {
		// save the section in context
		context.section = section;

		// save the section to Redux, too (poised to become legacy)
		context.store.dispatch( setSection( section ) );
		next();
	};
}

export function setLocaleMiddleware( param = 'lang' ) {
	return ( context, next ) => {
		const queryLocale = getSupportedLocaleSlug( context.query[ param ] );
		if ( queryLocale ) {
			context.lang = queryLocale;
			context.store.dispatch( setLocale( queryLocale ) );
		}

		const paramsLocale = getSupportedLocaleSlug( context.params[ param ] );
		if ( paramsLocale ) {
			context.lang = paramsLocale;
			context.store.dispatch( setLocale( paramsLocale ) );
		}
		next();
	};
}

/**
 * Composes multiple handlers into one.
 * @param {Object[]} handlers { ...( context, Function ) => void } - A list of route handlers to compose
 * @returns {Function} { ( context, Function ) => void } - A new route handler that executes the handlers in succession
 */
export function composeHandlers( ...handlers ) {
	return ( context, next ) => {
		const it = handlers.values();
		function handleNext() {
			const nextHandler = it.next().value;
			if ( ! nextHandler ) {
				next();
			} else {
				nextHandler( context, handleNext );
			}
		}
		handleNext();
	};
}
