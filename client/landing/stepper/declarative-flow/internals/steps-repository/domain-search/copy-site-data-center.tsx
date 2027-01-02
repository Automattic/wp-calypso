import { getDataCenterOptions } from '@automattic/api-core';
import config from '@automattic/calypso-config';
import { COPY_SITE_FLOW } from '@automattic/onboarding';
import { Button, Dropdown, SelectControl } from '@wordpress/components';
import { sprintf } from '@wordpress/i18n';
import { cloud, Icon } from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import { useSearchParams } from 'react-router';
import {
	COPY_SITE_DATA_CENTER_FLAG,
	COPY_SITE_DATA_CENTER_PARAM,
	getCopySiteDataCenter,
} from 'calypso/landing/stepper/utils/copy-site-data-center';
import {
	getSignupCompleteFlowName,
	retrieveSignupDestination,
	wasSignupCheckoutPageUnloaded,
} from 'calypso/signup/storageUtils';

import './copy-site-data-center.scss';

export default function CopySiteDataCenter() {
	const { __ } = useI18n();
	const [ searchParams, setSearchParams ] = useSearchParams();
	const dataCenter = getCopySiteDataCenter( searchParams ) ?? '';

	// The choice is saved when the site is created. After Back from checkout, the create-site step
	// reuses that site, so a new choice would have no effect.
	const willReuseSite =
		wasSignupCheckoutPageUnloaded() &&
		retrieveSignupDestination() &&
		getSignupCompleteFlowName() === COPY_SITE_FLOW;

	if ( ! config.isEnabled( COPY_SITE_DATA_CENTER_FLAG ) ) {
		return null;
	}

	const options = [
		{ label: __( 'No preference' ), value: '' },
		...Object.entries( getDataCenterOptions() ).map( ( [ value, label ] ) => ( { label, value } ) ),
	];

	const onChange = ( value: string ) =>
		setSearchParams(
			( params ) => {
				const next = new URLSearchParams( params );
				if ( value ) {
					next.set( COPY_SITE_DATA_CENTER_PARAM, value );
				} else {
					next.delete( COPY_SITE_DATA_CENTER_PARAM );
				}
				return next;
			},
			{ replace: true }
		);

	return (
		<div className="copy-site-data-center">
			{ willReuseSite ? (
				<span>
					<Icon icon={ cloud } size={ 20 } />
					{ __( 'The data center is already set for this copy.' ) }
				</span>
			) : (
				<>
					<span className="copy-site-data-center__value">
						<Icon icon={ cloud } size={ 20 } />
						{ sprintf(
							/* translators: %s is a location, such as "US West", or "No preference" */
							__( 'Data center: %s' ),
							options.find( ( { value } ) => value === dataCenter )?.label ?? ''
						) }
					</span>
					<Dropdown
						contentClassName="copy-site-data-center__popover"
						popoverProps={ { placement: 'bottom', shift: true } }
						renderToggle={ ( { isOpen, onToggle } ) => (
							<Button
								variant="link"
								aria-expanded={ isOpen }
								aria-label={ __( 'Change data center' ) }
								onClick={ onToggle }
							>
								{ __( 'Change' ) }
							</Button>
						) }
						renderContent={ () => (
							<SelectControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								label={ __( 'Data center' ) }
								help={ __(
									'Pick a location close to most of your visitors. If you don’t, WordPress.com picks one, and it can be different from the original site’s.'
								) }
								value={ dataCenter }
								options={ options }
								onChange={ onChange }
							/>
						) }
					/>
				</>
			) }
		</div>
	);
}
