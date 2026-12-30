import { getUrlParts } from '@automattic/calypso-url';
import { HelpCenter } from '@automattic/data-stores';
import { localizeUrl } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { useTranslate, type TranslateResult } from 'i18n-calypso';
import { useEffect, useState } from 'react';
import { convertPlatformName } from 'calypso/blocks/import/util';
import DocumentHead from 'calypso/components/data/document-head';
import { useAnalyzeUrlQuery } from 'calypso/data/site-profiler/use-analyze-url-query';
import { getMoveKind } from 'calypso/landing/stepper/declarative-flow/migration/move-kind';
import {
	canUseStaticSiteImport,
	STATIC_IMPORT_ISSUES,
} from 'calypso/landing/stepper/declarative-flow/migration/static-import';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { isSiteAddress } from 'calypso/landing/stepper/utils/site-address';
import { getImporterByKey } from 'calypso/lib/importer/importer-config';
import { addSchemeIfMissing } from 'calypso/lib/url';
import { getSourceProblem } from '../site-migration-identify/get-source-problem';
import { SiteMigrationConfirm, type MigrationSource, type PlatformInfo } from './confirm';
import { formatSourceAddress } from './format-source-address';
import { PLATFORM_NAMES } from './platform-names';
import type { Step as StepType } from '../../types';
import type { ImporterPlatform } from 'calypso/lib/importer/types';

import './style.scss';

export type CopySiteEligibility = 'eligible' | 'ineligible' | 'loading';

type SourceAction =
	| 'continue'
	| 'select-existing-site'
	| 'migrate-wordpress'
	| 'rebuild'
	| 'copy-site'
	| 'transfer-domain'
	| 'get-access'
	| 'use-as-destination';

/**
 * A platform's name and importer icon. No name when we'd only have "Unknown" to show.
 */
const describePlatform = ( platform?: ImporterPlatform | null ): PlatformInfo => {
	if ( ! platform ) {
		return {};
	}
	const importer = getImporterByKey( `importer-type-${ platform }` );
	const name = importer?.title ?? PLATFORM_NAMES[ platform ] ?? convertPlatformName( platform );
	return { name: name !== 'Unknown' ? name : undefined, icon: importer?.icon };
};

const HELP_CENTER_STORE = HelpCenter.register();

