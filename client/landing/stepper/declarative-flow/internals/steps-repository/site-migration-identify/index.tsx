import { uploadStaticSiteImportSessionMutation } from '@automattic/api-queries';
import { getUrlParts } from '@automattic/calypso-url';
import { Button } from '@automattic/components';
import { localizeUrl, useLocale } from '@automattic/i18n-utils';
import { formatNumber } from '@automattic/number-formatters';
import { SITE_MIGRATION_FLOW, Step } from '@automattic/onboarding';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import { isStaticSiteImportEnabled } from 'calypso/landing/stepper/declarative-flow/flows/static-site-import-flow/helpers';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { useSite } from 'calypso/landing/stepper/hooks/use-site';
import { isSiteAddress } from 'calypso/landing/stepper/utils/site-address';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { urlToDomain } from 'calypso/lib/url';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { uploadExportFile } from 'calypso/state/imports/actions';
import { appStates, ID_GENERATOR_PREFIX, MAX_FILE_SIZE } from 'calypso/state/imports/constants';
import { BrandPanel } from '../../components/brand-panel';
import { useFlowState, type AnyFlowInitialize } from '../../state-manager/store';
import { createSitePreviewScreenshot } from '../components/site-preview/mshot';
import { detectUploadKind, type UploadKind } from './detect-upload-kind';
import { isSourceUnreachable } from './is-source-unreachable';
import warningIcon from './warning.svg';
import type { Step as StepType } from '../../types';
import type { UrlData } from 'calypso/blocks/import/types';

import 'calypso/components/account-template/style.scss';
import './style.scss';

type ConnectionIssue = 'unreachable';

// How long checking a site stays on screen at least, so a quick answer doesn't flash past.
const MINIMUM_CHECK_DURATION_MS = 1500;

// The public API allows 20 MiB per request, including multipart framing.
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024 - 64 * 1024;

interface Props {
	onComplete: ( siteInfo: Omit< UrlData, 'meta' >, hostingProviderSlug?: string ) => void;
	onSkip: ( from?: string ) => void;
	hideImporterListLink: boolean;
	onVisibilityChange: ( isVisible: boolean, issue?: ConnectionIssue ) => void;
	isManualWordPress: boolean;
	siteURL: string;
	onSiteURLChange: ( url: string ) => void;
	destinationSiteUrls?: string[];
	isUploading?: boolean;
	/** Opens the zip picker. The address form offers the upload only when this is set. */
	onUploadClick?: () => void;
	uploadError?: string;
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
	isUploading = false,
	onUploadClick,
	uploadError,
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

	const hideImporterList = hideImporterListLink && ! ( siteURL && hasError );
	let alternativesLabel = translate( 'Or <button>pick your current platform from a list</button>' );
	if ( isUploading ) {
		alternativesLabel = translate( 'Uploading your file…' );
	} else if ( onUploadClick ) {
		if ( hideImporterList ) {
			alternativesLabel = translate( 'Or <upload>upload your site’s files</upload>' );
		} else if ( isManualWordPress ) {
			alternativesLabel = translate(
				'Or <button>select another platform from the list</button> or <upload>upload a file</upload>'
			);
		} else {
			alternativesLabel = translate(
				'Or <button>pick your current platform from a list</button> or <upload>upload a file</upload>'
			);
		}
	} else if ( isManualWordPress ) {
		alternativesLabel = translate( 'Or <button>select another platform from the list</button>' );
	} else if ( renderV2 ) {
		alternativesLabel = translate( '<button>See other ways to move</button>' );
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
								'Check the address and try again. If your site is down, our team can take a look and help you migrate it once it’s back.'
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
								'This is your destination site. Enter the address of the site you want to migrate from.'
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
					isBusy={ isScanning || isUploading }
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
					dontHaveSiteAddressLabel={ alternativesLabel }
					dontHaveSiteAddressLinks={
						onUploadClick && {
							upload: <Button borderless onClick={ onUploadClick } />,
						}
					}
					message={ uploadError }
					hideImporterListLink={ hideImporterList && ! onUploadClick }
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
		  }
		| { action: 'upload_zip'; importSessionId: string; sourceZipName: string }
		| { action: 'upload_wordpress_file' }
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
	const loggedIn = useSelector( isUserLoggedIn );
	const canUpload =
		flow === SITE_MIGRATION_FLOW &&
		loggedIn &&
		!! urlQueryParams.get( 'siteSlug' ) &&
		isStaticSiteImportEnabled();
	const fileInput = useRef< HTMLInputElement >( null );
	const [ uploadError, setUploadError ] = useState< string >();
	const site = useSite();
	const [ isDetecting, setIsDetecting ] = useState( false );
	const { mutate: uploadZip, isPending: isUploadingZip } = useMutation(
		uploadStaticSiteImportSessionMutation()
	);
	// The WordPress importer's own upload, which leaves an import job for its step to continue.
	const { mutate: uploadWordPressFile, isPending: isUploadingWordPressFile } = useMutation( {
		mutationFn: ( { siteId, file }: { siteId: number; file: File } ) =>
			uploadExportFile( siteId, {
				importStatus: {
					importerId: `${ ID_GENERATOR_PREFIX }${ Date.now() }`,
					importStatus: appStates.READY_FOR_UPLOAD,
					siteId,
					type: 'wordpress',
				},
				file,
			} ),
	} );
	const isUploading = isDetecting || isUploadingZip || isUploadingWordPressFile;

