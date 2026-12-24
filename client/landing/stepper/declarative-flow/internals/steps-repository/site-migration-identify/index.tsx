import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { useQueryClient } from '@tanstack/react-query';
import { VisuallyHidden } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { Notice } from '@wordpress/ui';
import { useTranslate } from 'i18n-calypso';
import { type FC, useEffect, useState, useCallback, useRef } from 'react';
import CaptureInput from 'calypso/blocks/import/capture/capture-input';
import { getUrlValidationError } from 'calypso/blocks/import/capture/url-validation-message-helper';
import DocumentHead from 'calypso/components/data/document-head';
import {
	seedAnalyzeUrlQuery,
	useAnalyzeUrlQuery,
} from 'calypso/data/site-profiler/use-analyze-url-query';
import { useHostingProviderQuery } from 'calypso/data/site-profiler/use-hosting-provider-query';
import {
	MANUAL_PLATFORMS,
	type ManualPlatform,
} from 'calypso/landing/stepper/declarative-flow/migration/static-import';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { isSiteAddress } from 'calypso/landing/stepper/utils/site-address';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { urlToDomain } from 'calypso/lib/url';
import { withLocale } from '../../../helpers/with-locale';
import { MigrationStepLayout } from '../../components/brand-panel/migration';
import { useFlowState, type AnyFlowInitialize } from '../../state-manager/store';
import { createSitePreviewScreenshot } from '../components/site-preview/mshot';
import { getSourceProblem } from './get-source-problem';
import type { Step as StepType } from '../../types';
import type { UrlData } from 'calypso/blocks/import/types';

import 'calypso/components/account-template/style.scss';
import './style.scss';

// How long checking a site stays on screen at least, so a quick answer doesn't flash past.
const MINIMUM_CHECK_DURATION_MS = 1500;

// How long a check runs before the customer is offered a way back to the address.
const SLOW_CHECK_MS = 5000;

interface Props {
	onComplete: ( siteInfo: Omit< UrlData, 'meta' >, hostingProviderSlug?: string ) => void;
	onSkip: ( from?: string ) => void;
	hideImporterListLink: boolean;
	onCheckingChange: ( isChecking: boolean ) => void;
	manualPlatform?: ManualPlatform;
	siteURL: string;
	onSiteURLChange: ( url: string ) => void;
	destinationSiteUrls?: string[];
}