const SiteMigrationCheck: StepType< {
	accepts: {
		destinationSiteSlug?: string;
		destinationSiteUrl?: string;
		destinationSiteUrls?: string[];
		needsUpgrade?: boolean;
		isLoadingDestination?: boolean;
		destinationFailed?: boolean;
		onRetryDestination?: () => void;
		copySiteEligibility?: CopySiteEligibility;
		canUseAsDestination?: boolean;
		canPickDestination?: boolean;
	};
	submits:
		| { action: 'back' }
		/** Arriving with only an address, the address step looks the source up. */
		| { action: 'identify'; from: string }
		| {
				action: SourceAction;
				from: string;
				platform: ImporterPlatform;
				host?: string;
		  };
} > = ( {
	navigation,
	destinationSiteSlug,
	destinationSiteUrl,
	destinationSiteUrls = [],
	needsUpgrade,
	isLoadingDestination,
	destinationFailed,
	onRetryDestination,
	copySiteEligibility = 'ineligible',
	canUseAsDestination = false,
	canPickDestination = true,
} ) => {
	const translate = useTranslate();
	const { setShowHelpCenter } = useDispatch( HELP_CENTER_STORE );
	const [ isSubmitting, setIsSubmitting ] = useState( false );
	const query = useQuery();
	const kind = getMoveKind( query );
	const isImport = kind === 'import';
	const showChoices = kind === 'wpcom';
	// Links can carry a bare domain (`from=example.com`), which the address step and SSI accept too.
	const rawFrom = query.get( 'from' )?.trim();
	// An importer takes an export file, or asks for the address itself.
	const from = rawFrom && ! isImport ? addSchemeIfMissing( rawFrom, 'https' ) : '';
	const host = query.get( 'host' ) || undefined;
	const platform = query.get( 'platform' ) as ImporterPlatform | null;
	const { protocol, hostname } = getUrlParts( from );
	const hasAddress = !! hostname && ( protocol === 'http:' || protocol === 'https:' );
	const manualPlatform = query.get( 'manualPlatform' );
	const isStaticSource = kind === 'static';
	const needsLookup = hasAddress && ! platform;
	const hasSource = isImport || ( hasAddress && !! kind );
	const hasDestination = !! destinationSiteSlug || !! destinationFailed;
	const isSameSite = hasDestination && isSiteAddress( from, destinationSiteUrls );
	// The address step lets a source through whatever the analyzer found when the customer chose how
	// to move it, so say so here. Detected sources have already passed these checks.
	const isManual = !! kind && manualPlatform === kind;
	const isManualWordPress = isManual && kind === 'wordpress';
	const isManualStatic = isManual && isStaticSource;
	const {
		data: sourceInfo,
		error: sourceError,
		isLoading: isCheckingSource,
	} = useAnalyzeUrlQuery(
		from,
		hasSource && isManual,
		// Seeded by the address step, and only read on arrival, so it doesn't go stale on a remount.
		Infinity
	);
	const source: MigrationSource = {
		kind: kind ?? 'wordpress',
		platform: describePlatform( platform ),
	};
	// The flow sends a static source back here when its import couldn't start.
	const importIssue = STATIC_IMPORT_ISSUES.find(
		( issue ) => issue === query.get( 'importIssue' )
	);
	if ( isStaticSource && importIssue ) {
		source.issue = { type: importIssue };
	} else if ( isManualStatic && sourceInfo?.platform === 'wordpress' ) {
		source.issue = { type: 'is-wordpress' };
	}
	if ( isManualWordPress && ( sourceInfo || sourceError ) ) {
		if ( getSourceProblem( sourceInfo, sourceError ) === 'blocked' ) {
			source.issue = { type: 'blocked' };
		} else if ( sourceInfo?.platform !== 'wordpress' ) {
			source.issue = { type: 'unconfirmed', detected: describePlatform( sourceInfo?.platform ) };
		}
	}
	// What a source picked as WordPress would be copied as instead, when it can be.
	const detectedPlatform = sourceInfo?.platform ?? 'unknown';
	const canRebuild =
		source.issue?.type === 'unconfirmed' &&
		!! sourceInfo?.static_site_importable &&
		canUseStaticSiteImport( detectedPlatform, from, 'static' );
	// A destination that needs no plan goes straight to setting up, so it's submitted once.
	const configuresOnContinue =
		kind === 'wordpress' && hasDestination && ! needsUpgrade && ! isSameSite;

	const returnToAddress = () => navigation.submit?.( { action: 'back' } );
	const submitSource = ( action: SourceAction, sourcePlatform = platform ?? 'wordpress' ) =>
		navigation.submit?.( { action, from, platform: sourcePlatform, host } );

	useEffect( () => {
		if ( needsLookup ) {
			navigation.submit?.( { action: 'identify', from, shouldSkipSubmitTracking: true } );
		} else if ( ! hasSource ) {
			navigation.submit?.( { action: 'back' } );
		}
	}, [ needsLookup, hasSource, from, navigation ] );

	if ( ! hasSource ) {
		return needsLookup ? <Step.Loading /> : null;
	}
	// Wait for the source checks too, so the page doesn't change under the customer when they land.
	if ( ! showChoices && ( isLoadingDestination || isSubmitting || isCheckingSource ) ) {
		return <Step.Loading />;
	}

	const topBar = (
		<Step.TopBar
			leftElement={ <Step.BackButton onClick={ navigation.goBack ?? returnToAddress } /> }
		/>
	);

	if ( ! showChoices ) {
		return (
			<SiteMigrationConfirm
				topBar={ topBar }
				from={ from }
				source={ source }
				destinationSiteSlug={ destinationSiteSlug }
				destinationSiteUrl={ destinationSiteUrl }
				destinationFailed={ destinationFailed }
				isSameSite={ isSameSite }
				onChangeSource={ returnToAddress }
				onChangeDestination={
					canPickDestination && ! isStaticSource
						? () => submitSource( 'select-existing-site' )
						: undefined
				}
				onContinue={ () => {
					if ( configuresOnContinue ) {
						setIsSubmitting( true );
					}
					submitSource( 'continue' );
				} }
				onMigrateWordPress={ () => submitSource( 'migrate-wordpress', 'wordpress' ) }
				onRebuild={ canRebuild ? () => submitSource( 'rebuild', detectedPlatform ) : undefined }
				onRetryDestination={ onRetryDestination }
				onContactSupport={ () => setShowHelpCenter( true ) }
			/>
		);
	}

	const title = translate( 'This site is already on WordPress.com' );
	const choices: {
		action: SourceAction;
		title: TranslateResult;
		description: TranslateResult;
		disabled?: boolean;
		href?: string;
		ineligible?: boolean;
	}[] = [
		{
			action: 'transfer-domain',
			title: translate( 'Transfer your domain to WordPress.com' ),
			description: translate( 'Bring the registration across too.' ),
		},
		{
			action: 'get-access',
			title: translate( 'Get access to your site' ),
			description: translate( 'Get help accessing and managing your site.' ),
		},
	];

	if ( canUseAsDestination ) {
		choices.unshift( {
			action: 'use-as-destination',
			title: __( 'Move your external site here' ),
			description: __( 'Choose the site you want to copy into this WordPress.com site.' ),
		} );
	}

	if ( copySiteEligibility === 'ineligible' ) {
		choices.push( {
			action: 'copy-site',
			title: translate( 'Make a copy of your site' ),
			description: translate(
				'This site isn’t eligible to be copied. {{learnMore}}Learn more{{/learnMore}}',
				{
					components: {
						learnMore: <span className="site-migration-check__choice-learn-more" />,
					},
				}
			),
			href: localizeUrl( 'https://wordpress.com/support/copy-a-site/' ),
			ineligible: true,
		} );
	} else {
		const isCheckingCopySite = copySiteEligibility === 'loading';
		choices.push( {
			action: 'copy-site',
			title: translate( 'Make a copy of your site' ),
			description: isCheckingCopySite
				? translate( 'Checking if your site can be copied…' )
				: translate( 'Duplicate it to a new site you can work on.' ),
			disabled: isCheckingCopySite,
		} );
	}

	return (
		<>
			<DocumentHead title={ title } />
			<Step.CenteredColumnLayout
				className="site-migration-check"
				columnWidth={ 6 }
				topBar={ topBar }
				heading={
					<Step.Heading
						text={ title }
						subText={ translate( 'Let’s figure out your next step together.' ) }
					/>
				}
			>
				<div className="site-migration-check__summary">
					<span>{ formatSourceAddress( from ) }</span>
					<Step.LinkButton href={ from } target="_blank" rel="noopener noreferrer">
						{ translate( 'WordPress site ↗' ) }
					</Step.LinkButton>
				</div>
				<div className="site-migration-check__card">
					{ choices.map( ( { action, title, description, disabled, href, ineligible } ) => (
						<Step.LinkButton
							key={ action }
							className={ clsx( 'site-migration-check__choice', {
								'site-migration-check__choice--ineligible': ineligible,
							} ) }
							disabled={ disabled }
							href={ href }
							target={ href ? '_blank' : undefined }
							onClick={ href ? undefined : () => submitSource( action ) }
						>
							<span className="site-migration-check__choice-content">
								<span className="site-migration-check__choice-title">{ title }</span>
								<span className="site-migration-check__choice-description">{ description }</span>
							</span>
							<span
								className={ clsx( 'site-migration-check__choice-arrow', {
									'site-migration-check__choice-arrow--external': href,
								} ) }
								aria-hidden="true"
							>
								{ href ? '↗' : '›' }
							</span>
						</Step.LinkButton>
					) ) }
					<Step.LinkButton onClick={ returnToAddress }>
						{ translate( 'Not the site you meant? Enter a different URL' ) }
					</Step.LinkButton>
				</div>
			</Step.CenteredColumnLayout>
		</>
	);
};

export default SiteMigrationCheck;
