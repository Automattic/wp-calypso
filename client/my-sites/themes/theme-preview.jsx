import { Button } from '@automattic/components';
import { localize } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { Component } from 'react';
import { connect } from 'react-redux';
import QueryCanonicalTheme from 'calypso/components/data/query-canonical-theme';
import WebPreview from 'calypso/components/web-preview';
import isSiteWPForTeams from 'calypso/state/selectors/is-site-wpforteams';
import { getSiteSlug, isJetpackSite } from 'calypso/state/sites/selectors';
import { hideThemePreview } from 'calypso/state/themes/actions';
import { recordTryThemeClick } from 'calypso/state/themes/actions/record-try-theme-click';
import {
	getThemeDemoUrl,
	getThemePreviewThemeOptions,
	themePreviewVisibility,
	isActivatingTheme,
} from 'calypso/state/themes/selectors';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import { useTryThisThemeExperiment } from './hooks/use-try-this-theme-experiment';
import { connectOptions } from './theme-options';

class ThemePreview extends Component {
	static displayName = 'ThemePreview';

	static propTypes = {
		// connected props
		belowToolbar: PropTypes.element,
		demoUrl: PropTypes.string,
		isActivating: PropTypes.bool,
		isJetpack: PropTypes.bool,
		themeId: PropTypes.string,
		themeOptions: PropTypes.object,
		// Whether the visitor gets "Try this theme", which the preview then offers at its top right.
		isTryThisThemeEnabled: PropTypes.bool,
	};

	// @TODO: Please update https://github.com/Automattic/wp-calypso/issues/58453 if you are refactoring away from UNSAFE_* lifecycle methods!
	UNSAFE_componentWillReceiveProps( nextProps ) {
		if ( this.props.isActivating && ! nextProps.isActivating ) {
			this.props.hideThemePreview();
		}
	}

	componentWillUnmount() {
		this.props.hideThemePreview();
	}

	getStyleVariationOption = () => {
		return this.props.themeOptions?.styleVariation;
	};

	appendStyleVariationOptionToUrl = ( url, key = 'slug' ) => {
		const styleVariationOption = this.getStyleVariationOption();
		if ( ! styleVariationOption ) {
			return url;
		}

		const [ base, query ] = url.split( '?' );
		const params = new URLSearchParams( query );
		params.set( 'style_variation', styleVariationOption[ key ] );

		return `${ base }?${ params.toString() }`;
	};

	/**
	 * "Try this theme" (or "Try in a new site" for a user with sites), for a visitor who gets it and a
	 * theme that can be tried: from the demo, the way to a site of their own on the theme. Not from a
	 * Jetpack site's showcase, which doesn't offer it.
	 */
	renderTryButton() {
		const { isJetpack, isTryThisThemeEnabled, options, siteId, themeId, themeOptions } = this.props;
		if ( ! isTryThisThemeEnabled || isJetpack ) {
			return null;
		}
		const option = [ options?.tryTheme, options?.tryThemeNewSite ].find(
			( candidate ) => candidate && ! candidate.hideForTheme?.( themeId, siteId )
		);
		if ( ! option ) {
			return null;
		}
		return (
			<Button
				primary
				className="theme-preview__try-button"
				href={ option.getUrl( themeId, {
					// The preview options outlive a preview: only this theme's variation counts.
					styleVariationSlug:
						themeOptions?.themeId === themeId ? themeOptions.styleVariation?.slug : undefined,
				} ) }
				onClick={ () => this.props.recordTryThemeClick( themeId, siteId, 'preview' ) }
			>
				{ option.label }
			</Button>
		);
	}

	render() {
		const { themeId, siteId, demoUrl, children, isWPForTeamsSite, themeOptions, locale } =
			this.props;

		if ( ! themeId || isWPForTeamsSite ) {
			return null;
		}

		let previewUrl = demoUrl + '?demo=true&iframe=true&theme_preview=true';
		if ( locale && locale.length > 0 && locale !== 'en' ) {
			previewUrl += '&language=' + locale;
		}

		return (
			<div>
				<QueryCanonicalTheme siteId={ siteId } themeId={ themeId } />
				{ children }
				{ demoUrl && (
					<WebPreview
						themeId={ themeId }
						showPreview
						showExternal={ false }
						showEditHeaderLink
						showSEO={ false }
						onClose={ this.props.hideThemePreview }
						previewUrl={ this.appendStyleVariationOptionToUrl( previewUrl, 'title' ) }
						externalUrl={ demoUrl }
						belowToolbar={ this.props.belowToolbar }
						themeOptions={ themeOptions }
					>
						{ this.renderTryButton() }
					</WebPreview>
				) }
			</div>
		);
	}
}

// make all actions available to preview.
const ConnectedThemePreview = connectOptions( ThemePreview );

function ThemePreviewWithTryThisTheme( props ) {
	const { isTreatment } = useTryThisThemeExperiment();
	return <ConnectedThemePreview { ...props } isTryThisThemeEnabled={ isTreatment } />;
}

export default connect(
	( state ) => {
		const themeId = themePreviewVisibility( state );
		if ( ! themeId ) {
			return { themeId };
		}

		const siteId = getSelectedSiteId( state );
		const siteSlug = getSiteSlug( state, siteId );
		const isJetpack = isJetpackSite( state, siteId );
		const themeOptions = getThemePreviewThemeOptions( state );
		return {
			themeId,
			siteId,
			siteSlug,
			isJetpack,
			themeOptions,
			isActivating: isActivatingTheme( state, siteId ),
			demoUrl: getThemeDemoUrl( state, themeId, siteId ),
			isWPForTeamsSite: isSiteWPForTeams( state, siteId ),
			options: [
				'activate',
				'preview',
				'purchase',
				'upgradePlan',
				'tryandcustomize',
				'customize',
				'separator',
				'info',
				'signup',
				'tryTheme',
				'tryThemeNewSite',
				'support',
				'help',
			],
		};
	},
	{ hideThemePreview, recordTryThemeClick }
)( localize( ThemePreviewWithTryThisTheme ) );
