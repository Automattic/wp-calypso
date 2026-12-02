import { Button, CheckboxControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import './style.scss';

export type HostingFeaturesActivationPhase =
	| 'loading'
	| 'review'
	| 'starting'
	| 'activating'
	| 'activated'
	| 'restoring'
	| 'failed'
	| 'uncertain'
	| 'unavailable';

export interface HostingFeaturesSitePreview {
	currentAddress: string;
	resultingAddress: string;
	oldAddressRedirects: boolean;
	prerequisites?: string[];
	warnings?: string[];
}

export interface HostingFeaturesActivationCardProps {
	preview: HostingFeaturesSitePreview | null;
	phase: HostingFeaturesActivationPhase;
	disabled?: boolean;
	error?: string;
	onActivate: (
		addresses: Pick< HostingFeaturesSitePreview, 'currentAddress' | 'resultingAddress' >
	) => void;
}

function phaseMessage( phase: HostingFeaturesActivationPhase ): string {
	switch ( phase ) {
		case 'loading':
			return __( 'Loading site details…', __i18n_text_domain__ );
		case 'review':
			return __(
				'Confirm the address and redirect below before activating hosting features.',
				__i18n_text_domain__
			);
		case 'starting':
			return __( 'Starting hosting feature activation…', __i18n_text_domain__ );
		case 'activating':
			return __( 'Activating hosting features…', __i18n_text_domain__ );
		case 'activated':
			return __( 'Hosting features activated.', __i18n_text_domain__ );
		case 'restoring':
			return __(
				'Hosting features could not be activated. Restoring your site…',
				__i18n_text_domain__
			);
		case 'failed':
			return __(
				'Hosting features could not be activated. Check the site before trying again.',
				__i18n_text_domain__
			);
		case 'uncertain':
			return __(
				'We could not confirm whether hosting feature activation started. Check the site before trying again.',
				__i18n_text_domain__
			);
		case 'unavailable':
			return __( 'Hosting features are not available for this site yet.', __i18n_text_domain__ );
	}
}

function ReviewConfirmation( {
	preview,
	label,
	disabled,
	onActivate,
}: {
	preview: HostingFeaturesSitePreview;
	label: string;
	disabled: boolean;
	onActivate: HostingFeaturesActivationCardProps[ 'onActivate' ];
} ) {
	const [ acknowledged, setAcknowledged ] = useState( false );

	return (
		<div className="agents-manager-hosting-features-card__confirmation">
			<CheckboxControl label={ label } checked={ acknowledged } onChange={ setAcknowledged } />
			<Button
				variant="primary"
				accessibleWhenDisabled
				disabled={ ! acknowledged || disabled }
				onClick={ () => {
					if ( ! acknowledged || disabled ) {
						return;
					}
					setAcknowledged( false );
					onActivate( {
						currentAddress: preview.currentAddress,
						resultingAddress: preview.resultingAddress,
					} );
				} }
			>
				{ __( 'Activate hosting features', __i18n_text_domain__ ) }
			</Button>
		</div>
	);
}

export function HostingFeaturesActivationCard( {
	preview,
	phase,
	disabled = false,
	error,
	onActivate,
}: HostingFeaturesActivationCardProps ) {
	const previewKey = preview
		? JSON.stringify( [
				preview.currentAddress,
				preview.resultingAddress,
				preview.oldAddressRedirects,
				preview.prerequisites,
				preview.warnings,
			] )
		: null;

	const progress = phase === 'starting' || phase === 'activating' || phase === 'restoring';
	const complete = phase === 'activated';
	const hasPrerequisites = !! preview?.prerequisites?.length;
	const isAddressChanging = !! preview && preview.currentAddress !== preview.resultingAddress;
	let addressEffect: string = __( 'The primary address will stay the same.', __i18n_text_domain__ );
	let acknowledgmentLabel = preview
		? sprintf(
				/* translators: %s: current site address */
				__( 'I understand hosting features will be activated for %s.', __i18n_text_domain__ ),
				preview.currentAddress
			)
		: '';

	if ( preview && isAddressChanging ) {
		addressEffect = preview.oldAddressRedirects
			? __( 'The old address will redirect to the new address.', __i18n_text_domain__ )
			: __( 'The old address will not redirect to the new address.', __i18n_text_domain__ );
		acknowledgmentLabel = preview.oldAddressRedirects
			? sprintf(
					/* translators: 1: current site address, 2: resulting site address */
					__(
						'I understand this site’s primary address will change from %1$s to %2$s, and the old address will redirect.',
						__i18n_text_domain__
					),
					preview.currentAddress,
					preview.resultingAddress
				)
			: sprintf(
					/* translators: 1: current site address, 2: resulting site address */
					__(
						'I understand this site’s primary address will change from %1$s to %2$s, and the old address will not redirect.',
						__i18n_text_domain__
					),
					preview.currentAddress,
					preview.resultingAddress
				);
	}

	return (
		<section
			className="agents-manager-hosting-features-card"
			aria-label={ __( 'Hosting features', __i18n_text_domain__ ) }
		>
			<h2>{ __( 'Hosting features', __i18n_text_domain__ ) }</h2>
			<p role="status">
				{ phase === 'review' && ! preview
					? __( 'Site details are unavailable. Try again later.', __i18n_text_domain__ )
					: phaseMessage( phase ) }
			</p>
			{ preview && ( phase === 'review' || phase === 'starting' || phase === 'activating' ) && (
				<>
					<dl className="agents-manager-hosting-features-card__addresses">
						<dt>{ __( 'Current address', __i18n_text_domain__ ) }</dt>
						<dd>{ preview.currentAddress }</dd>
						<dt>{ __( 'After activation', __i18n_text_domain__ ) }</dt>
						<dd>{ preview.resultingAddress }</dd>
					</dl>
					<p>{ addressEffect }</p>
					{ !! preview.prerequisites?.length && (
						<div>
							<h3>{ __( 'Before hosting features can be activated', __i18n_text_domain__ ) }</h3>
							<ul>
								{ preview.prerequisites.map( ( item, index ) => (
									<li key={ index }>{ item }</li>
								) ) }
							</ul>
						</div>
					) }
					{ !! preview.warnings?.length && (
						<div>
							<h3>{ __( 'Things to know', __i18n_text_domain__ ) }</h3>
							<ul>
								{ preview.warnings.map( ( item, index ) => (
									<li key={ index }>{ item }</li>
								) ) }
							</ul>
						</div>
					) }
					{ phase === 'review' && (
						<ReviewConfirmation
							key={ previewKey }
							preview={ preview }
							label={ acknowledgmentLabel }
							disabled={ disabled || hasPrerequisites }
							onActivate={ onActivate }
						/>
					) }
				</>
			) }
			{ ( progress || complete ) && (
				<div
					className={ clsx( 'agents-manager-hosting-features-card__progress', {
						'agents-manager-hosting-features-card__progress--complete': complete,
					} ) }
					aria-hidden="true"
				>
					<div className="agents-manager-hosting-features-card__progress-fill" />
				</div>
			) }
			{ error && <p role="alert">{ error }</p> }
		</section>
	);
}
