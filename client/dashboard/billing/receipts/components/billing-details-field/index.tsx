import {
	TextareaControl,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { useState } from 'react';
import type { Receipt } from '@automattic/api-core';

import './style.scss';

export default function BillingDetailsField( { receipt }: { receipt: Receipt } ) {
	const [ billingDetailsText, setBillingDetailsText ] = useState(
		receipt.cc_num !== 'XXXX'
			? [ receipt.cc_name, receipt.cc_email ].filter( Boolean ).join( '\n' )
			: ''
	);
	const isEmpty = billingDetailsText.trim().length === 0;

	return (
		<VStack
			spacing={ 1 }
			alignment="flex-start"
			className={ clsx( 'receipt-billing-details', { 'is-empty': isEmpty } ) }
		>
			<Text upperCase variant="muted" size={ 11 }>
				{ __( 'Billing details' ) }
			</Text>
			<TextareaControl
				label={ __( 'Billing details' ) }
				hideLabelFromVision
				value={ billingDetailsText }
				onChange={ setBillingDetailsText }
				className="receipt-billing-details-input"
				__nextHasNoMarginBottom
			/>
			{ /* A printed textarea clips its overflow, so mirror the text into a print-only element. */ }
			<div className="receipt-billing-details-printable">{ billingDetailsText }</div>
			<Text variant="muted" size={ 11 } className="receipt-billing-details-description">
				{ __(
					'Use this field to add your billing information (eg. business address) before printing.'
				) }
			</Text>
		</VStack>
	);
}
