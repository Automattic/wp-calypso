import { getUrlParts } from '@automattic/calypso-url';
import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { useQueryClient } from '@tanstack/react-query';
import { Notice, VisuallyHidden } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { type FC, useEffect, useState, useCallback, useRef } from 'react';
import CaptureInput from 'calypso/blocks/import/capture/capture-input';
import { getUrlValidationError } from 'calypso/blocks/import/capture/url-validation-message-helper';
import { convertPlatformName } from 'calypso/blocks/import/util';
import DocumentHead from 'calypso/components/data/document-head';
import {
	seedAnalyzeUrlQuery,
	useAnalyzeUrlQuery,
} from 'calypso/data/site-profiler/use-analyze-url-query';
import { useHostingProviderQuery } from 'calypso/data/site-profiler/use-hosting-provider-query';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { isSiteAddress } from 'calypso/landing/stepper/utils/site-address';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { urlToDomain } from 'calypso/lib/url';
import { BrandPanel } from '../../components/brand-panel';
import { useFlowState, type AnyFlowInitialize } from '../../state-manager/store';
import { createSitePreviewScreenshot } from '../components/site-preview/mshot';
import { isSourceUnreachable } from './is-source-unreachable';
import warningIcon from './warning.svg';
import type { Step as StepType } from '../../types';
import type { UrlData } from 'calypso/blocks/import/types';

import 'calypso/components/account-template/style.scss';
import './style.scss';

type ConnectionIssue = 'unreachable';

// How long checking a site stays on screen at least, so a quick answer doesn't flash past.
const MINIMUM_CHECK_DURATION_MS = 1500;

// How long a check runs before the customer is offered a way back to the address.
const SLOW_CHECK_MS = 5000;

interface Props {
	onComplete: ( siteInfo: Omit< UrlData, 'meta' >, hostingProviderSlug?: string ) => void;
	onSkip: ( from?: string ) => void;
	hideImporterListLink: boolean;
	onVisibilityChange: ( isVisible: boolean, issue?: ConnectionIssue ) => void;
	isManualWordPress: boolean;
	siteURL: string;
	onSiteURLChange: ( url: string ) => void;
	destinationSiteUrls?: string[];
	renderV2?: boolean;
}