	const handleUpload = async ( file: File ) => {
		setUploadError( undefined );
		setIsDetecting( true );
		let kind: UploadKind;
		try {
			kind = await detectUploadKind( file );
		} finally {
			setIsDetecting( false );
		}
		const track = ( event: 'start' | 'success' | 'error' ) =>
			recordTracksEvent( `calypso_site_migration_zip_upload_${ event }`, {
				flow,
				step: stepName,
				kind,
			} );
		const fail = ( message: string ) => {
			track( 'error' );
			setUploadError( message );
		};

		track( 'start' );
		if ( kind === 'wpress' ) {
			return fail(
				__(
					'.wpress files can’t be imported. If your site is online, enter its address above. Otherwise, upload a WordPress export file (Tools → Export in its dashboard).'
				)
			);
		}
		if ( kind === 'wordpress-backup' ) {
			return fail(
				__(
					'This backup holds a WordPress site with a MySQL database, which can’t be imported from a file yet. If your site is online, enter its address above. Otherwise, upload a WordPress export file (Tools → Export in its dashboard).'
				)
			);
		}
		if ( kind === 'wordpress' ) {
			if ( ! site?.ID ) {
				return fail( __( 'We couldn’t upload your file. Try again.' ) );
			}
			if ( file.size > MAX_FILE_SIZE ) {
				return fail( __( 'This file is over 100 MB.' ) );
			}
			return uploadWordPressFile(
				{ siteId: site.ID, file },
				{
					onSuccess: () => {
						track( 'success' );
						navigation.submit?.( { action: 'upload_wordpress_file' } );
					},
					onError: ( error: Error ) =>
						fail( error.message || __( 'We couldn’t upload your file. Try again.' ) ),
				}
			);
		}

		const sizeError = __(
			'This zip is over 20 MB. If your site is online, enter its address above instead.'
		);
		if ( file.size > MAX_UPLOAD_BYTES ) {
			return fail( sizeError );
		}
		uploadZip( file, {
			onSuccess: ( session ) => {
				track( 'success' );
				navigation.submit?.( {
					action: 'upload_zip',
					importSessionId: session.session_id,
					sourceZipName: file.name,
				} );
			},
			onError: ( error ) => {
				const tooLarge =
					( 'status' in error && error.status === 413 ) ||
					( 'statusCode' in error && error.statusCode === 413 );
				fail(
					tooLarge ? sizeError : error.message || __( 'We couldn’t upload your zip. Try again.' )
				);
			},
		} );
	};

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
	const contentRef = useRef< HTMLDivElement >( null );
	const [ isReturningToAddress, setIsReturningToAddress ] = useState( false );
	const changeAddress =
		isChecking || connectionIssue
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

	const stepContent = (
		<Analyzer
			isUploading={ isUploading }
			onUploadClick={
				canUpload && ! isChecking && ! connectionIssue
					? () => fileInput.current?.click()
					: undefined
			}
			uploadError={ uploadError }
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
			{ canUpload && (
				<input
					ref={ fileInput }
					type="file"
					accept=".zip,.xml,.wpress"
					hidden
					aria-label={ __( 'Site file' ) }
					onChange={ ( event ) => {
						const file = event.currentTarget.files?.[ 0 ];
						event.currentTarget.value = '';
						if ( file && ! isUploading ) {
							handleUpload( file );
						}
					} }
				/>
			) }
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
						headline={ translate( 'WordPress powers %(percent)s of the web', {
							args: {
								percent: formatNumber( 0.43, { numberFormatOptions: { style: 'percent' } } ),
							},
						} ) }
						description={ translate(
							'That’s %(count)s+ million sites. From Barbara’s business to Sam’s blog, your site will be in good company.',
							{ args: { count: formatNumber( 472 ) } }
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
