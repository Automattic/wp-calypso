import { formatCurrency } from '@automattic/number-formatters';
import { Button } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { chevronDown, chevronUp } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { Card, CardBody } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';
import GoogleLogo from '../../../../images/google-logo.svg';
import { IntervalLength } from '../../../types';
import type { Product } from '@automattic/api-core';

import './style.scss';

export function GoogleWorkspaceCard( {
	product,
	interval,
	available,
	hasFreeTrial,
	onSelect,
}: {
	product?: Product;
	interval: IntervalLength;
	available: boolean;
	hasFreeTrial: boolean;
	onSelect: () => void;
} ) {
	const [ showFeatures, setShowFeatures ] = useState( false );
	const featuresId = useInstanceId( GoogleWorkspaceCard, 'google-workspace-features' );

	// Placeholder feature list, final copy pending (DOTEMP-111).
	const features = [
		__( 'Send and receive from your custom domain' ),
		__( '30 GB storage' ),
		__( 'Email, calendar, and contacts' ),
		__( 'Video calls, docs, spreadsheets, and more' ),
		__( 'Real-time collaboration' ),
		__( 'Store and share files in the cloud' ),
		__( '24/7 support via email' ),
	];

	const name = product?.product_name ?? __( 'Google Workspace' );
	const price = formatCurrency( product?.cost ?? 0, product?.currency_code ?? 'USD', {
		stripZeros: true,
	} );

	return (
		<Card>
			<CardBody>
				<Stack gap="lg" align="flex-start" justify="flex-start" style={ { minWidth: 0 } }>
					<img src={ GoogleLogo } alt="" width={ 30 } height={ 30 } />
					<Stack
						direction="column"
						gap="sm"
						justify="flex-start"
						style={ { minWidth: 0, flex: 1 } }
					>
						<Heading level={ 2 } variant="heading-lg">
							{ name }
						</Heading>
						<Stack gap="lg" align="center" justify="space-between">
							<Stack gap="xs" align="center" justify="flex-start" style={ { minWidth: 0 } }>
								<Text>
									{ __(
										'Business email with Gmail. Includes other collaboration and productivity tools from Google.'
									) }
								</Text>
								<Button
									size="small"
									label={ showFeatures ? __( 'Hide features' ) : __( 'Show features' ) }
									icon={ showFeatures ? chevronUp : chevronDown }
									aria-expanded={ showFeatures }
									aria-controls={ featuresId }
									onClick={ () => setShowFeatures( ! showFeatures ) }
								/>
							</Stack>
							<Button
								__next40pxDefaultSize
								className="google-workspace-card-action"
								variant="secondary"
								disabled={ ! available }
								onClick={ onSelect }
								style={ { flexShrink: 0 } }
							>
								{ __( 'Get Google Workspace' ) }
							</Button>
						</Stack>
						{ showFeatures && (
							<ul id={ featuresId } className="google-workspace-card-features">
								{ features.map( ( feature, featureIndex ) => (
									<li key={ `feature-google-${ featureIndex }` }>{ feature }</li>
								) ) }
							</ul>
						) }
						<Stack gap="xs" align="center" justify="flex-start">
							<Text variant="heading-lg">{ price }</Text>
							<Text tone="muted">
								{ interval === IntervalLength.Annually ? __( '/year' ) : __( '/month' ) }
							</Text>
						</Stack>
						{ ! available && (
							<Text tone="muted">{ __( 'Not available for this domain name.' ) }</Text>
						) }
						{ available && hasFreeTrial && (
							<div className="google-workspace-card-trial">{ __( '3 month free trial' ) }</div>
						) }
					</Stack>
				</Stack>
			</CardBody>
		</Card>
	);
}