export const Analyzer: FC< Props > = ( {
	onComplete,
	onSkip,
	onVisibilityChange,
	hideImporterListLink = false,
	isManualWordPress,
	siteURL,
	onSiteURLChange,
	destinationSiteUrls = [],
	renderV2 = false,
} ) => {
	const translate = useTranslate();
	const { get, set } = useFlowState< AnyFlowInitialize >();
	const enteredURL = /^https?:\/\//i.test( siteURL ) ? siteURL : `https://${ siteURL }`;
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

	let connectionIssue: ConnectionIssue | undefined;
	if ( ! isManualWordPress && ! isDestinationSite && siteURL && ! isFetching ) {
		if ( isSourceUnreachable( siteInfo, error ) ) {
			connectionIssue = 'unreachable';
		}
	}

	// Fetch hosting provider after we get site info
	const domain =
		siteInfo && ! connectionIssue && ! isDestinationSite ? urlToDomain( siteInfo.url ) : '';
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
	const shownIssue = isHeld ? undefined : connectionIssue;

	// Update loading state to include hosting check
	const isScanning =
		! isDestinationSite &&
		! shownIssue &&
		( isHeld || isFetching || isFetchingHosting || ( isFetched && ! hasError ) );
	const isFormHidden = !! shownIssue;

	useEffect( () => {
		if (
			siteURL &&
			! isDestinationSite &&
			( siteInfo || ( isManualWordPress && hasError ) ) &&
			! isHeld &&
			! connectionIssue &&
			( ! hasError || isManualWordPress ) &&
			! isFetching &&
			! isFetchingHosting &&
			( hostingProviderData || hasHostingError || ( isManualWordPress && hasError ) )
		) {
			// The next step looks the source up by the address the analyzer settled on.
			if ( siteInfo ) {
				seedAnalyzeUrlQuery( queryClient, siteInfo );
			}
			onCompleteRef.current(
				siteInfo ?? { url: enteredURL, platform: 'wordpress' },
				hostingProviderData?.hosting_provider?.slug
			);
		}
	}, [
		siteURL,
		isDestinationSite,
		siteInfo,
		isManualWordPress,
		enteredURL,
		isHeld,
		hostingProviderData,
		hasHostingError,
		hasError,
		isFetching,
		isFetchingHosting,
		connectionIssue,
		queryClient,
	] );

	useEffect( () => {
		onVisibilityChange?.( ! isScanning, shownIssue );
	}, [ isScanning, shownIssue, onVisibilityChange ] );

	const sourceURL = ! hasError && siteInfo ? siteInfo.url : enteredURL;
	const { hostname } = getUrlParts( sourceURL );
	const platformName =
		siteInfo?.platform && siteInfo.platform !== 'unknown'
			? convertPlatformName( siteInfo.platform )
			: undefined;

	let platformListLabel = translate( 'Or <button>pick your current platform from a list</button>' );
	if ( isManualWordPress ) {
		platformListLabel = translate( 'Or <button>select another platform from the list</button>' );
	} else if ( renderV2 ) {
		platformListLabel = translate( '<button>See other ways to move</button>' );
	}

	return (
		<>
			<VisuallyHidden role="status">
				{ isScanning ? translate( 'Checking your site' ) : '' }
			</VisuallyHidden>
			{ isFormHidden && (
				<div className="site-migration-identify__checking">
					<div className="site-migration-identify__summary">
						<span>{ hostname }</span>
						<Step.LinkButton href={ sourceURL } target="_blank" rel="noopener noreferrer">
							{ platformName
								? translate( '%(platform)s site ↗', { args: { platform: platformName } } )
								: translate( 'View site ↗' ) }
						</Step.LinkButton>
					</div>
					<div className="site-migration-identify__status site-migration-identify__connection-issue">
						<Notice status="warning" isDismissible={ false }>
							<img src={ warningIcon } alt="" width={ 24 } height={ 24 } />
							<span>{ translate( 'Couldn’t connect' ) }</span>
						</Notice>
						<p>
							{ translate(
								'Check the address and try again. If your site is down, our team can take a look and help you move it once it’s back.'
							) }
						</p>
						<div className="site-migration-identify__actions">
							<Step.PrimaryButton onClick={ () => refetch() }>
								{ translate( 'Try again' ) }
							</Step.PrimaryButton>
						</div>
						<Step.LinkButton onClick={ () => onSkip( sourceURL ) }>
							{ translate( 'pick your current platform from a list' ) }
						</Step.LinkButton>
					</div>
				</div>
			) }
			<div className="import__capture-container" hidden={ isFormHidden }>
				{ isDestinationSite && (
					<Notice
						status="error"
						isDismissible={ false }
						className="site-migration-identify__analysis-error"
					>
						<span role="alert">
							{ __(
								'This is your destination site. Enter the address of the site you want to copy.'
							) }
						</span>
					</Notice>
				) }
				{ siteURL && hasError && ! isDestinationSite && ! isScanning && ! shownIssue && (
					<Notice
						status="error"
						isDismissible={ false }
						className="site-migration-identify__analysis-error"
					>
						<span role="alert">{ translate( 'We couldn’t check your site. Try again.' ) }</span>
					</Notice>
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
					dontHaveSiteAddressLabel={ platformListLabel }
					hideImporterListLink={ hideImporterListLink && ! ( siteURL && hasError ) }
					nextLabelText={ renderV2 ? translate( 'Check my site' ) : translate( 'Continue' ) }
				/>
			</div>
		</>
	);
};

export type SiteMigrationIdentifyAction = 'continue' | 'skip_platform_identification';

const SiteMigrationIdentify: StepType< {
	accepts: { checkOnArrival?: boolean; destinationSiteUrls?: string[]; renderV2?: boolean };
	submits:
		| {
				action: SiteMigrationIdentifyAction;
				platform?: string;
				from?: string;
				host?: string;
				isWpcom?: boolean;
				staticSiteImportable?: boolean;
				/** Set when a link handed over a source someone else already looked up. */
				identifiedBy?: 'link';
		  }
		| undefined;
} > = function ( {
	navigation,
	flow,
	stepName,
	checkOnArrival = false,
	destinationSiteUrls,
	renderV2 = false,
} ) {
	const translate = useTranslate();
	const locale = useLocale();
	const isLargeViewport = useViewportMatch( 'large' );
	const isTwoColumn = renderV2 && isLargeViewport;

	const handleSubmit = useCallback(
		async (
			action: SiteMigrationIdentifyAction,
			data?: {
				platform: string;
				from: string;
				host?: string;
				isWpcom?: boolean;
				staticSiteImportable?: boolean;
				identifiedBy?: 'link';
			}
		) => {
			// If we have a URL of the source, we send requests to the mShots API to create screenshots
			// early in the flow to avoid long loading times in the site check step.
			// Because mShots API can often take a long time to generate screenshots.
			if ( data?.from ) {
				createSitePreviewScreenshot( data.from );
			}

			navigation?.submit?.( { action, ...data } );
		},
		[ navigation ]
	);

	const urlQueryParams = useQuery();

	const isManualWordPress = urlQueryParams.get( 'manualPlatform' ) === 'wordpress';

	// A landing page that already looked the source up hands over what it found, so it goes straight on.
	const [ handedOver ] = useState( () => {
		const from = urlQueryParams.get( 'from' ) || '';
		const platform = urlQueryParams.get( 'platform' );
		if ( ! checkOnArrival || isManualWordPress || ! platform || getUrlValidationError( from ) ) {
			return undefined;
		}
		return {
			from,
			platform,
			host: urlQueryParams.get( 'host' ) || undefined,
			isWpcom: urlQueryParams.get( 'isWpcom' ) === 'true',
			staticSiteImportable: urlQueryParams.get( 'staticSiteImportable' ) === 'true',
			identifiedBy: 'link' as const,
		};
	} );
	const hasHandedOver = useRef( false );
	useEffect( () => {
		if ( handedOver && ! hasHandedOver.current ) {
			hasHandedOver.current = true;
			handleSubmit( 'continue', handedOver );
		}
	}, [ handedOver, handleSubmit ] );

	const [ siteURL, setSiteURL ] = useState( () => {
		const from = urlQueryParams.get( 'from' ) || '';
		return checkOnArrival && ! isManualWordPress && ! getUrlValidationError( from ) ? from : '';
	} );
	const [ isVisible, setIsVisible ] = useState( ! siteURL );
	const [ connectionIssue, setConnectionIssue ] = useState< ConnectionIssue >();

	useEffect( () => {
		const onPageShow = ( event: PageTransitionEvent ) => {
			if ( event.persisted ) {
				setSiteURL( '' );
			}
		};
		window.addEventListener( 'pageshow', onPageShow );
		return () => window.removeEventListener( 'pageshow', onPageShow );
	}, [] );

	const isChecking = ! isVisible;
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
		( isChecking && isCheckSlow ) || connectionIssue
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
	}, [ isReturningToAddress, siteURL, isVisible, connectionIssue ] );
	let title = isManualWordPress
		? translate( "Let's find your WordPress site" )
		: translate( "Let's find your site" );
	let subTitle = renderV2
		? undefined
		: translate( 'Enter your current site address below to get started.' );
	if ( connectionIssue === 'unreachable' ) {
		title = translate( 'We couldn’t reach your site' );
		subTitle = translate(
			'It may be offline, behind a login, or blocking automated visitors. Nothing has changed on your site.'
		);
	}

	if ( handedOver ) {
		return <Step.Loading />;
	}

	const stepContent = (
		<Analyzer
			destinationSiteUrls={ destinationSiteUrls }
			renderV2={ renderV2 }
			onComplete={ (
				{ platform, url, platform_data, static_site_importable },
				hostingProviderSlug
			) =>
				handleSubmit( 'continue', {
					platform: isManualWordPress ? 'wordpress' : platform,
					from: url,
					host: hostingProviderSlug,
					...( platform_data?.is_wpcom ? { isWpcom: true } : {} ),
					...( ! isManualWordPress && static_site_importable
						? { staticSiteImportable: true }
						: {} ),
				} ).catch( () => setSiteURL( '' ) )
			}
			hideImporterListLink={ urlQueryParams.get( 'hide_importer_link' ) === 'true' }
			onSkip={ ( from ) =>
				navigation.submit?.( {
					action: 'skip_platform_identification',
					...( from ? { from } : {} ),
				} )
			}
			isManualWordPress={ isManualWordPress }
			siteURL={ siteURL }
			onSiteURLChange={ setSiteURL }
			onVisibilityChange={ ( isVisible, issue ) => {
				setIsVisible( isVisible );
				setConnectionIssue( issue );
			} }
		/>
	);

	const topBar = (
		<Step.TopBar
			logoHref={ localizeUrl( 'https://wordpress.com/', locale ) }
			onLogoClick={ () =>
				recordTracksEvent( 'calypso_signup_logo_click', { flow, step: stepName } )
			}
		/>
	);

	const className = clsx( 'step-container-v2--site-migration-identify', {
		'site-migration-identify--connection-issue': !! connectionIssue,
		'site-migration-identify--v2': renderV2,
	} );

	const content = (
		<div className="account-template" ref={ contentRef }>
			<Step.Heading
				text={ title }
				subText={ subTitle }
				align={ isTwoColumn ? 'left' : undefined }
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
	);

	if ( isTwoColumn ) {
		return (
			<>
				<DocumentHead title={ title } />
				<Step.TwoColumnLayout
					className="site-migration-identify--two-column"
					firstColumnWidth={ 6 }
					secondColumnWidth={ 6 }
					columns={ 12 }
					noInlinePadding
					isFullWidth
				>
					<Step.CenteredColumnLayout
						className={ className }
						verticalAlign="center"
						columnWidth={ 4 }
						topBar={ topBar }
					>
						{ content }
					</Step.CenteredColumnLayout>
					<BrandPanel
						className="brand-panel--migration"
						description={ translate(
							'From Barbara’s business to Sam’s blog, your site will be in good company.'
						) }
					/>
				</Step.TwoColumnLayout>
			</>
		);
	}

	return (
		<>
			<DocumentHead title={ title } />
			<Step.CenteredColumnLayout className={ className } columnWidth={ 4 } topBar={ topBar }>
				{ content }
			</Step.CenteredColumnLayout>
		</>
	);
};

export default SiteMigrationIdentify;
