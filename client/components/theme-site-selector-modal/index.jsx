import './style.scss';
import { browserLocation } from '@automattic/calypso-url';
import {
	Button,
	Card,
	CardBody,
	Modal,
	Notice,
	Spinner,
	__experimentalHeading as Heading,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { Icon, plus, tip } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import photon from 'photon';
import { useEffect, useRef, useState } from 'react';
import SiteSelector from 'calypso/components/site-selector';
import { navigate } from 'calypso/lib/navigate';
import { addSiteFragment } from 'calypso/lib/route';
import { useSelector, useStore } from 'calypso/state';
import getCurrentRoute from 'calypso/state/selectors/get-current-route';
import getSitesItems from 'calypso/state/selectors/get-sites-items';
import getVisibleSites from 'calypso/state/selectors/get-visible-sites';
import { getSiteSlug, getSiteTitle } from 'calypso/state/sites/selectors';
import { createSiteWithTheme, getCreateSiteWithThemeErrorMessage } from './create-site-with-theme';

/**
 * Lists the user's sites to pick one for a theme.
 * @param {Object}   props
 * @param {boolean}  props.isOpen          Whether it's open.
 * @param {boolean}  props.navigateOnClose Whether picking a site navigates to the current route on it.
 * @param {Function} props.onClose         Called on close, with the site picked, if any.
 * @param {string}   [props.newSiteTheme]  A theme's stylesheet: offers a new site with it, first.
 * @param {string}   [props.newSiteThemeName]       The theme's name, shown while the new site is made.
 * @param {string}   [props.newSiteThemeScreenshot] The theme's screenshot, shown while the new site is made.
 * @param {string}   [props.newSiteStyleVariation] The slug of the style variation the new site gets.
 * @param {Function} [props.onTrack]       Records a Tracks event about the new site: (name, props).
 */
export default function ThemeSiteSelectorModal( {
	isOpen,
	navigateOnClose = true,
	onClose,
	newSiteTheme,
	newSiteThemeName,
	newSiteThemeScreenshot,
	newSiteStyleVariation,
	onTrack = () => {},
} ) {
	const store = useStore();
	const translate = useTranslate();

	const currentRoute = useSelector( getCurrentRoute );
	const sites = useSelector( ( state ) => getSitesItems( state ) );
	const visibleSites = useSelector( ( state ) => getVisibleSites( state ) );
	const hasNonVisibleSites = Object.keys( sites ).length !== visibleSites.length;

	const [ isCreating, setIsCreating ] = useState( false );
	const [ createError, setCreateError ] = useState( null );
	// Bumped when a creation starts or the modal closes: a creation answers only while it's current,
	// so one they walked away from can't send them anywhere.
	const creationRef = useRef( 0 );
	useEffect( () => {
		// A creation belongs to the open picker, theme and page it started on: closed, on another
		// theme's sheet, or gone from the page (Back, another route), a late answer can't pull them
		// away.
		setIsCreating( false );
		setCreateError( null );
		return () => {
			// A counter, not a DOM node: bumping its latest value is the point.
			// eslint-disable-next-line react-hooks/exhaustive-deps
			creationRef.current++;
		};
	}, [ isOpen, newSiteTheme, currentRoute ] );

	const onSiteSelect = ( siteId ) => {
		// A new site is on its way, and opening it is where they're headed.
		if ( isCreating ) {
			return;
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
			setIsCreating( false );
			onTrack( 'calypso_theme_site_selector_new_site_abandoned', { theme: newSiteTheme } );
		}
		onClose();
	};

	const onCreateSite = async () => {
		const creation = ++creationRef.current;
		setIsCreating( true );
		setCreateError( null );
		onTrack( 'calypso_theme_site_selector_new_site_click', { theme: newSiteTheme } );
		try {
			const { siteId, siteSlug } = await createSiteWithTheme( newSiteTheme, {
				styleVariation: newSiteStyleVariation,
			} );
			if ( creation !== creationRef.current ) {
				return;
			}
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
			setIsCreating( false );
		}
	};

	if ( ! isOpen ) {
		return null;
	}

	return (
		<Modal
			overlayClassName="theme-site-selector-modal"
			className={ isCreating ? 'is-creating' : undefined }
			onRequestClose={ onRequestClose }
			size={ isCreating ? 'large' : 'medium' }
			title={
				isCreating
					? undefined
					: translate( 'Select a site', {
							comment: 'Title for a modal dialog that lists all the user sites',
						} )
			}
			contentLabel={ isCreating ? translate( 'Creating your site' ) : undefined }
		>
			<div className="theme-site-selector-modal__content">
				{ isCreating ? (
					<div className="theme-site-selector-modal__creating">
						{ newSiteThemeScreenshot && (
							<figure className="theme-site-selector-modal__creating-theme">
								<img src={ photon( newSiteThemeScreenshot, { width: 480 } ) } alt="" />
								{ newSiteThemeName && <figcaption>{ newSiteThemeName }</figcaption> }
							</figure>
						) }
						<VStack spacing={ 4 } role="status">
							<HStack spacing={ 3 } justify="flex-start">
								<Spinner />
								<Heading level={ 1 } size={ 20 } weight={ 600 }>
									{ translate( 'Creating your site' ) }
								</Heading>
							</HStack>
							<p className="theme-site-selector-modal__creating-message">
								{ newSiteThemeName
									? translate(
											"Setting up your site with the %(themeName)s theme. You'll be taken to the editor automatically.",
											{ args: { themeName: newSiteThemeName } }
										)
									: translate(
											"Setting up your site with this theme. You'll be taken to the editor automatically."
										) }
							</p>
							<HStack
								className="theme-site-selector-modal__creating-tip"
								spacing={ 2 }
								justify="flex-start"
								alignment="top"
							>
								<Icon icon={ tip } size={ 20 } />
								<p>
									{ translate(
										'{{strong}}Tip:{{/strong}} You can customize colors and fonts globally in Appearance → Editor.',
										{ components: { strong: <strong /> } }
									) }
								</p>
							</HStack>
						</VStack>
					</div>
				) : (
					<VStack spacing={ 6 }>
						{ createError && (
							<Notice status="error" isDismissible={ false }>
								{ createError }
							</Notice>
						) }
						{ newSiteTheme && (
							<Card className="theme-site-selector-modal__new-site">
								<CardBody>
									<VStack spacing={ 4 }>
										<Heading level={ 2 } size={ 15 } weight={ 500 }>
											{ translate( 'Want a new site with this theme?' ) }
										</Heading>
										<Button
											__next40pxDefaultSize
											className="theme-site-selector-modal__new-site-button"
											variant="primary"
											icon={ plus }
											onClick={ onCreateSite }
										>
											{ translate( 'Create new site' ) }
										</Button>
									</VStack>
								</CardBody>
							</Card>
						) }
						<VStack spacing={ 2 }>
							{ newSiteTheme && (
								<Heading level={ 2 } size={ 15 } weight={ 500 }>
									{ translate( 'Or apply to an existing site' ) }
								</Heading>
							) }
							<SiteSelector
								onSiteSelect={ onSiteSelect }
								className="theme-site-selector-modal__selector"
								// eslint-disable-next-line jsx-a11y/no-autofocus
								autoFocus
							/>
							{ hasNonVisibleSites && (
								<p className="theme-site-selector-modal__hidden-sites">
									{ translate( 'Some unsupported sites are hidden.' ) }
								</p>
							) }
						</VStack>
					</VStack>
				) }
			</div>
		</Modal>
	);
}
