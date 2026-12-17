import './style.scss';
import {
	Button,
	Dropdown,
	ExternalLink,
	Modal,
	Spinner,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { Icon, info, plus } from '@wordpress/icons';
import { addQueryArgs } from '@wordpress/url';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useId, useState } from 'react';
import SiteSelector from 'calypso/components/site-selector';
import {
	getUserVisibleSiteCountForPlatform,
	MANAGE_HIDDEN_SITES_URL,
} from 'calypso/components/site-selector/utils';
import { navigate } from 'calypso/lib/navigate';
import { addSiteFragment } from 'calypso/lib/route';
import { useSelector, useStore } from 'calypso/state';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import getCurrentRoute from 'calypso/state/selectors/get-current-route';
import getSitesItems from 'calypso/state/selectors/get-sites-items';
import getVisibleSites from 'calypso/state/selectors/get-visible-sites';
import { requestSites } from 'calypso/state/sites/actions';
import {
	getSiteSlug,
	getSiteTitle,
	hasAllSitesList,
	isRequestingSites,
} from 'calypso/state/sites/selectors';

function HiddenSitesHelp( { descriptionId } ) {
	const translate = useTranslate();
	const label = translate( 'About hidden sites' );
	const description = translate( 'Hidden sites only appear in search results.' );

	return (
		<>
			<span id={ descriptionId } hidden>
				{ description }
			</span>
			<Dropdown
				className="theme-site-selector-modal__search-help"
				contentClassName="theme-site-selector-modal__search-popover"
				focusOnMount
				popoverProps={ {
					inline: true,
					placement: 'bottom-end',
					offset: 6,
					role: 'dialog',
					'aria-label': label,
					'aria-describedby': descriptionId,
				} }
				renderToggle={ ( { isOpen, onToggle } ) => (
					<Button
						__next40pxDefaultSize
						size="compact"
						icon={ info }
						iconSize={ 20 }
						label={ label }
						aria-expanded={ isOpen }
						aria-haspopup="dialog"
						onClick={ onToggle }
					/>
				) }
				renderContent={ () => (
					<VStack spacing={ 2 } alignment="flex-start">
						<span>{ description }</span>
						<ExternalLink href={ MANAGE_HIDDEN_SITES_URL }>
							{ translate( 'Manage hidden sites' ) }
						</ExternalLink>
					</VStack>
				) }
			/>
		</>
	);
}

function SitesPlaceholder() {
	const translate = useTranslate();
	const store = useStore();
	const isRequesting = useSelector( isRequestingSites );
	const [ hasStarted, setHasStarted ] = useState( false );

	useEffect( () => {
		// The layout usually starts this request before the picker opens.
		if ( ! isRequestingSites( store.getState() ) && ! hasAllSitesList( store.getState() ) ) {
			store.dispatch( requestSites() );
		}
		setHasStarted( true );
	}, [ store ] );

	return (
		<div className="theme-site-selector-modal__list-status" role="status">
			{ ! hasStarted || isRequesting ? (
				<>
					<Spinner />
					{ translate( 'Loading sites…' ) }
				</>
			) : (
				<>
					{ translate( 'We couldn’t load your sites.' ) }
					<Button
						__next40pxDefaultSize
						variant="link"
						onClick={ () => store.dispatch( requestSites() ) }
					>
						{ translate( 'Try again' ) }
					</Button>
				</>
			) }
		</div>
	);
}

/**
 * Lists the user's sites to pick one for a theme.
 * @param {Object}   props
 * @param {boolean}  props.isOpen          Whether it's open.
 * @param {boolean}  props.navigateOnClose Whether picking a site navigates to the current route on it.
 * @param {Function} props.onClose         Called on close, with the site picked, if any.
 * @param {string}   [props.newSiteTheme]  The slug of a theme to offer a new site with.
 * @param {string}   [props.newSiteThemeName]       The name of the chosen theme.
 * @param {string}   [props.newSiteStyleVariation] The slug of the style variation the new site gets.
 * @param {Function} [props.onTrack]       Records a Tracks event about the new site: (name, props).
 */