const Analyzer: FC< Props > = ( {
	onComplete,
	onSkip,
	onCheckingChange,
	hideImporterListLink,
	manualPlatform,
	siteURL,
	onSiteURLChange,
	destinationSiteUrls = [],
} ) => {
	const translate = useTranslate();
	const locale = useLocale();
	const { get, set } = useFlowState< AnyFlowInitialize >();
	const isDestinationUrl = ( sourceUrl: string ) => isSiteAddress( sourceUrl, destinationSiteUrls );
	const isDestinationSite = isDestinationUrl( siteURL );
	const queryClient = useQueryClient();
	const onCompleteRef = useRef( onComplete );
	onCompleteRef.current = onComplete;
	const {
		data: siteInfo,
		isError: hasError,
		isFetching,
		isFetched,
		refetch,
		error,
	} = useAnalyzeUrlQuery( siteURL, siteURL !== '' && ! isDestinationSite );

	const problem =
		siteURL && ! isDestinationSite && ! isFetching
			? getSourceProblem( siteInfo, error, manualPlatform )
			: undefined;
	// The migration doesn't reach a WordPress site the way we just did, so being blocked here doesn't
	// rule it out. The confirmation warns about it.
	const isStopped = !! problem && ! ( manualPlatform === 'wordpress' && problem === 'blocked' );

	// Fetch hosting provider after we get site info
	const domain = siteInfo && ! isStopped && ! isDestinationSite ? urlToDomain( siteInfo.url ) : '';
	const {
		data: hostingProviderData,
		isFetching: isFetchingHosting,
		isError: hasHostingError,
	} = useHostingProviderQuery( domain, !! domain, 5000 );

	// Each new address or retry keeps the check on screen for a moment before its outcome shows.
	const [ isHeld, setIsHeld ] = useState( false );
	useEffect( () => {
		setIsHeld( !! siteURL );
	}, [ siteURL ] );
	useEffect( () => {
		if ( siteURL && isFetching ) {
			setIsHeld( true );
		}
	}, [ siteURL, isFetching ] );
	useEffect( () => {
		if ( ! isHeld ) {
			return;
		}
		const timeout = setTimeout( () => setIsHeld( false ), MINIMUM_CHECK_DURATION_MS );
		return () => clearTimeout( timeout );
	}, [ isHeld ] );

	// Update loading state to include hosting check
	const isScanning =
		! isDestinationSite &&
		( isHeld || isFetching || isFetchingHosting || ( isFetched && ! hasError && ! isStopped ) );

	useEffect( () => {
		if (
			siteURL &&
			! isDestinationSite &&
			siteInfo &&
			! isHeld &&
			! isStopped &&
			! hasError &&
			! isFetching &&
			! isFetchingHosting &&
			( hostingProviderData || hasHostingError )
		) {
			// The next step looks the source up by the address the analyzer settled on.
			seedAnalyzeUrlQuery( queryClient, siteInfo );
			onCompleteRef.current( siteInfo, hostingProviderData?.hosting_provider?.slug );
		}
	}, [
		siteURL,
		isDestinationSite,
		siteInfo,
		isHeld,
		hostingProviderData,
		hasHostingError,
		hasError,
		isFetching,
		isFetchingHosting,
		isStopped,
		queryClient,
	] );

	useEffect( () => {
		onCheckingChange( isScanning );
	}, [ isScanning, onCheckingChange ] );

	let notice: { title?: string; description: string } | undefined;
	if ( isDestinationSite ) {
		notice = {
			description: __(
				'This is your destination site. Enter the address of the site you want to copy.'
			),
		};
	} else if ( isScanning || ! siteURL ) {
		notice = undefined;
	} else if ( problem === 'blocked' ) {
		notice = {
			title: translate( 'Your site is blocking us' ),
			description: translate(
				'Something on your site, like a firewall or a password, is stopping us from loading it. Try temporarily turning off any bot protections or extra security plugins, then try again.'
			),
		};
	} else if ( problem === 'parked' ) {
		notice = {
			title: translate( 'There’s no website at this address yet' ),
			description: translate( 'Check the address, or enter a different one.' ),
		};
	} else if ( problem ) {
		notice = {
			title: translate( 'We couldn’t reach your site' ),
			description: translate(
				'Check that the address is correct and that the site loads in your browser.'
			),
		};
	} else if ( hasError ) {
		notice = { description: translate( 'We couldn’t check your site. Try again.' ) };
	}

	return (
		<>
			<VisuallyHidden role="status">
				{ isScanning ? translate( 'Checking your site' ) : '' }
			</VisuallyHidden>
			<div className="import__capture-container">
				{ notice && (
					<Notice.Root
						intent="error"
						role="alert"
						className="site-migration-identify__analysis-error"
					>
						{ notice.title && <Notice.Title>{ notice.title }</Notice.Title> }
						<Notice.Description>{ notice.description }</Notice.Description>
					</Notice.Root>
				) }
				<CaptureInput
					onInputEnter={ ( url ) => {
						set( 'migrationSourceUrl', url );
						if ( url === siteURL && ! isDestinationSite ) {
							refetch();
						} else {
							onSiteURLChange( url );
						}
					} }
					initialUrl={ get( 'migrationSourceUrl' ) }
					onInputChange={ () => onSiteURLChange( '' ) }
					isBusy={ isScanning }
					skipInitialChecking
					onDontHaveSiteAddressClick={ ( url ) => {
						if ( url && isDestinationUrl( url ) ) {
							return onSiteURLChange( url );
						}
						// The platform list hands this address back in `from`, so save it as the entered one,
						// including an emptied field.
						set( 'migrationSourceUrl', url );
						if ( ! url ) {
							return onSkip();
						}
						onSkip( /^https?:\/\//i.test( url ) ? url : `https://${ url }` );
					} }
					placeholder={ translate( 'your-existing-site.com' ) }
					label={ translate( 'Site address' ) }
					dontHaveSiteAddressLabel={ translate( '<button>See other ways to move</button>' ) }
					hideImporterListLink={ hideImporterListLink && ! ( siteURL && ( hasError || problem ) ) }
					secondaryLink={
						! isScanning &&
						problem === 'parked' && (
							<a href={ withLocale( '/setup/onboarding', locale ) }>
								{ translate( 'Create a new WordPress.com site' ) }
							</a>
						)
					}
					nextLabelText={ translate( 'Check my site' ) }
				/>
			</div>
		</>
	);
};

const SiteMigrationIdentify: StepType< {
	accepts: { checkOnArrival?: boolean; destinationSiteUrls?: string[] };
	submits:
		| {
				action: 'continue' | 'skip_platform_identification';
				platform?: string;
				from?: string;
				host?: string;
				isWpcom?: boolean;
				staticSiteImportable?: boolean;
				/** Set when a link handed over a source someone else already looked up. */
				identifiedBy?: 'link';
		  }
		| undefined;
} > = function ( { navigation, flow, stepName, checkOnArrival = false, destinationSiteUrls } ) {
	const translate = useTranslate();
	const locale = useLocale();
	const isLargeViewport = useViewportMatch( 'large' );

	const handleSubmit = useCallback(
		async ( source: {
			platform: string;
			from: string;
			host?: string;
			isWpcom?: boolean;
			staticSiteImportable?: boolean;
			identifiedBy?: 'link';
		} ) => {
			// mShots can take a long time to generate a screenshot, so ask for the site check step's early.
			createSitePreviewScreenshot( source.from );
			navigation?.submit?.( { action: 'continue', ...source } );
		},
		[ navigation ]
	);

	const urlQueryParams = useQuery();

	const manualPlatform = MANUAL_PLATFORMS.find(
		( choice ) => choice === urlQueryParams.get( 'manualPlatform' )
	);
	const isManualWordPress = manualPlatform === 'wordpress';

	// A landing page that already looked the source up hands over what it found, so it goes straight on.
	const [ handedOver ] = useState( () => {
		const from = urlQueryParams.get( 'from' ) || '';
		const platform = urlQueryParams.get( 'platform' );
		const staticSiteImportable = urlQueryParams.get( 'staticSiteImportable' ) === 'true';
		if ( ! checkOnArrival || manualPlatform || ! platform || getUrlValidationError( from ) ) {
			return undefined;
		}
		// It doesn't say whether we can copy the site, so look it up.
		if ( platform !== 'wordpress' && ! staticSiteImportable ) {
			return undefined;
		}
		return {
			from,
			platform,
			host: urlQueryParams.get( 'host' ) || undefined,
			isWpcom: urlQueryParams.get( 'isWpcom' ) === 'true',
			staticSiteImportable,
			identifiedBy: 'link' as const,
		};
	} );
	const hasHandedOver = useRef( false );
	useEffect( () => {
		if ( handedOver && ! hasHandedOver.current ) {
			hasHandedOver.current = true;
			handleSubmit( handedOver );
		}
	}, [ handedOver, handleSubmit ] );

	const [ siteURL, setSiteURL ] = useState( () => {
		const from = urlQueryParams.get( 'from' ) || '';
		return checkOnArrival && ! manualPlatform && ! getUrlValidationError( from ) ? from : '';
	} );
	const [ isChecking, setIsChecking ] = useState( !! siteURL );

	useEffect( () => {
		const onPageShow = ( event: PageTransitionEvent ) => {
			if ( event.persisted ) {
				setSiteURL( '' );
			}
		};
		window.addEventListener( 'pageshow', onPageShow );
		return () => window.removeEventListener( 'pageshow', onPageShow );
	}, [] );

	// A check usually takes a second or two, so the way out of one only shows once it's slow.
	const [ isCheckSlow, setIsCheckSlow ] = useState( false );
	useEffect( () => {
		setIsCheckSlow( false );
		if ( ! isChecking ) {
			return;
		}
		const timer = setTimeout( () => setIsCheckSlow( true ), SLOW_CHECK_MS );
		return () => clearTimeout( timer );
	}, [ isChecking ] );
	const contentRef = useRef< HTMLDivElement >( null );
	const [ isReturningToAddress, setIsReturningToAddress ] = useState( false );
	const changeAddress =
		isChecking && isCheckSlow
			? () => {
					setSiteURL( '' );
					setIsReturningToAddress( true );
				}
			: undefined;

	// Change address unmounts itself, so focus would drop to the page. Once the field is
	// editable again, it takes the focus instead.
	useEffect( () => {
		if ( ! isReturningToAddress ) {
			return;
		}
		const input = contentRef.current?.querySelector< HTMLInputElement >( 'input[type="text"]' );
		if ( input && ! input.readOnly ) {
			input.focus();
			setIsReturningToAddress( false );
		}
	}, [ isReturningToAddress, siteURL, isChecking ] );
	const title = isManualWordPress
		? translate( "Let's find your WordPress site" )
		: translate( "Let's find your site" );
	let subTitle;
	if ( isManualWordPress ) {
		subTitle = translate( 'We’ll move everything, including its content, themes and plugins.' );
	} else if ( manualPlatform === 'static' ) {
		subTitle = translate( 'We can copy your pages, images, and design to WordPress.com.' );
	}
	if ( handedOver ) {
		return <Step.Loading />;
	}

	const stepContent = (
		<Analyzer
			destinationSiteUrls={ destinationSiteUrls }
			onComplete={ (
				{ platform, url, platform_data, static_site_importable },
				hostingProviderSlug
			) =>
				handleSubmit( {
					platform: isManualWordPress ? 'wordpress' : platform,
					from: url,
					host: hostingProviderSlug,
					...( platform_data?.is_wpcom ? { isWpcom: true } : {} ),
					...( ! manualPlatform && static_site_importable ? { staticSiteImportable: true } : {} ),
				} ).catch( () => setSiteURL( '' ) )
			}
			hideImporterListLink={ urlQueryParams.get( 'hide_importer_link' ) === 'true' }
			onSkip={ ( from ) =>
				navigation.submit?.( {
					action: 'skip_platform_identification',
					...( from ? { from } : {} ),
				} )
			}
			manualPlatform={ manualPlatform }
			siteURL={ siteURL }
			onSiteURLChange={ setSiteURL }
			onCheckingChange={ setIsChecking }
		/>
	);

	const topBar = (
		<Step.TopBar
			leftElement={
				manualPlatform && navigation.goBack ? (
					<Step.BackButton onClick={ navigation.goBack } />
				) : undefined
			}
			logoHref={ localizeUrl( 'https://wordpress.com/', locale ) }
			onLogoClick={ () =>
				recordTracksEvent( 'calypso_signup_logo_click', { flow, step: stepName } )
			}
		/>
	);

	return (
		<>
			<DocumentHead title={ title } />
			<MigrationStepLayout className="step-container-v2--site-migration-identify" topBar={ topBar }>
				<div className="account-template" ref={ contentRef }>
					<Step.Heading
						text={ title }
						subText={ subTitle }
						align={ isLargeViewport ? 'left' : undefined }
					/>
					{ stepContent }
					{ changeAddress && (
						<div className="account-template__secondary-actions">
							<Step.LinkButton onClick={ changeAddress }>
								{ translate( 'Change address' ) }
							</Step.LinkButton>
						</div>
					) }
				</div>
			</MigrationStepLayout>
		</>
	);
};

export default SiteMigrationIdentify;
