import { Step } from '@automattic/onboarding';
import { createInterpolateElement } from '@wordpress/element';
import { useI18n } from '@wordpress/react-i18n';
import { Notice } from '@wordpress/ui';
import { ContactUs, type HandOff } from './help-modal';
import { MigrationLayout } from './layout';
import { StartError, type StartCopying } from './use-start-copying';
import type { WordPressMigrationFinding, WordPressMigrationStatus } from '@automattic/api-core';

/**
 * What the run stopped on: warnings to accept before it carries on, or failures to fix before trying again. Fixing one
 * may mean another address, a plan, or connecting the source again.
 */
export function FindingsView( {
	migration,
	sourceUrl,
	sourceAddress,
	start,
	onChangeSource,
	onUpgradePlan,
	onBackToConnect,
	handOff,
}: {
	migration: WordPressMigrationStatus;
	sourceUrl: string;
	sourceAddress: string;
	start: StartCopying;
	onChangeSource: () => void;
	onUpgradePlan: () => void;
	onBackToConnect: () => void;
	handOff: HandOff;
} ) {
	const { __ } = useI18n();
	const { findings } = migration;
	const isFailed = migration.status === 'failed';
	const isRetry = isFailed || findings.some( ( { resolution } ) => resolution !== 'accept' );
	const failures = findings.filter( ( { severity } ) => severity === 'failure' );
	const suggests = ( action: WordPressMigrationFinding[ 'suggested_action' ] ) =>
		findings.some( ( { suggested_action } ) => suggested_action === action );
	const suggestsSourceChange = suggests( 'change_source' );
	const requiresPlanChange = findings.some(
		( { suggested_action, resolution } ) =>
			suggested_action === 'upgrade_plan' && resolution === 'retry'
	);

	// Anything that stopped the run says what went wrong itself.
	let description;
	if ( isFailed && ! findings.length ) {
		description = __( 'Something went wrong and the migration couldn’t finish.' );
	} else if ( ! findings.length ) {
		description = __( 'We checked your site and it’s ready to copy.' );
	} else if ( ! isFailed && ! failures.length ) {
		description = __( 'We checked your site and found a few things you should know about.' );
	}

	// The fix leads: another address, then a plan the run can't go without, and otherwise carrying on.
	let primaryKey = 'run';
	if ( suggestsSourceChange ) {
		primaryKey = 'source';
	} else if ( requiresPlanChange ) {
		primaryKey = 'plan';
	}
	const actions = [
		suggestsSourceChange && {
			key: 'source',
			label: getChangeSourceLabel( __, findings ),
			onClick: onChangeSource,
		},
		suggests( 'upgrade_plan' ) && {
			key: 'plan',
			label: requiresPlanChange ? __( 'Choose a plan' ) : __( 'Upgrade your plan' ),
			onClick: onUpgradePlan,
		},
		{
			key: 'run',
			label: getRunLabel( __, findings, isRetry ),
			onClick: () => start.accept( findings.map( ( { code } ) => code ) ),
			isBusy: start.isStarting,
		},
	].filter( ( action ) => !! action );
	const [ primary, ...secondary ] = [
		...actions.filter( ( { key } ) => key === primaryKey ),
		...actions.filter( ( { key } ) => key !== primaryKey ),
	];

	return (
		<MigrationLayout
			sourceUrl={ sourceUrl }
			sourceAddress={ sourceAddress }
			title={ isFailed ? __( 'Your migration stopped' ) : __( 'Before we copy your site' ) }
			onBack={ start.isStarting ? undefined : onBackToConnect }
		>
			<div className="wordpress-migration-step__intro" inert={ start.isStarting }>
				<Step.Heading
					align="left"
					text={ isFailed ? __( 'Your migration stopped' ) : __( 'Before we copy your site' ) }
					subText={ description }
				/>
				<div className="wordpress-migration-step__findings">
					{ findings.map( ( finding, index ) => (
						<Notice.Root
							key={ `${ finding.code }-${ index }` }
							intent={ finding.severity === 'failure' ? 'error' : 'warning' }
						>
							<Notice.Title>{ finding.label }</Notice.Title>
							<Notice.Description>{ getMessage( __, finding ) }</Notice.Description>
						</Notice.Root>
					) ) }
				</div>
			</div>
			{ start.hasFailed && <StartError /> }
			<div className="wordpress-migration-step__actions">
				<Step.PrimaryButton
					isBusy={ primary.isBusy }
					disabled={ start.isStarting }
					onClick={ primary.onClick }
				>
					{ primary.label }
				</Step.PrimaryButton>
				{ secondary.map( ( { key, label, onClick, isBusy } ) => (
					<Step.SecondaryButton
						key={ key }
						isBusy={ isBusy }
						disabled={ start.isStarting }
						onClick={ onClick }
					>
						{ label }
					</Step.SecondaryButton>
				) ) }
				<ContactUs handOff={ handOff } disabled={ start.isStarting } />
			</div>
		</MigrationLayout>
	);
}

type Translate = ReturnType< typeof useI18n >[ '__' ];

// A site that isn't WordPress goes back the same way, to pick the platform it's built on.
function getChangeSourceLabel( __: Translate, findings: WordPressMigrationFinding[] ) {
	const isNotWordPress = findings.some(
		( { code, data } ) => code === 'source_not_wordpress' && data?.platform !== 'parked'
	);
	return isNotWordPress ? __( 'Change the address or platform' ) : __( 'Change the address' );
}

// Trying again says what was fixed, for the finding that stopped the run.
function getRunLabel( __: Translate, findings: WordPressMigrationFinding[], isRetry: boolean ) {
	if ( ! isRetry ) {
		return __( 'Continue' );
	}

	const stoppedBy = findings.find( ( { severity } ) => severity === 'failure' );
	switch ( stoppedBy?.code ) {
		case 'source_not_wordpress':
			return stoppedBy.data?.platform === 'parked'
				? __( 'The site is live now, try again' )
				: __( 'Try again' );
		case 'source_unreachable':
			return __( 'The site is online now, try again' );
		case 'destination_needs_plan':
			return __( 'I’ve purchased a plan, continue' );
		default:
			return __( 'Try again' );
	}
}

// The server's message, except where the finding's data reads better set apart from the text.
function getMessage( __: Translate, { code, message, data }: WordPressMigrationFinding ) {
	if (
		code !== 'source_redirect' ||
		typeof data?.from !== 'string' ||
		typeof data?.to !== 'string'
	) {
		return message;
	}

	return createInterpolateElement(
		__( 'Your site redirects from <from /> to <to />. Continue to migrate from <to /> instead.' ),
		{
			from: <code>{ getDisplayAddress( data.from ) }</code>,
			to: <code>{ getDisplayAddress( data.to ) }</code>,
		}
	);
}

// e.g. "https://www.example.com/" → "www.example.com". Redirects between http and https are followed, never shown.
function getDisplayAddress( url: string ) {
	return url.replace( /^https?:\/\//, '' ).replace( /\/$/, '' );
}