export default function ThemeSiteSelectorModal( {
	isOpen,
	navigateOnClose = true,
	onClose,
	newSiteTheme,
	newSiteThemeName,
	newSiteStyleVariation,
	onTrack = () => {},
} ) {
	const store = useStore();
	const translate = useTranslate();
	const labelId = useId();
	const descriptionId = useId();
	const searchDescriptionId = useId();

	const currentRoute = useSelector( getCurrentRoute );
	const hasSiteList = useSelector( hasAllSitesList );
	const user = useSelector( getCurrentUser );
	const sites = useSelector( getSitesItems );
	const visibleSites = useSelector( getVisibleSites );
	// Reserve the list's space from the account counts while the full list is loading.
	const visibleSiteCount = hasSiteList
		? visibleSites.length
		: getUserVisibleSiteCountForPlatform( user );

	const onSiteSelect = ( siteId ) => {
		const state = store.getState();

		const siteSlug = getSiteSlug( state, siteId );
		const siteTitle = getSiteTitle( state, siteId );

		const pathWithSite = addSiteFragment( currentRoute, siteSlug );
		navigateOnClose && navigate( pathWithSite );
		onClose( { siteSlug, siteTitle } );
	};

	const onCreateSite = () => {
		onTrack( 'calypso_theme_site_selector_new_site_click', { theme: newSiteTheme } );
	};

	if ( ! isOpen ) {
		return null;
	}

	// Domain-only sites are excluded from search, even when hidden.
	const hasHiddenSites =
		hasSiteList &&
		Object.values( sites ).some(
			( site ) => site.visible === false && ! site.options?.is_domain_only
		);

	const newSiteDescription = newSiteThemeName
		? translate( 'Try %(themeName)s without changing your existing sites.', {
				args: { themeName: newSiteThemeName },
			} )
		: translate( 'Try this theme without changing your existing sites.' );

	return (
		<Modal
			overlayClassName="theme-site-selector-modal"
			onRequestClose={ onClose }
			size="medium"
			title={ translate( 'Select a site', {
				comment: 'Title for a modal dialog that lists all the user sites',
			} ) }
		>
			<VStack className="theme-site-selector-modal__content" spacing={ 0 }>
				<VStack
					className="theme-site-selector-modal__existing-sites"
					style={ { '--visible-site-count': visibleSiteCount } }
					spacing={ 0 }
				>
					<SiteSelector
						showListBottomAdornment={ false }
						searchDescribedBy={ hasHiddenSites ? searchDescriptionId : undefined }
						searchControl={
							hasHiddenSites && <HiddenSitesHelp descriptionId={ searchDescriptionId } />
						}
						sitesPlaceholder={ <SitesPlaceholder /> }
						onSiteSelect={ onSiteSelect }
						className="theme-site-selector-modal__selector"
						searchPlaceholder={
							newSiteTheme ? translate( 'Search by name or domain…' ) : undefined
						}
						// eslint-disable-next-line jsx-a11y/no-autofocus
						autoFocus
					/>
				</VStack>
				{ newSiteTheme && (
					<VStack className="theme-site-selector-modal__footer" spacing={ 2 }>
						<Button
							__next40pxDefaultSize
							className="theme-site-selector-modal__new-site-button"
							href={ addQueryArgs( '/setup/try-theme', {
								theme: newSiteTheme,
								...( newSiteStyleVariation && { style_variation: newSiteStyleVariation } ),
							} ) }
							aria-labelledby={ labelId }
							aria-describedby={ descriptionId }
							onClick={ onCreateSite }
						>
							<span className="theme-site-selector-modal__icon" aria-hidden="true">
								<Icon icon={ plus } />
							</span>
							<span className="theme-site-selector-modal__label">
								<span id={ labelId }>{ translate( 'Create a new site' ) }</span>
								<span id={ descriptionId } className="theme-site-selector-modal__description">
									{ newSiteDescription }
								</span>
							</span>
						</Button>
					</VStack>
				) }
			</VStack>
		</Modal>
	);
}
