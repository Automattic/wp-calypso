import { Step } from '@automattic/onboarding';
import { arrowDown, check, globe, Icon } from '@wordpress/icons';
import { Notice } from '@wordpress/ui';
import clsx from 'clsx';
import { useTranslate, type TranslateResult } from 'i18n-calypso';
import DocumentHead from 'calypso/components/data/document-head';
import { MigrationBrandPanel } from 'calypso/landing/stepper/declarative-flow/internals/components/brand-panel/migration';
import {
	SitePreviewPanel,
	SiteWindow,
} from 'calypso/landing/stepper/declarative-flow/internals/components/site-preview-panel';
import ImporterLogo, { hasImporterLogo } from 'calypso/my-sites/importer/importer-logo';
import { formatSourceAddress } from './format-source-address';
import { TruncatedAddress } from './truncated-address';
import type { MoveKind } from 'calypso/landing/stepper/declarative-flow/migration/move-kind';
import type { StaticImportIssue } from 'calypso/landing/stepper/declarative-flow/migration/static-import';
import type { ReactNode } from 'react';

import './confirm.scss';

/**
 * A platform as we show it: its name, when we can name it, and its importer icon.
 */
export type PlatformInfo = { name?: string; icon?: string };

/**
 * What the site being copied runs on, and why we can't be sure we can copy it.
 */
export type MigrationSource = {
	kind: MoveKind;
	platform: PlatformInfo;
	/**
	 * For a source whose move was picked by hand, what the analyzer couldn't confirm. For a static
	 * source, why its import couldn't start.
	 */
	issue?:
		| { type: 'blocked' }
		| { type: 'unconfirmed'; detected: PlatformInfo }
		| { type: 'is-wordpress' }
		| { type: StaticImportIssue };
};

type Problem =
	'same-site' | 'destination-failed' | NonNullable< MigrationSource[ 'issue' ] >[ 'type' ];
type SiteDetail = { text: TranslateResult; tone?: 'error' | 'warning' };
type Action = { label: TranslateResult; onClick: () => void; isButton?: boolean };

/**
 * One end of the route: its logo, its address, and a line on its state.
 */
const RouteSite = ( {
	logo,
	address,
	detail,
	action,
	note,
}: {
	logo: ReactNode;
	address: ReactNode;
	detail: SiteDetail;
	action?: ReactNode;
	note?: ReactNode;
} ) => (
	<div className="site-migration-confirm__site">
		{ logo }
		<span className="site-migration-confirm__address">{ address }</span>
		<span
			className={ clsx( {
				'site-migration-confirm__label': ! detail.tone,
				'site-migration-confirm__error': detail.tone === 'error',
				'site-migration-confirm__warning': detail.tone === 'warning',
			} ) }
		>
			{ detail.text }
		</span>
		{ action }
		{ note }
	</div>
);

/**
 * The source and where it's going, with what happens to each, before the copy is set up.
 */
