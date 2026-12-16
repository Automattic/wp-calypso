import './style.scss';
import { browserLocation } from '@automattic/calypso-url';
import {
	Button,
	Dropdown,
	ExternalLink,
	Modal,
	Notice,
	Spinner,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { Icon, info, plus } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useId, useRef, useState } from 'react';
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
import { createSiteWithTheme, getCreateSiteWithThemeErrorMessage } from './create-site-with-theme';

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
 * @param {string}   [props.newSiteTheme]  A theme's stylesheet to offer when creating a new site.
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

	const [ creationStage, setCreationStage ] = useState( null );
	const isCreating = creationStage !== null;
	const [ createError, setCreateError ] = useState( null );
	// Bumped when a creation starts or the modal closes: a creation answers only while it's current,
	// so one they walked away from can't send them anywhere.
	const creationRef = useRef( 0 );
	useEffect( () => {
		// A creation belongs to the open picker, theme and page it started on: closed, on another
		// theme's sheet, or gone from the page (Back, another route), a late answer can't pull them
		// away.
		setCreationStage( null );
		setCreateError( null );
		return () => {
			// A counter, not a DOM node: bumping its latest value is the point.
			// eslint-disable-next-line react-hooks/exhaustive-deps
			creationRef.current++;
		};
	}, [ isOpen, newSiteTheme, currentRoute ] );

	const onSiteSelect = ( siteId ) => {
		if ( isCreating ) {
			return true;
		}
		const state = store.getState();

		const siteSlug = getSiteSlug( state, siteId );
		const siteTitle = getSiteTitle( state, siteId );

		const pathWithSite = addSiteFragment( currentRoute, siteSlug );
		navigateOnClose && navigate( pathWithSite );
		onClose( { siteSlug, siteTitle } );
	};

	const onRequestClose = () => {
		if ( isCreating ) {
			creationRef.current++;
			setCreationStage( null );
			onTrack( 'calypso_theme_site_selector_new_site_abandoned', { theme: newSiteTheme } );
		}
		onClose();
	};

	const onCreateSite = async () => {
		const creation = ++creationRef.current;
		setCreationStage( 'creating' );
		setCreateError( null );
		onTrack( 'calypso_theme_site_selector_new_site_click', { theme: newSiteTheme } );
		try {
			const { siteId, siteSlug } = await createSiteWithTheme( newSiteTheme, {
				styleVariation: newSiteStyleVariation,
				onApplyingTheme: () => {
					if ( creation === creationRef.current ) {
						setCreationStage( 'theme' );
					}
				},
			} );
			if ( creation !== creationRef.current ) {
				return;
			}
			setCreationStage( 'opening' );
			onTrack( 'calypso_theme_site_selector_new_site_ready', {
				theme: newSiteTheme,
				blog_id: siteId,
			} );
			// A full load, so Calypso fetches the user's sites with the new one in them.
			browserLocation.assign( `/site-editor/${ siteSlug }` );
		} catch ( error ) {
			if ( creation !== creationRef.current ) {
				return;
			}
			onTrack( 'calypso_theme_site_selector_new_site_failed', {
				theme: newSiteTheme,
				code: error?.error ?? error?.code ?? null,
			} );
			setCreateError(
				getCreateSiteWithThemeErrorMessage( error ) ??
					translate( "We couldn't create your site. Please try again." )
			);
			setCreationStage( null );
		}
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

	const getNewSiteDescription = () => {
		switch ( creationStage ) {
			case 'theme':
				return newSiteThemeName
					? translate( 'Applying %(themeName)s…', { args: { themeName: newSiteThemeName } } )
					: translate( 'Applying your theme…' );
			case 'opening':
				return translate( 'Opening the editor…' );
			case 'creating':
				return translate( 'We’ll open the editor when it’s ready.' );
			default:
				return newSiteThemeName
					? translate( 'Try %(themeName)s without changing your existing sites.', {
							args: { themeName: newSiteThemeName },
						} )
					: translate( 'Try this theme without changing your existing sites.' );
		}
	};

	return (
		<Modal
			overlayClassName="theme-site-selector-modal"
			onRequestClose={ onRequestClose }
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
					inert={ isCreating }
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
							aria-labelledby={ labelId }
							aria-describedby={ descriptionId }
							disabled={ isCreating }
							accessibleWhenDisabled
							onClick={ onCreateSite }
						>
							<span className="theme-site-selector-modal__icon" aria-hidden="true">
								{ isCreating ? <Spinner /> : <Icon icon={ plus } /> }
							</span>
							<span className="theme-site-selector-modal__label" role="status" aria-atomic="true">
								<span id={ labelId }>
									{ isCreating
										? translate( 'Creating your site' )
										: translate( 'Create a new site' ) }
								</span>
								<span id={ descriptionId } className="theme-site-selector-modal__description">
									{ getNewSiteDescription() }
								</span>
							</span>
						</Button>
						{ createError && (
							<Notice status="error" isDismissible={ false }>
								{ createError }
							</Notice>
						) }
					</VStack>
				) }
			</VStack>
		</Modal>
	);
}