export const SiteMigrationConfirm = ( {
	topBar,
	from,
	source,
	destinationSiteSlug,
	destinationSiteUrl,
	destinationFailed = false,
	isSameSite,
	onChangeSource,
	onChangeDestination,
	onContinue,
	onMigrateWordPress,
	onRebuild,
	onRetryDestination,
	onContactSupport,
}: {
	topBar: ReactNode;
	from: string;
	source: MigrationSource;
	destinationSiteSlug?: string;
	destinationSiteUrl?: string;
	destinationFailed?: boolean;
	isSameSite: boolean;
	onChangeSource: () => void;
	/** Without it, the destination has no Change link. */
	onChangeDestination?: () => void;
	onContinue: () => void;
	/** Moves a source picked as static as the WordPress site it looks like. */
	onMigrateWordPress: () => void;
	/** Copies a source picked as WordPress as a static site. Without it, that isn't offered. */
	onRebuild?: () => void;
	onRetryDestination?: () => void;
	onContactSupport: () => void;
} ) => {
	const translate = useTranslate();
	const isImport = source.kind === 'import';
	const hasDestination = !! destinationSiteSlug || destinationFailed;
	const sourceAddress = formatSourceAddress( from );
	const destinationAddress = destinationSiteSlug ?? '';
	// Why the move is worth it, listed for a new site.
	const reasons = [
		translate( 'What you build belongs to you' ),
		translate( 'Grow without limits or starting over' ),
		translate( 'Clear pricing and built-in security included' ),
	];

	// One problem at a time, the destination's first: the source's can wait for a destination we can use.
	let problem: Problem | undefined = source.issue?.type;
	if ( isSameSite ) {
		problem = 'same-site';
	} else if ( destinationFailed ) {
		problem = 'destination-failed';
	}
	// Nothing gets replaced until there's a destination we can use and a source we can copy.
	const isDestinationBlocked = problem === 'same-site' || problem === 'destination-failed';
	const willReplace =
		hasDestination && ! isImport && ! isDestinationBlocked && problem !== 'refused';

	let platform = source.platform;
	if ( problem === 'blocked' ) {
		platform = {};
	} else if ( problem === 'unconfirmed' && source.issue?.type === 'unconfirmed' ) {
		platform = source.issue.detected;
	}
	const hasSourceLogo = hasImporterLogo( platform.icon );

	let continueLabel = translate( 'Copy my site' );
	if ( isImport ) {
		continueLabel = translate( 'Continue' );
	} else if ( hasDestination ) {
		continueLabel = translate( 'Replace and continue' );
	}
	const continueAction: Action = { label: continueLabel, onClick: onContinue };
	const continueAnywayAction: Action = hasDestination
		? continueAction
		: { label: translate( 'My site is WordPress, continue' ), onClick: onContinue };

	const rebuildAction: Action | undefined = onRebuild && {
		label: translate( 'Rebuild my site from its web address' ),
		onClick: onRebuild,
	};

	let title = isImport ? translate( 'Ready to import' ) : translate( 'Ready to copy' );
	let notice:
		| { intent: 'error' | 'warning'; title: TranslateResult; description: TranslateResult }
		| undefined;
	let sourceDetail: SiteDetail = {
		text:
			source.kind === 'static' && platform.name
				? translate( 'On %(platform)s today', {
						args: { platform: platform.name },
						comment: 'The platform the site is built on, e.g. Wix.',
					} )
				: translate( 'On its current host' ),
	};
	if ( isImport ) {
		sourceDetail = { text: translate( 'Where your content is today' ) };
	}
	let destinationDetail: SiteDetail = {
		text: hasDestination
			? translate( 'Your existing WordPress.com site' )
			: translate( 'Automatically created' ),
	};
	let primaryAction = continueAction;
	let secondaryAction: Action | undefined;
	const changeAddressAction: Action = {
		label: translate( 'Change the address' ),
		onClick: onChangeSource,
	};
	const tryAgainAction: Action = { label: translate( 'Try again' ), onClick: onContinue };
	const contactSupportAction: Action = {
		label: translate( 'Contact us' ),
		onClick: onContactSupport,
	};

	switch ( problem ) {
		case 'same-site':
			title = translate( 'Pick two different sites' );
			notice = {
				intent: 'error',
				title: translate( 'You picked the same site twice' ),
				description: translate(
					'A site can’t be copied into itself. Change the address you’re moving from, or pick another place for it to go.'
				),
			};
			sourceDetail = { text: translate( 'Same as the destination' ), tone: 'error' };
			primaryAction = changeAddressAction;
			break;
		case 'destination-failed':
			notice = {
				intent: 'error',
				title: translate( 'We couldn’t load the site you picked' ),
				description: translate( 'Try again in a moment, or pick another site to move into.' ),
			};
			destinationDetail = { text: translate( 'Couldn’t load' ), tone: 'error' };
			primaryAction = { ...tryAgainAction, onClick: () => onRetryDestination?.() };
			break;
		case 'blocked':
			notice = {
				intent: 'warning',
				title: translate( 'Your site is blocking us' ),
				description: translate(
					'Something on your site, like a firewall or a password, is stopping us from loading it. The move may not work until you turn that off.'
				),
			};
			sourceDetail = { text: translate( 'Blocking our requests' ), tone: 'warning' };
			primaryAction = continueAnywayAction;
			break;
		case 'is-wordpress':
			notice = {
				intent: 'warning',
				title: translate( 'This looks like a WordPress site' ),
				description: translate(
					'We can move WordPress sites and bring everything over, including themes and plugins. Rebuilding your site from its web address only recreates the frontend pages and design.'
				),
			};
			sourceDetail = { text: translate( 'Looks like WordPress' ), tone: 'warning' };
			primaryAction = {
				label: translate( 'Move my WordPress site' ),
				onClick: onMigrateWordPress,
			};
			secondaryAction = {
				label: translate( 'Rebuild my site from its web address instead' ),
				onClick: onContinue,
				isButton: true,
			};
			break;
		case 'unconfirmed':
			notice = {
				intent: 'warning',
				title: platform.name
					? translate( 'This looks like a %(platform)s site', {
							args: { platform: platform.name },
							comment: 'The platform the site seems to be built on, e.g. Wix.',
						} )
					: translate( 'We couldn’t confirm this is a WordPress site' ),
				description: rebuildAction
					? translate(
							'Only WordPress sites can be moved with our plugin. We can rebuild other sites from their web address though, recreating the frontend pages and design.'
						)
					: translate( 'We can only copy active WordPress sites this way.' ),
			};
			sourceDetail = {
				text: platform.name
					? translate( 'Looks like %(platform)s', {
							args: { platform: platform.name },
							comment: 'The platform the site seems to be built on, e.g. Wix.',
						} )
					: translate( 'Not confirmed as WordPress' ),
				tone: 'warning',
			};
			primaryAction = continueAnywayAction;
			if ( rebuildAction ) {
				// The likelier answer goes first: without a platform's name, it may well be WordPress.
				[ primaryAction, secondaryAction ] = platform.name
					? [ rebuildAction, { ...continueAnywayAction, isButton: true } ]
					: [ continueAnywayAction, { ...rebuildAction, isButton: true } ];
			}
			break;
		case 'refused':
			title = translate( 'We can’t copy this site' );
			notice = {
				intent: 'error',
				title: translate( 'Its content isn’t allowed on WordPress.com' ),
				description: translate( 'Change the address to copy another site.' ),
			};
			sourceDetail = { text: translate( 'Can’t be copied' ), tone: 'error' };
			primaryAction = changeAddressAction;
			secondaryAction = contactSupportAction;
			break;
		case 'unavailable':
			notice = {
				intent: 'error',
				title: translate( 'We couldn’t start copying your site' ),
				description: translate( 'Try again in a moment.' ),
			};
			primaryAction = tryAgainAction;
			secondaryAction = contactSupportAction;
			break;
		case 'moving':
			notice = {
				intent: 'warning',
				title: translate( 'We’re already copying this site' ),
				description: translate(
					'It’s being copied to another of your sites. Once that’s done, you can copy it here.'
				),
			};
			sourceDetail = { text: translate( 'Being copied elsewhere' ), tone: 'warning' };
			primaryAction = tryAgainAction;
			break;
	}

	const describeCopy = () => {
		if ( source.kind === 'wordpress' ) {
			return translate(
				'Your site runs on WordPress. We’ll copy its pages, posts, media, themes, plugins and settings to WordPress.com. Your current site stays live and unchanged.'
			);
		}
		if ( isImport ) {
			return translate( 'We’ll import your content from %(platform)s.', {
				args: { platform: platform.name ?? '' },
				comment: 'The platform the content is on, e.g. Medium.',
			} );
		}
		return platform.name
			? translate(
					'Your site runs on %(platform)s. We’ll copy its pages, images and design to WordPress.com. Your current site stays live and unchanged.',
					{
						args: { platform: platform.name },
						comment: 'The platform the site is built on, e.g. Wix.',
					}
				)
			: translate(
					'We’ll copy its pages, images and design to WordPress.com. Your current site stays live and unchanged.'
				);
	};
	// What we'll copy, once nothing needs the customer's attention.
	const subTitle = problem ? undefined : describeCopy();

	return (
		<>
			<DocumentHead title={ title } />
			<Step.WideLayout className="site-migration-confirm" topBar={ topBar }>
				<div className="site-migration-confirm__split">
					<div className="site-migration-confirm__main">
						<Step.Heading align="left" text={ title } subText={ subTitle } />
						{ notice && (
							<Notice.Root intent={ notice.intent } role="alert">
								<Notice.Title>{ notice.title }</Notice.Title>
								<Notice.Description>{ notice.description }</Notice.Description>
							</Notice.Root>
						) }
						<div
							className={ clsx( 'site-migration-confirm__route', {
								'site-migration-confirm__route--last': isDestinationBlocked,
							} ) }
						>
							<RouteSite
								logo={
									<span
										className={ clsx(
											'site-migration-confirm__logo',
											'site-migration-confirm__logo--source',
											{ 'site-migration-confirm__logo--generic': ! hasSourceLogo }
										) }
									>
										{ hasSourceLogo ? (
											<ImporterLogo icon={ platform.icon } />
										) : (
											<Icon icon={ globe } size={ 24 } />
										) }
									</span>
								}
								address={
									isImport ? platform.name : <TruncatedAddress address={ sourceAddress } />
								}
								detail={ sourceDetail }
								action={
									// Back is enough, unless there's a problem with the source to fix.
									( source.issue || isSameSite ) && (
										<Step.LinkButton
											className="site-migration-confirm__change"
											onClick={ onChangeSource }
											aria-label={ translate( 'Change the site to copy' ) }
										>
											{ translate( 'Change' ) }
										</Step.LinkButton>
									)
								}
							/>
							<Icon className="site-migration-confirm__arrow" icon={ arrowDown } size={ 24 } />
							<RouteSite
								logo={
									<span className="site-migration-confirm__logo">
										<ImporterLogo icon="wordpress" />
									</span>
								}
								address={
									hasDestination ? (
										<TruncatedAddress address={ destinationAddress } />
									) : (
										translate( 'A new WordPress.com site' )
									)
								}
								detail={ destinationDetail }
								action={
									onChangeDestination && (
										<Step.LinkButton
											className="site-migration-confirm__change"
											onClick={ onChangeDestination }
											aria-label={
												hasDestination ? translate( 'Change the destination site' ) : undefined
											}
										>
											{ hasDestination ? translate( 'Change' ) : translate( 'Use existing site' ) }
										</Step.LinkButton>
									)
								}
								note={
									<>
										{ willReplace && (
											<span className="site-migration-confirm__warning">
												{ translate( 'Everything on this site will be replaced.' ) }
											</span>
										) }
										{ isImport && destinationSiteSlug && ! destinationFailed && (
											<span className="site-migration-confirm__success">
												{ translate( 'Your content will be added to this site.' ) }
											</span>
										) }
									</>
								}
							/>
						</div>
						{ ! hasDestination && (
							<div className="site-migration-confirm__reasons">
								<span className="site-migration-confirm__label">
									{ translate( 'Why move to WordPress.com' ) }
								</span>
								<ul>
									{ reasons.map( ( item, index ) => (
										<li key={ index }>
											<Icon icon={ check } size={ 20 } />
											{ item }
										</li>
									) ) }
								</ul>
							</div>
						) }
						<div className="site-migration-confirm__actions">
							<Step.PrimaryButton
								className="site-migration-confirm__button"
								onClick={ primaryAction.onClick }
							>
								{ primaryAction.label }
							</Step.PrimaryButton>
							{ secondaryAction?.isButton && (
								<Step.SecondaryButton
									className="site-migration-confirm__button"
									onClick={ secondaryAction.onClick }
								>
									{ secondaryAction.label }
								</Step.SecondaryButton>
							) }
							{ secondaryAction && ! secondaryAction.isButton && (
								<Step.LinkButton onClick={ secondaryAction.onClick }>
									{ secondaryAction.label }
								</Step.LinkButton>
							) }
						</div>
					</div>
					{ isImport ? (
						<MigrationBrandPanel />
					) : (
						<SitePreviewPanel
							className={ clsx( { 'site-migration-confirm__panel--compare': willReplace } ) }
						>
							{ willReplace && (
								<p className="site-migration-confirm__caption">
									{ translate( '%(site)s today: this is what we’ll copy', {
										args: { site: sourceAddress },
										comment: 'The address of the site being copied, e.g. example.com.',
									} ) }
								</p>
							) }
							<SiteWindow
								url={ from }
								address={ sourceAddress }
								isUnavailable={ problem === 'blocked' }
							/>
							{ willReplace && (
								<>
									<Icon
										className="site-migration-confirm__panel-arrow"
										icon={ arrowDown }
										size={ 40 }
									/>
									<div className="site-migration-confirm__caption">
										<p>{ destinationAddress }</p>
										<span className="site-migration-confirm__tag">
											{ translate( 'Everything on this site will be replaced' ) }
										</span>
									</div>
									<SiteWindow
										url={ destinationSiteUrl || `https://${ destinationAddress }` }
										address={ destinationAddress }
									/>
								</>
							) }
						</SitePreviewPanel>
					) }
				</div>
			</Step.WideLayout>
		</>
	);
};
